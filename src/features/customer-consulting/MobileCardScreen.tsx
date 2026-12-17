import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  Share,
  Switch,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { AppHeader } from '../../components/AppHeader';
import { AppText, Button, Card, ModalShell, Screen, TextField } from '../../design-system';
import { setStringAsync } from '../clipboard/copyFeedback';
import { PublicCard, ThemePicker } from './CardPreview';
import { resolveApiUrl } from '../../api/client';
import {
  cardLink,
  fields,
  readCard,
  switches,
  updateCard,
  type Changes,
  type Owner,
} from './mobileCard';

export function MobileCardScreen() {
  const { user, token } = useAuth();
  if (!token || !user?.id || user.role !== 'USER' || user.subscription?.effectiveStatus === 'EXPIRED')
    return (
      <Screen>
        <AppText>모바일 명함을 이용할 수 없습니다.</AppText>
      </Screen>
    );
  return (
    <MyCard key={JSON.stringify([user.id, user.gaId, user.gaCode, user.companyId])} token={token} />
  );
}

function MyCard({ token }: { token: string }) {
  const [owner, setOwner] = useState<Owner>();
  const [editing, setEditing] = useState<Owner>();
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const seq = useRef(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const refresh = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true);
    try {
      const next = await readCard(token);
      if (id === seq.current) {
        setOwner(next);
        setError('');
      }
    } catch {
      if (id === seq.current) setError('명함을 불러오지 못했습니다. 다시 시도해 주세요.');
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [token]);
  useFocusEffect(
    useCallback(() => {
      void refresh();
      const sub = AppState.addEventListener('change', (s) => {
        if (s === 'active') void refresh();
      });
      return () => {
        sub.remove();
        seq.current++;
      };
    }, [refresh]),
  );
  async function send(mode: 'copy' | 'share' | 'preview') {
    setBusy(true);
    try {
      const latest = await readCard(token);
      if (!alive.current) return;
      setOwner(latest);
      const url = cardLink(latest);
      if (!url || !owner || url !== cardLink(owner))
        throw Error('명함의 공개 상태 또는 주소가 변경되었습니다. 다시 확인해 주세요.');
      if (mode === 'copy') await setStringAsync(url);
      if (mode === 'share')
        await Share.share({ message: latest.user.displayName + ' 모바일 명함\n\n' + url });
      if (mode === 'preview') await Linking.openURL(url);
    } catch (e) {
      if (alive.current)
        Alert.alert('모바일 명함', e instanceof Error ? e.message : '다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }
  const p = owner?.profile;
  const link = owner && cardLink(owner);
  return (
    <>
      <AppHeader title="모바일 명함" />
      <Screen padded={false}>
        {error ? (
          <View style={{ padding: 16 }}>
            <AppText color="danger">{error}</AppText>
            <Button label="다시 시도" onPress={refresh} />
          </View>
        ) : owner && p ? (
          link ? (
            <>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 8,
                }}
              >
                <AppText variant="badge" color="success">
                  공개 중
                </AppText>
                <Button label="명함 편집" onPress={() => setEditing(owner)} disabled={busy} />
              </View>
              <PublicCard
                key={JSON.stringify([link, p.updated_at, p.profile_theme])}
                url={link}
                share={() => {
                  if (!busy) void send('share');
                }}
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 8 }}>
                <Button size="sm" label="주소 복사" disabled={busy} onPress={() => send('copy')} />
                <Button
                  size="sm"
                  label="공개 명함 보기"
                  disabled={busy}
                  onPress={() => send('preview')}
                />
                <Button
                  size="sm"
                  variant="primary"
                  label="공유하기"
                  disabled={busy}
                  onPress={() => send('share')}
                />
              </View>
            </>
          ) : (
            <ScrollView
              refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
              contentContainerStyle={{ padding: 16, gap: 14 }}
            >
              {p.created_at &&
              p.created_at === p.updated_at &&
              !owner.profilePhotoUrl &&
              !owner.businessCardFrontUrl &&
              !p.headline &&
              !p.bio ? (
                <>
                  <AppText>고객에게 보여줄 모바일 명함을 만들어 보세요.</AppText>
                  <Button label="명함 만들기" onPress={() => setEditing(owner)} />
                </>
              ) : (
                <>
                  <Button label="명함 편집" onPress={() => setEditing(owner)} disabled={busy} />
                  <Card variant="outlined" style={{ gap: 12 }}>
                    <AppText color={p.is_published ? 'success' : 'textSecondary'} variant="badge">
                      {p.is_published ? '공개 중' : '비공개'}
                    </AppText>
                    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                      {owner.profilePhotoUrl && (
                        <Image
                          source={{ uri: resolveApiUrl(owner.profilePhotoUrl) }}
                          style={{ width: 74, height: 74, borderRadius: 37 }}
                        />
                      )}
                      <View style={{ flex: 1, gap: 4 }}>
                        {p.hero_display_eyebrow_visible !== false && !!p.hero_display_eyebrow && (
                          <AppText variant="caption">{p.hero_display_eyebrow}</AppText>
                        )}
                        <AppText variant="title">
                          {(p.hero_display_title_visible !== false && p.hero_display_title) ||
                            owner.user.displayName}
                        </AppText>
                        {p.hero_display_subtitle_visible !== false && !!p.hero_display_subtitle && (
                          <AppText color="textSecondary">{p.hero_display_subtitle}</AppText>
                        )}
                      </View>
                    </View>
                    {!!p.headline && <AppText variant="bodyStrong">{p.headline}</AppText>}
                    {!!p.bio && <AppText>{p.bio}</AppText>}
                    {owner.businessCardFrontUrl && (
                      <Image
                        accessibilityLabel="명함 앞면"
                        resizeMode="contain"
                        source={{ uri: resolveApiUrl(owner.businessCardFrontUrl) }}
                        style={{ width: '100%', aspectRatio: 1.75 }}
                      />
                    )}
                  </Card>
                  <AppText color="textSecondary">모바일 명함을 공개한 후 공유할 수 있습니다.</AppText>
                </>
              )}
            </ScrollView>
          )
        ) : (
          <AppText>명함을 불러오는 중입니다.</AppText>
        )}
        {editing && (
          <CardEditor
            token={token}
            owner={editing}
            close={() => {
              setEditing(undefined);
              void refresh();
            }}
          />
        )}
      </Screen>
    </>
  );
}

