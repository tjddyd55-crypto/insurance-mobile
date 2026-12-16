import { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { decodeGeneralRequest, hasGeneralRequest } from './generalRequestFields';
import * as Clipboard from '../clipboard/copyFeedback';
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '../../auth/AuthProvider';
import { isGaMemberUser } from '../entitlements/featureEntitlementPolicy';
import { LegacyWebScreen } from '../legacy/LegacyWebScreen';
import { AppHeader } from '../../components/AppHeader';
import { CopyIconButton } from '../../components/CopyIconButton';
import {
  CustomerActionIcon,
  openPhoneUrl,
} from '../customers/CustomerActionIcon';
import { ErrorState } from '../../components/ErrorState';
import { LoadingState } from '../../components/LoadingState';
import {
  AppText,
  Button,
  Card,
  Inline,
  Screen,
  Stack,
  TextField,
  useAppTheme,
  type AppTheme,
} from '../../design-system';
import { getInsurerSites } from '../insurer-sites/insurerSitesApi';
import { insuranceContactLogo } from './insuranceContactLogo';
import { getInsuranceCompanyDirectory } from './insuranceContactsApi';
import { buildTelHref, categoryOf, companyMatches, formatPhone } from './insuranceContactsModel';
import type { CompanyDirectoryEntry, InsuranceCategory } from './types';

const TABS: { id: InsuranceCategory; label: string }[] = [
  { id: 'LIFE', label: '생명' },
  { id: 'NON_LIFE', label: '손해' },
  { id: 'GENERAL', label: '일반' },
];

export function InsuranceContactsScreen() {
  const { user } = useAuth();
  if (!isGaMemberUser(user)) {
    return <LegacyWebScreen title="원수사 연락처" legacyWebPath="/insurance/contacts" />;
  }
  return <GaInsuranceContactsScreen />;
}

/** hook 은 항상 같은 순서로 호출되도록 GA 화면을 별도 컴포넌트로 둔다. */
function GaInsuranceContactsScreen() {
  const { token } = useAuth();
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [category, setCategory] = useState<InsuranceCategory>('LIFE');
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const query = useQuery({
    queryKey: ['insurance-company-directory'],
    queryFn: () => getInsuranceCompanyDirectory(token),
    enabled: Boolean(token),
    staleTime: 120_000,
  });
  const logoCategory = category === 'LIFE' ? 'life' : 'non_life';
  const sites = useQuery({
    queryKey: ['insurer-sites', logoCategory],
    queryFn: () => getInsurerSites(token, logoCategory),
    enabled: Boolean(token),
    staleTime: 120_000,
  }).data;
  const { isLoading, isError, error, refetch, isRefetching } = query;
  const entries = useMemo(
    () =>
      (query.data ?? [])
        .filter((entry) => categoryOf(entry) === category && companyMatches(entry, search))
        .sort((a, b) => a.name.localeCompare(b.name, 'ko')),
    [query.data, category, search],
  );

  async function copyPhone(phone: string) {
    await Clipboard.setStringAsync(phone);
    setMessage('전화번호를 복사했습니다.');
  }
  async function copyGeneral(value: string) {
    await Clipboard.setStringAsync(value);
    setMessage('복사했습니다.');
  }

  const renderItem = useCallback(
    ({ item }: { item: CompanyDirectoryEntry }) => (
      categoryOf(item) === 'GENERAL' ? <GeneralInsuranceCard entry={item} logo={insuranceContactLogo(item.name, sites ?? [])} onCopy={(value) => void copyGeneral(value)} styles={styles} /> :
      <CompanyCard entry={item} logo={insuranceContactLogo(item.name, sites ?? [])} onCopy={(phone) => void copyPhone(phone)} styles={styles} />
    ),
    [sites, styles],
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.listHeader}>
        <Inline>
          {TABS.map((tab) => (
            <Button
              key={tab.id}
              label={tab.label}
              size="sm"
              variant={category === tab.id ? 'selected' : 'secondary'}
              onPress={() => setCategory(tab.id)}
              style={styles.tab}
            />
          ))}
        </Inline>
        <TextField
          accessibilityLabel="보험사 또는 담당자 검색"
          placeholder="보험사 또는 담당자 검색"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
        {message ? (
          <AppText color="success" accessibilityLiveRegion="polite">
            {message}
          </AppText>
        ) : null}
        {isLoading ? <LoadingState message="원수사 연락처를 불러오는 중…" /> : null}
        {isError ? (
          <ErrorState
            title="원수사 연락처를 불러오지 못했습니다"
            message={
              error instanceof Error
                ? error.message
                : '잠시 후 다시 시도해 주세요.'
            }
            onRetry={() => void refetch()}
          />
        ) : null}
      </View>
    ),
    [category, error, isError, isLoading, message, refetch, search, styles],
  );

  const listEmpty = useMemo(() => {
    if (isLoading || isError) {
      return null;
    }
    return (
      <Card variant="outlined">
        <AppText color="textSecondary" align="center">
          {search.trim()
            ? '검색 결과가 없습니다.'
            : '이 분류에 등록된 보험사가 없습니다.'}
        </AppText>
      </Card>
    );
  }, [isError, isLoading, search]);

  return (
    <View style={styles.root}>
      <AppHeader title="원수사 연락처" />
      <Screen padded={false}>
        <FlatList
          data={isLoading || isError ? [] : entries}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={listEmpty}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
              colors={[theme.colors.primary]}
              tintColor={theme.colors.primary}
            />
          }
        />
      </Screen>
    </View>
  );
}

