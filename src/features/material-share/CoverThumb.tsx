import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { resolveApiUrl } from '../../api/client';
import { AppText } from '../../design-system';
import type { Item } from './api';

// Only the authenticated owner endpoint receives the bearer, never a supplied external URL.
export function coverUrl(id: string, raw: string) {
  const endpoint = resolveApiUrl('/api/material-shares/' + encodeURIComponent(id) + '/cover-thumb.jpg');
  const suffix = raw.match(/(?:^|\/)api\/material-shares\/([0-9]+)\/cover-thumb\.jpg(\?v=\d+)?$/);
  if (!suffix || suffix[1] !== String(id)) throw Error('썸네일 주소 오류');
  return endpoint + (suffix[2] ?? '');
}

export async function loadCover(id: string, url: string, token: string, signal: AbortSignal) {
  const res = await fetch(coverUrl(id, url), {
    headers: { Authorization: 'Bearer ' + token.trim(), 'Cache-Control': 'no-cache' },
    signal,
  });
  if (!res.ok) throw Error('썸네일 조회 실패');
  const blob = await res.blob();
  if (!blob.size || !/^image\//i.test(blob.type)) throw Error('썸네일 형식 오류');
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error('썸네일 읽기 실패'));
    reader.readAsDataURL(blob);
  });
}

export function CoverThumb({ item, token }: { item: Item; token: string }) {
  const { url, status } = item.effectiveThumb;
  const [uri, setUri] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const id = item.id;
  useEffect(() => {
    if (!url) return;
    const abort = new AbortController();
    setFailed(false);
    setUri(undefined);
    void loadCover(id, url, token, abort.signal)
      .then((data) => {
        if (!abort.signal.aborted) setUri(data);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [id, url, token, attempt]);
  return (
    <View
      style={{ width: 70, height: 86, borderRadius: 6, overflow: 'hidden', justifyContent: 'center' }}
    >
      {failed ? (
        <Pressable accessibilityRole="button" onPress={() => retry((i) => i + 1)}>
          <AppText variant="caption">이미지 다시 시도</AppText>
        </Pressable>
      ) : uri ? (
        <Image
          accessibilityLabel={item.title + ' 썸네일'}
          resizeMode="cover"
          style={{ width: '100%', height: '100%' }}
          source={{ uri }}
          onError={() => setFailed(true)}
        />
      ) : (
        <AppText variant="caption" color="textSecondary">
          {url
            ? '불러오는 중'
            : status === 'generating'
              ? '생성 중'
              : status === 'failed'
                ? '생성 실패'
                : '📄'}
        </AppText>
      )}
    </View>
  );
}