function CardEditor({ token, owner, close }: { token: string; owner: Owner; close: () => void }) {
  const [changes, setChanges] = useState<Changes>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const dirty = Object.keys(changes).length > 0;
  const p = { ...owner.profile, ...changes };
  function cancel() {
    if (!dirty) return close();
    Alert.alert('변경사항을 저장하지 않고 닫으시겠습니까?', undefined, [
      { text: '계속 작성' },
      { text: '닫기', onPress: close },
    ]);
  }
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await updateCard(token, owner, changes);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했습니다.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function submit() {
    if (!owner.profile.is_published && changes.is_published)
      Alert.alert(
        '명함을 공개하시겠습니까?',
        '기존 사진, 연락처와 공개 설정된 정보가 로그인 없이 표시됩니다.',
        [{ text: '취소' }, { text: '공개 후 저장', onPress: save }],
      );
    else void save();
  }
  return (
    <ModalShell
      open
      title="명함 편집"
      onRequestClose={cancel}
      busy={busy}
      footer={
        <View style={{ gap: 8 }}>
          {!!error && <AppText color="danger">{error}</AppText>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="취소" disabled={busy} onPress={cancel} />
            <Button
              style={{ flex: 1 }}
              variant="primary"
              label="저장"
              disabled={!dirty}
              loading={busy}
              onPress={submit}
            />
          </View>
        </View>
      }
    >
      <View style={{ gap: 12 }}>
        <ThemePicker
          value={p.profile_theme ?? 'classic'}
          busy={busy}
          select={(profile_theme) => setChanges((prev) => ({ ...prev, profile_theme }))}
        />
        {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
          <TextField
            key={k}
            editable={!busy}
            label={fields[k]}
            multiline={k === 'bio' || k === 'career_text'}
            value={p[k] ?? ''}
            maxLength={k === 'bio' ? 8000 : k === 'headline' ? 200 : 500}
            onChangeText={(value) => setChanges((prev) => ({ ...prev, [k]: value }))}
          />
        ))}
        {(Object.keys(switches) as (keyof typeof switches)[]).map((k) => (
          <View
            key={k}
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <AppText style={{ flex: 1 }}>{switches[k]}</AppText>
            <Switch
              accessibilityLabel={switches[k]}
              disabled={busy}
              value={p[k] ?? (k.startsWith('hero_') || k === 'allow_consultation')}
              onValueChange={(value) => setChanges((prev) => ({ ...prev, [k]: value }))}
            />
          </View>
        ))}
      </View>
    </ModalShell>
  );
}