function CompanyHeading({ name, logo }: { name: string; logo: string | null }) {
  const [logoFailed, setLogoFailed] = useState(false);
  return (
    <Inline align="center">
      {logo && !logoFailed ? (
        <Image
          source={{ uri: logo }}
          resizeMode="contain"
          style={companyHeadingStyles.logo}
          onError={() => setLogoFailed(true)}
          accessibilityLabel={`${name} 로고`}
        />
      ) : null}
      <AppText variant="heading" style={companyHeadingStyles.name}>{name}</AppText>
    </Inline>
  );
}

const companyHeadingStyles = StyleSheet.create({
  logo: { width: 42, height: 28, flexShrink: 0 },
  name: { flex: 1, minWidth: 0 },
});

export function GeneralInsuranceCard({ entry, logo, onCopy, styles }: {
  logo: string | null;
  entry: CompanyDirectoryEntry;
  onCopy: (value: string) => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const g = decodeGeneralRequest(entry.general);
  const textRows = [
    ['담당자', g.manager], ['업무시간', g.businessHours], ['전화 상담', g.callHours], ['팩스 접수', g.faxHours],
    ['설계의뢰 방법', g.method], ['업무 안내 및 특이사항', g.notes], ['방문일', entry.visitInfo],
  ];
  const oldPhones = [['기존 고객센터', entry.customerCenter], ['기존 전산문의', entry.systemPhone], ['기존 인콜', entry.incallNumber]];
  return <Card variant="elevated">
    <Stack gap="md">
      <CompanyHeading key={logo ?? entry.name} name={entry.name} logo={logo} />
      {g.phone.trim() ? <GeneralPhoneRow label="전화번호" phone={g.phone} onCopy={onCopy} styles={styles} /> : null}
      {g.fax.trim() ? <Inline align="center" style={styles.phoneRow}>
        <AppText color="textSecondary" style={styles.label}>FAX</AppText><AppText style={styles.value}>{formatPhone(g.fax)}</AppText>
        <CopyIconButton accessibilityLabel="팩스번호 복사" onPress={() => onCopy(formatPhone(g.fax))} />
      </Inline> : null}
      {g.email.trim() ? <Inline align="center" style={styles.phoneRow}>
        <AppText color="textSecondary" style={styles.label}>이메일</AppText><AppText style={styles.value}>{g.email}</AppText>
        <CopyIconButton accessibilityLabel="이메일 복사" onPress={() => onCopy(g.email)} />
        {/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email) ? <Button label="메일" size="sm" variant="secondary" onPress={() => { void Linking.openURL('mailto:' + encodeURIComponent(g.email)).catch(() => {}); }} /> : null}
      </Inline> : null}
      {textRows.filter(([,value]) => value.trim()).map(([label,value]) => <Stack key={label} gap="xs"><AppText color="textSecondary" variant="label">{label}</AppText><AppText>{value}</AppText></Stack>)}
      {oldPhones.filter(([,phone]) => phone.trim()).map(([label,phone]) => <GeneralPhoneRow key={label} label={label} phone={phone} onCopy={onCopy} styles={styles} />)}
      {entry.contacts.map((contact,index) => <GeneralPhoneRow key={contact.id || index} label={[contact.position,contact.name].filter(Boolean).join(' · ') || '기존 담당자'} phone={contact.phone} onCopy={onCopy} styles={styles} />)}
      {!hasGeneralRequest(g) ? <AppText variant="caption">등록된 설계의뢰 정보가 없습니다.</AppText> : null}
    </Stack>
  </Card>;
}

