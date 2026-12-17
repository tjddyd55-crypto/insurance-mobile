import { useRef, useState } from 'react';
import { Alert, Switch, View } from 'react-native';
import * as Documents from 'expo-document-picker';
import * as Photos from 'expo-image-picker';
import { AppText, Button, ModalShell, TextField } from '../../design-system';
import type { Api, Detail, Library, Local, Remote } from './api';
import { bytes, formats, move, notice, rowName, save, validate, type Progress, type Row } from './model';

async function pick(photos: boolean): Promise<Local[]> {
  if (!photos) {
    const result = await Documents.getDocumentAsync({
      multiple: true,
      copyToCacheDirectory: true,
      type: '*/*',
    });
    return result.canceled
      ? []
      : result.assets.map((a) => ({
          name: a.name,
          uri: a.uri,
          type: a.mimeType || 'application/octet-stream',
          size: a.size,
        }));
  }
  const result = await Photos.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    quality: 1,
  });
  return result.canceled
    ? []
    : result.assets.map((a, i) => {
        const ext = a.uri.split('.').pop()?.toLowerCase();
        const name = a.fileName || 'photo-' + (i + 1) + '.' + ext;
        return {
          uri: a.uri,
          name: /\.heic$/i.test(name) && ext === 'jpg' ? name.replace(/\.heic$/i, '.jpg') : name,
          type: a.mimeType || 'image/jpeg',
          size: a.fileSize,
        };
      });
}
export function Editor({
  api,
  lib,
  initial,
  close,
  refresh,
}: {
  api: Api;
  lib: Library;
  initial: Detail | null;
  close: (saved: boolean) => void;
  refresh: () => void;
}) {
  const [detail, setDetail] = useState(initial);
  const [rows, setRows] = useState<Row[]>(initial?.files ?? []);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [active, setActive] = useState(initial?.isActive ?? true);
  const [download, setDownload] = useState(initial?.allowDownload ?? false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const progress = useRef<Progress>({});
  const lock = useRef(false);
  const [frozen, setFrozen] = useState(false);
  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy('처리 중…');
    setError('');
    try {
      await task();
    } catch (e) {
      setError(
        (e instanceof Error ? e.message : '처리하지 못했습니다.') + ' 확인 후 다시 시도해 주세요.',
      );
      refresh();
    } finally {
      setFrozen(!!progress.current.uploaded);
      lock.current = false;
      setBusy('');
    }
  }
  function add(photos: boolean) {
    void run(async () => {
      const next = [...rows, ...(await pick(photos))];
      validate(lib, next, !detail && !progress.current.id);
      setRows(next);
    });
  }
  function manage(file: Remote, action: 'delete' | 'cover' | 'convert' | 'thumb') {
    if (!detail) return;
    const apply = () =>
      void run(async () => {
        if (action === 'delete') await api.removeFile(detail.id, file.id);
        else if (action === 'cover')
          await api.edit(detail.id, { coverFileId: detail.coverFileId === file.id ? null : file.id });
        else await api.retry(detail.id, file.id, action === 'convert');
        const next = await api.get(detail.id);
        setDetail(next);
        setRows(rows.flatMap<Row>((r) => ('uri' in r ? [r] : next.files.filter((f) => f.id === r.id))));
        refresh();
      });
    if (action === 'delete')
      Alert.alert(
        '이 파일을 삭제하시겠습니까?',
        '공유 자료에서 즉시 삭제되며 취소해도 복구되지 않습니다.',
        [{ text: '취소' }, { text: '삭제', style: 'destructive', onPress: apply }],
      );
    else apply();
  }
  function cancel() {
    if (lock.current) return;
    Alert.alert(
      '작성을 종료하시겠습니까?',
      progress.current.id
        ? '이미 서버에 반영된 내용은 목록에서 확인할 수 있습니다.'
        : '저장하지 않은 변경사항이 사라집니다.',
      [{ text: '계속 작성' }, { text: '닫기', onPress: () => close(false) }],
    );
  }

  const submit = () =>
    void run(async () => {
      await save(
        api,
        lib,
        detail,
        {
          title: title.trim(),
          description: description.trim(),
          isActive: active,
          allowDownload: download,
        },
        rows,
        progress.current,
        setBusy,
      );
      close(true);
    });
  return (
    <ModalShell
      open
      title={initial ? '자료 편집' : '새 자료'}
      busy={!!busy}
      onRequestClose={cancel}
      closeOnBackdrop={false}
      footer={
        <View style={{ gap: 8 }}>
          {!!error && (
            <AppText color="danger" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          )}
          {!!busy && <AppText accessibilityLiveRegion="polite">{busy}</AppText>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="취소" disabled={!!busy} onPress={cancel} />
            <Button
              style={{ flex: 1 }}
              label="저장"
              variant="primary"
              loading={!!busy}
              onPress={submit}
            />
          </View>
        </View>
      }
    >
      <View style={{ gap: 12 }} pointerEvents={busy ? 'none' : 'auto'}>
        <AppText variant="caption" color="textSecondary">
          {notice}
        </AppText>
        <TextField
          label="자료 제목"
          placeholder="제목을 입력해 주세요"
          maxLength={100}
          editable={!busy}
          value={title}
          onChangeText={setTitle}
        />
        <TextField
          label="자료 설명"
          multiline
          maxLength={1000}
          editable={!busy}
          value={description}
          onChangeText={setDescription}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText>활성화</AppText>
          <Switch accessibilityLabel="활성화" value={active} onValueChange={setActive} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText>다운로드 허용</AppText>
          <Switch accessibilityLabel="다운로드 허용" value={download} onValueChange={setDownload} />
        </View>
        <AppText variant="heading">
          파일 {rows.length} / {lib.settings.maxFilesPerMaterial}
        </AppText>
        <AppText variant="caption" color="textSecondary">
          파일당 {bytes(lib.settings.maxFileBytes)} · {formats(lib).join(', ')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button label="파일 선택" disabled={frozen} onPress={() => add(false)} />
          {lib.settings.allowedTypes.includes('image') && (
            <Button label="사진첩" disabled={frozen} onPress={() => add(true)} />
          )}
        </View>
        {rows.map((r, i) => (
          <View key={'uri' in r ? r.uri : r.id} style={{ gap: 6 }}>
            <AppText>
              {i + 1}. {rowName(r)}
            </AppText>
            {'id' in r && (
              <AppText variant="caption" color="textSecondary">
                {bytes(r.sizeBytes)}{' '}
                {r.conversionStatus === 'failed'
                  ? '변환 실패'
                  : ['pending', 'processing'].includes(r.conversionStatus ?? '')
                    ? '변환 중 · 완료 후 열람 가능'
                    : ''}
                {r.htmlScriptSupport === 'limited' ? ' · 일부 HTML 동작 제한' : ''}
              </AppText>
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {[-1, 1].map((d) => (
                <Button
                  key={d}
                  size="sm"
                  label={d === 1 ? '아래' : '위'}
                  disabled={frozen || !rows[i + d]}
                  onPress={() => setRows(move(rows, i, d))}
                />
              ))}
              <Button
                size="sm"
                label="삭제"
                disabled={frozen}
                onPress={() => ('uri' in r ? setRows(rows.filter((f) => f !== r)) : manage(r, 'delete'))}
              />
              {'id' in r && (
                <>
                  {r.thumbStatus === 'ready' && (
                    <Button
                      size="sm"
                      label={detail?.coverFileId === r.id ? '대표 해제' : '대표 지정'}
                      onPress={() => manage(r, 'cover')}
                    />
                  )}
                  <Button size="sm" label="썸네일 재생성" onPress={() => manage(r, 'thumb')} />
                  {r.conversionStatus === 'failed' && (
                    <Button size="sm" label="변환 재시도" onPress={() => manage(r, 'convert')} />
                  )}
                </>
              )}
            </View>
          </View>
        ))}
      </View>
    </ModalShell>
  );
}
