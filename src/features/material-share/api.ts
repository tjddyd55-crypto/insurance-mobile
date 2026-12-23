import { apiRequest, resolveApiUrl } from '../../api/client';
import { appendPickedFiles } from '../files/formDataUploadPart';
export type Info = {
  title: string;
  description: string | null;
  isActive: boolean;
  allowDownload: boolean;
};
export type Item = Info & {
  id: string;
  shareUrl: string | null;
  shareToken: string;
  fileCount: number;
  totalBytes: number;
  viewCount: number;
  updatedAt: string;
  effectiveThumb: { url: string | null; status: string; fileId: string | null };
};
export type Library = {
  items: Item[];
  usage: { usedBytes: number; quotaBytes: number; materialCount: number; maxMaterials: number };
  settings: { allowedTypes: string[]; maxFileBytes: number; maxFilesPerMaterial: number };
  featureEnabled: boolean;
};
export type Remote = {
  id: string;
  originalName: string;
  sizeBytes: number;
  conversionStatus: string | null;
  thumbStatus: string;
  htmlScriptSupport?: string;
};
export type Detail = Info & {
  id: string;
  files: Remote[];
  coverFileId: string | null;
  updatedAt: string;
};
export type Local = { uri: string; name: string; type: string; size?: number };
export function publicUrl(item: Item) {
  const path = '/m/' + encodeURIComponent(item.shareToken);
  if (!item.shareToken) throw Error('공유 주소를 확인할 수 없습니다.');
  return item.shareUrl?.startsWith('https://') && item.shareUrl.endsWith(path)
    ? item.shareUrl
    : resolveApiUrl(path);
}
export function materials(token: string) {
  const call = <T>(path = '', method = 'GET', data?: object) =>
    apiRequest<T>('/api/material-shares' + path, {
      token,
      method,
      body: data ? JSON.stringify(data) : undefined,
    });
  const base = (id: string) => '/' + encodeURIComponent(id);
  const file = (id: string, f: string) => base(id) + '/files/' + encodeURIComponent(f);
  return {
    list: () => call<Library>(),
    get: (id: string) => call<Detail>(base(id)),
    create: ({ title, description, allowDownload }: Info) =>
      call<Item>('', 'POST', { title, description, allowDownload }),
    edit: (id: string, data: Partial<Info> & { coverFileId?: string | null }) =>
      call<Detail>(base(id), 'PATCH', data),
    remove: (id: string) => call(base(id), 'DELETE'),
    regenerate: (id: string) => call(base(id) + '/regenerate-thumbs', 'POST', { all: true }),
    retry: (id: string, f: string, conversion: boolean) =>
      call(file(id, f) + (conversion ? '/retry-conversion' : '/regenerate-thumb'), 'POST'),
    removeFile: (id: string, f: string) => call(file(id, f), 'DELETE'),
    order: (id: string, fileIds: string[]) => call(base(id) + '/files/order', 'PATCH', { fileIds }),
    upload: (id: string, files: Local[]) => {
      const form = new FormData();
      appendPickedFiles(form, 'files', files.map(({ uri, name, type }) => ({ uri, name, type })));
      return apiRequest<{ files: Remote[] }>('/api/material-shares' + base(id) + '/files', {
        token,
        method: 'POST',
        // React Native and Expo encode multipart filenames with encodeURIComponent.
        headers: { 'X-ONEFC-Filename-Encoding': 'uri-component' },
        body: form,
        timeoutMs: 180000,
      });
    },
  };
}
export type Api = ReturnType<typeof materials>;
