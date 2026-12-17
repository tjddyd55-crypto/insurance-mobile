import type { Api, Detail, Info, Library, Local, Remote } from './api';
export const notice = '공유 링크는 로그인 없이 열람 가능합니다. 개인정보·민감정보 파일을 올리지 마세요.';
const types: Record<string, string> = {
  jpg: 'image',
  jpeg: 'image',
  png: 'image',
  webp: 'image',
  pdf: 'pdf',
  ppt: 'office',
  pptx: 'office',
  doc: 'office',
  docx: 'office',
  htm: 'html',
  html: 'html',
};
export const formats = (lib: Library) =>
  Object.keys(types).filter((ext) => lib.settings.allowedTypes.includes(types[ext]));
export const bytes = (n: number) =>
  n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
export type Row = Remote | Local;
export const rowName = (r: Row) => ('uri' in r ? r.name : r.originalName);
export function validate(lib: Library, rows: Row[], fresh: boolean) {
  const { usage, settings } = lib;
  if (!lib.featureEnabled) throw Error('현재 자료 공유가 중지되었습니다.');
  if (fresh && usage.materialCount >= usage.maxMaterials) throw Error('자료 등록 한도를 초과했습니다.');
  if (rows.length > settings.maxFilesPerMaterial)
    throw Error('파일은 최대 ' + settings.maxFilesPerMaterial + '개까지 가능합니다.');
  let total = usage.usedBytes;
  const seen = new Set<string>();
  for (const f of rows) {
    if (!('uri' in f)) continue;
    if (seen.has(f.uri)) throw Error('이미 선택한 파일입니다.');
    seen.add(f.uri);
    const ext = /\.([a-z0-9]+)$/i.exec(f.name)?.[1].toLowerCase();
    if (!ext || !formats(lib).includes(ext)) throw Error(f.name + ' · 지원하지 않는 파일입니다.');
    if (f.size === 0 || (f.size ?? 0) > settings.maxFileBytes)
      throw Error(f.name + ' · 빈 파일 또는 용량 초과입니다.');
    total += f.size ?? 0;
  }
  if (total > usage.quotaBytes) throw Error('저장 용량 한도를 초과했습니다.');
}
export function move(rows: Row[], i: number, delta: number) {
  const next = rows.slice();
  next.splice(i + delta, 0, ...next.splice(i, 1));
  return next;
}

// Keep server acknowledgements across retries. A multipart batch commits atomically.
export type Progress = {
  id?: string;
  before?: string[];
  pending?: Local[];
  createdWith?: string;
  known?: Set<string>;
  uploaded?: Remote[];
};
export async function save(
  api: Api,
  lib: Library,
  original: Detail | null,
  info: Info,
  rows: Row[],
  p: Progress,
  status: (s: string) => void,
) {
  if (!info.title.trim() || !rows.length) throw Error('제목과 파일을 모두 입력해 주세요.');
  if (!p.pending && !p.uploaded) validate(lib, rows, !p.id && !original);
  if (original) p.id = original.id;
  if (!p.id) {
    if (p.known) {
      const found = (await api.list()).items.filter(
        (i) => !p.known?.has(i.id) && i.title === p.createdWith,
      );
      if (found.length)
        throw Error('등록된 자료가 있습니다. 중복 방지를 위해 목록에서 확인한 뒤 편집해 주세요.');
    }
    p.known = new Set(lib.items.map((i) => i.id));
    p.createdWith = info.title;
    p.id = (await api.create(info)).id;
  }
  const id = p.id;
  if (!original && !p.before) await api.edit(id, { isActive: false });
  const current = await api.get(id);
  const originalIds = original?.files.map((f) => f.id) ?? [];
  if (!p.before && original && current.updatedAt !== original.updatedAt)
    throw Error('다른 화면에서 변경된 자료입니다. 다시 열어 주세요.');
  const local = rows.filter((f): f is Local => 'uri' in f);
  // Enforce tighter visibility before new bytes reach an existing public link.
  if (
    original &&
    local.length &&
    !p.before &&
    ((!info.isActive && current.isActive) || (!info.allowDownload && current.allowDownload))
  ) {
    await api.edit(id, {
      isActive: current.isActive && info.isActive,
      allowDownload: current.allowDownload && info.allowDownload,
    });
  }
  if (p.pending) {
    const added = current.files.filter((f) => !p.before?.includes(f.id));
    if (added.length) {
      if (
        added.length !== p.pending.length ||
        added.some(
          (f, i) =>
            f.originalName !== p.pending?.[i].name ||
            (p.pending[i].size != null && p.pending[i].size !== f.sizeBytes),
        )
      )
        throw Error('서버 파일이 변경되었습니다. 다시 열어 확인해 주세요.');
      if (local.length !== p.pending.length || local.some((f, i) => f.uri !== p.pending?.[i].uri))
        throw Error('이전 파일이 저장되었습니다. 목록에서 편집해 주세요.');
      p.uploaded = added;
    }
    p.pending = undefined;
  }
  if (!p.uploaded && local.length) {
    validate(lib, rows, false);
    p.before = originalIds;
    p.pending = local;
    status('파일 ' + local.length + '개 업로드 중…');
    p.uploaded = (await api.upload(id, local)).files;
    p.pending = undefined;
  }
  const uploaded = p.uploaded ?? [];
  if (uploaded.length !== local.length) throw Error('파일 등록 상태를 다시 확인해 주세요.');
  let i = 0;
  const order = rows.map((f) => ('uri' in f ? uploaded[i++].id : f.id));
  const existing = [...originalIds, ...uploaded.map((f) => f.id)];
  status('자료 정보 저장 중…');
  if (existing.some((v, index) => order[index] !== v)) await api.order(id, order);
  await api.edit(id, info);
  return id;
}
