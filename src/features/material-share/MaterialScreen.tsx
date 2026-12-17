import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, FlatList, Image, Linking, Share, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../auth/AuthProvider';
import { resolveApiUrl } from '../../api/client';
import { AppHeader } from '../../components/AppHeader';
import { AppText, Button, Card, ModalShell, Screen } from '../../design-system';
import { setStringAsync } from '../clipboard/copyFeedback';
import { materials, publicUrl, type Detail, type Item } from './api';
import { bytes, notice } from './model';
import { Editor } from './Editor';

export function MaterialScreen() {
  const { user, token } = useAuth();
  if (!token || !user?.id || user.role !== 'USER' || user.subscription?.effectiveStatus === 'EXPIRED')
    return (
      <Screen>
        <AppText>자료 공유 접근 권한이 없습니다.</AppText>
      </Screen>
    );
  const scope = JSON.stringify([user.id, user.gaId, user.gaCode, user.companyId, user.role]);
  return <LibraryScreen key={scope} token={token} scope={scope} />;
}
export function LibraryScreen({ token, scope }: { token: string; scope: string }) {
  const api = useMemo(() => materials(token), [token]);
  const [more, setMore] = useState<Item | null>(null);
  const [editor, setEditor] = useState<Detail | null | undefined>(undefined);
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const alive = useRef(true);
  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ['material-shares', scope],
    queryFn: api.list,
    enabled: false,
    staleTime: 0,
    gcTime: 0,
    retry: 1,
  });
  const refresh = useCallback(() => {
    void refetch();
  }, [refetch]);
  useFocusEffect(
    useCallback(() => {
      refresh();
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') refresh();
      }, 30000);
      return () => {
        sub.remove();
        clearInterval(timer);
      };
    }, [refresh]),
  );
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(''), 2200);
      return () => clearTimeout(t);
    }
  }, [toast]);
  async function run(action: () => Promise<unknown>, reload = true) {
    if (lock.current || !alive.current) return;
    lock.current = true;
    setBusy(true);
    setMore(null);
    try {
      await action();
      if (reload && alive.current) refresh();
    } catch (e) {
      if (alive.current)
        Alert.alert('자료 공유', e instanceof Error ? e.message : '다시 시도해 주세요.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function send(item: Item, mode: 'copy' | 'share' | 'preview') {
    void run(async () => {
      const latest = await api.list();
      const current = latest.items.find((row) => row.id === item.id);
      if (!alive.current) return;
      if (!latest.featureEnabled || !current?.isActive || !current.fileCount) {
        refresh();
        throw Error('자료가 비활성 상태이거나 공개할 파일이 없습니다.');
      }
      const url = publicUrl(current);
      if (mode === 'share') await Share.share({ message: current.title + '\n\n' + url });
      else if (mode === 'preview') await Linking.openURL(url);
      else await setStringAsync(url);
    }, false);
  }
  function remove(item: Item) {
    Alert.alert('자료를 삭제하시겠습니까?', '공유 주소로 더 이상 열람할 수 없습니다.', [
      { text: '취소' },
      { text: '삭제', style: 'destructive', onPress: () => void run(() => api.remove(item.id)) },
    ]);
  }
  const usage = data?.usage;
  return (
    <>
      <AppHeader title="자료 공유" />
      <Screen padded={false}>
        <FlatList
          data={data?.items ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          refreshing={isFetching}
          onRefresh={refresh}
          ListHeaderComponent={
            <View style={{ gap: 10 }}>
              {usage && (
                <View
                  style={{
                    gap: 8,
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <View>
                    <AppText variant="heading">
                      자료 {usage.materialCount} / {usage.maxMaterials}개
                    </AppText>
                    <AppText color="textSecondary" variant="caption">
                      {bytes(usage.usedBytes)} / {bytes(usage.quotaBytes)}
                    </AppText>
                  </View>
                  <Button
                    variant="primary"
                    label="+ 새 자료"
                    disabled={busy || !data.featureEnabled || usage.materialCount >= usage.maxMaterials}
                    onPress={() => setEditor(null)}
                  />
                </View>
              )}
              <AppText variant="caption" color="textSecondary">
                {notice}
              </AppText>
              {data && !data.featureEnabled && <AppText>자료 공유 서비스가 중지되었습니다.</AppText>}
              {!!error && (
                <>
                  <AppText color="danger">
                    최신 목록을 가져오지 못했습니다. 이전 정보일 수 있습니다.
                  </AppText>
                  <Button label="다시 시도" onPress={refresh} />
                </>
              )}
            </View>
          }
          ListEmptyComponent={
            !error && !isFetching ? <AppText align="center">등록한 자료가 없습니다.</AppText> : null
          }
          renderItem={({ item }) => {
            const thumb = item.effectiveThumb;
            const url = thumb.url;
            const available = item.isActive && !!item.fileCount && data?.featureEnabled;
            return (
              <Card variant="outlined" style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {url?.startsWith('/api/material-shares/' + item.id + '/') ? (
                    <Image
                      key={url}
                      accessibilityLabel={item.title + ' 썸네일'}
                      style={{ width: 70, height: 86, borderRadius: 6 }}
                      resizeMode="cover"
                      source={{ uri: resolveApiUrl(url), headers: { Authorization: 'Bearer ' + token } }}
                    />
                  ) : (
                    <AppText variant="caption" color="textSecondary">
                      {thumb.status === 'generating'
                        ? '생성 중'
                        : thumb.status === 'failed'
                          ? '생성 실패'
                          : '자료'}
                    </AppText>
                  )}
                  <View style={{ flex: 1, gap: 4 }}>
                    <AppText color={item.isActive ? 'success' : 'textSecondary'} variant="badge">
                      {item.isActive ? '활성' : '비활성'} ·{' '}
                      {item.allowDownload ? '다운로드 허용' : '다운로드 차단'}
                    </AppText>
                    <AppText variant="heading" numberOfLines={3}>
                      {item.title}
                    </AppText>
                    <AppText variant="caption" color="textSecondary">
                      파일 {item.fileCount}개 · {bytes(item.totalBytes)} · 조회 {item.viewCount}회
                    </AppText>
                    <AppText variant="caption" color="textSecondary">
                      수정 {new Date(item.updatedAt).toLocaleDateString('ko-KR')}
                    </AppText>
                  </View>
                  <Button
                    label="⋮"
                    accessibilityLabel="더보기"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onPress={() => setMore(item)}
                  />
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {(['copy', 'share', 'preview'] as const).map((mode, i) => (
                    <Button
                      key={mode}
                      label={['주소 복사', '공유하기', '미리보기'][i]}
                      variant={i === 1 ? 'primary' : 'secondary'}
                      size="sm"
                      disabled={busy || !available}
                      onPress={() => send(item, mode)}
                    />
                  ))}
                </View>
              </Card>
            );
          }}
        />
        {more && (
          <ModalShell
            open
            presentation="dialog"
            title="자료 관리"
            onRequestClose={() => setMore(null)}
            closeOnBackdrop
          >
            <View style={{ gap: 8 }}>
              <AppText numberOfLines={2}>{more.title}</AppText>
              <Button
                label="편집"
                onPress={() => void run(async () => setEditor(await api.get(more.id)), false)}
              />
              <Button
                label={more.isActive ? '비활성화' : '활성화'}
                onPress={() => void run(() => api.edit(more.id, { isActive: !more.isActive }))}
              />
              <Button
                label={more.allowDownload ? '다운로드 차단' : '다운로드 허용'}
                onPress={() => void run(() => api.edit(more.id, { allowDownload: !more.allowDownload }))}
              />
              <Button
                label="썸네일 다시 만들기"
                onPress={() => void run(() => api.regenerate(more.id))}
              />
              <Button variant="danger" label="삭제" onPress={() => remove(more)} />
              <Button label="닫기" onPress={() => setMore(null)} />
            </View>
          </ModalShell>
        )}
        {editor !== undefined && data && (
          <Editor
            api={api}
            lib={data}
            initial={editor}
            refresh={refresh}
            close={(saved) => {
              if (saved) setToast(editor ? '자료를 수정했습니다.' : '자료를 등록했습니다.');
              setEditor(undefined);
              refresh();
            }}
          />
        )}
        {!!toast && (
          <Card style={{ position: 'absolute', bottom: 20, alignSelf: 'center' }}>
            <AppText accessibilityLiveRegion="polite">{toast}</AppText>
          </Card>
        )}
      </Screen>
    </>
  );
}