export function CompanyCard({
  entry,
  logo,
  onCopy,
  styles,
}: {
  entry: CompanyDirectoryEntry;
  logo: string | null;
  onCopy: (phone: string) => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const fixed = [
    { label: '고객센터', phone: entry.customerCenter },
    { label: '전산문의', phone: entry.systemPhone },
    { label: '인콜', phone: entry.incallNumber },
  ].filter((row) => row.phone);

  return (
    <Card variant="elevated">
      <Stack gap="md">
        <CompanyHeading key={logo ?? entry.name} name={entry.name} logo={logo} />
        {fixed.map((row) => (
          <LifeInsuranceDirectoryRow
            key={row.label}
            variant="labeled"
            label={row.label}
            phone={row.phone}
            onCopy={onCopy}
            styles={styles}
          />
        ))}
        {entry.visitInfo ? (
          <LifeInsuranceDirectoryRow
            variant="labeledText"
            label="방문일"
            text={entry.visitInfo}
            styles={styles}
          />
        ) : null}
        {entry.contacts.length ? (
          <View style={styles.contacts}>
            <Stack gap="sm">
              {entry.contacts.map((contact, index) => (
                <LifeInsuranceDirectoryRow
                  key={contact.id || `${contact.name}-${index}`}
                  variant="contact"
                  name={contact.name}
                  position={contact.position}
                  phone={contact.phone}
                  onCopy={onCopy}
                  styles={styles}
                />
              ))}
            </Stack>
          </View>
        ) : (
          <AppText variant="caption">등록된 담당자가 없습니다.</AppText>
        )}
      </Stack>
    </Card>
  );
}

/** 일반보험 카드 전용 — 기존 2열(항목명 | 값+버튼) 레이아웃 유지 */
function GeneralPhoneRow({
  label,
  phone,
  onCopy,
  styles,
}: {
  label: string;
  phone: string;
  onCopy: (phone: string) => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const telHref = buildTelHref(phone);
  return (
    <Inline align="center" style={styles.phoneRow}>
      <View style={styles.label}>
        <AppText color="textSecondary">{label}</AppText>
      </View>
      <AppText style={styles.value} numberOfLines={1}>
        {phone ? formatPhone(phone) : '—'}
      </AppText>
      {phone ? (
        <Inline gap="xs" style={styles.actions}>
          <CustomerActionIcon
            kind="tel"
            accessibilityLabel={`${formatPhone(phone)} 전화`}
            onPress={() => openPhoneUrl(telHref)}
          />
          <CopyIconButton
            accessibilityLabel={`${formatPhone(phone)} 복사`}
            onPress={() => onCopy(phone)}
          />
        </Inline>
      ) : null}
    </Inline>
  );
}

type LifeInsuranceDirectoryRowProps = {
  styles: ReturnType<typeof createStyles>;
  onCopy?: (phone: string) => void;
} & (
  | { variant: 'labeled'; label: string; phone: string }
  | { variant: 'contact'; name: string; position: string; phone: string }
  | { variant: 'labeledText'; label: string; text: string }
);

/** 생명·손해보험 카드 전용: [라벨/이름·직책] [전화·내용] [복사] 3열 */
export function LifeInsuranceDirectoryRow(props: LifeInsuranceDirectoryRowProps) {
  const { styles } = props;
  const phone = props.variant === 'labeledText' ? '' : props.phone;
  const formattedPhone = phone ? formatPhone(phone) : '—';
  const telHref = phone ? buildTelHref(phone) : null;
  const onCopy = props.onCopy;

  return (
    <View style={styles.directoryRow}>
      <View style={styles.directoryLead}>
        {props.variant === 'contact' ? (
          <Stack gap="xs">
            {props.name ? <AppText>{props.name}</AppText> : null}
            {props.position ? (
              <AppText variant="caption" color="textSecondary">
                {props.position}
              </AppText>
            ) : !props.name ? (
              <AppText color="textSecondary">담당자</AppText>
            ) : null}
          </Stack>
        ) : (
          <AppText color="textSecondary" numberOfLines={1}>
            {props.label}
          </AppText>
        )}
      </View>
      <View style={styles.directoryContentCol}>
        {props.variant === 'labeledText' ? (
          <AppText style={styles.directoryContent}>{props.text}</AppText>
        ) : (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`${formattedPhone} 전화`}
            disabled={!telHref}
            onPress={() => {
              if (telHref) openPhoneUrl(telHref);
            }}
          >
            <AppText style={styles.directoryContent}>{formattedPhone}</AppText>
          </Pressable>
        )}
      </View>
      <View style={styles.directoryActionsSlot}>
        {props.variant !== 'labeledText' && phone && onCopy ? (
          <CopyIconButton
            accessibilityLabel={`${formattedPhone} 복사`}
            onPress={() => onCopy(phone)}
          />
        ) : null}
      </View>
    </View>
  );
}

export function createInsuranceContactCardStyles(theme: AppTheme) {
  return createStyles(theme);
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    root: { flex: 1 },
    content: {
      padding: theme.spacing.lg,
      paddingBottom: theme.spacing.xl,
      gap: theme.spacing.md,
    },
    listHeader: {
      gap: theme.spacing.md,
      marginBottom: theme.spacing.md,
    },
    tab: { flex: 1 },
    label: { width: 74, flexShrink: 0 },
    value: { flex: 1, minWidth: 0, fontWeight: '600' },
    phoneRow: {
      minHeight: 44,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    actions: { flexShrink: 0 },
    contacts: { paddingTop: theme.spacing.sm },
    directoryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
      minHeight: 44,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    directoryLead: {
      width: 80,
      flexShrink: 0,
      justifyContent: 'center',
    },
    directoryContentCol: {
      flex: 1,
      minWidth: 0,
      justifyContent: 'center',
    },
    directoryContent: {
      fontWeight: '600',
    },
    directoryActionsSlot: {
      width: theme.density.compact.controlVisualHeight,
      flexShrink: 0,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
  });
}
