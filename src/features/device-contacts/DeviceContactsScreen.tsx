import { useQueryClient } from '@tanstack/react-query';
import { DeviceContactImportModal } from './DeviceContactImportModal';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useAuth } from '../../auth/AuthProvider';
import { AppHeader } from '../../components/AppHeader';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { LoadingState } from '../../components/LoadingState';
import { SearchControlRow } from '../../components/SearchControlRow';
import {
  AppText,
  Badge,
  Button,
  Inline,
  Stack,
  useAppTheme,
  type AppTheme,
  Screen,
} from '../../design-system';
import { DeviceContactDetailModal } from './DeviceContactDetailModal';
import { DeviceContactsPermissionPanel } from './DeviceContactsPermissionPanel';
import {
  contactsPermissionPanelModel,
  deviceContactEmptyMessage,
  type ContactsPermissionPhase,
} from './deviceContactPermission';
import {
  DEVICE_CONTACT_FILTER_LABELS,
  contactFilterCounts, groupContactIds, UNGROUPED_CONTACTS,
  selectDeviceContacts,
} from './deviceContactQuery';
import { DEFAULT_DEVICE_CONTACT_FILTER } from './deviceContactTypes';
import {
  buildContactRegistrationParams,
  buildDeviceContactDialUrl,
  decideContactRegistration,
} from './deviceContactRegistration';
import { deviceContactStore } from './deviceContactSession';
import type { DeviceContactFilter, DeviceContactRecord } from './deviceContactTypes';
import { useDeviceContacts } from './useDeviceContacts';

const FILTERS: DeviceContactFilter[] = ['all', 'unregistered', 'customer', 'duplicate'];

const MATCH_LABEL = {
  customer: '고객',
  unregistered: '미등록',
  duplicate: '중복 후보',
} as const;

export function DeviceContactsScreen() {
  const { token, user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [importCandidates, setImportCandidates] = useState<DeviceContactRecord[] | null>(null);
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const snapshot = useSyncExternalStore(
    deviceContactStore.subscribe,
    deviceContactStore.getSnapshot,
    deviceContactStore.getSnapshot,
  );
  const { phase, loading, refreshing, errorMessage, refresh, requestAccess, comparison } = useDeviceContacts(
    user ? { id: user.id, gaId: user.gaId } : null,
    token,
  );
  const [filter, setFilter] = useState<DeviceContactFilter>(DEFAULT_DEVICE_CONTACT_FILTER);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [alreadyCustomerId, setAlreadyCustomerId] = useState<number | null>(null);
  const [candidateNotice, setCandidateNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const groups = comparison?.groups;
  const contacts = snapshot.contacts;
  const groupChoices = useMemo(() => {
    if (!groups) return [];
    const visibleIds = new Set(contacts.map(contact => contact.contactId));
    const ungrouped = groupContactIds(contacts, groups, [UNGROUPED_CONTACTS]);
    return [
      ...groups.map(group => ({ id: group.id, name: group.name, count: new Set(group.contactIds.filter(id => visibleIds.has(id))).size })),
      { id: UNGROUPED_CONTACTS, name: '그룹 미지정', count: ungrouped?.size ?? 0 },
    ];
  }, [contacts, groups]);
  const visibleGroups = selectedGroups.filter(id => groupChoices.some(group => group.id === id));
  const contactIds = groups ? groupContactIds(contacts, groups, visibleGroups) : null;
  const scoped = contactIds ? contacts.filter(contact => contactIds.has(contact.contactId)) : contacts;
  const counts = comparison ? contactFilterCounts(scoped) : null;
  const canClassifyUnknown = Boolean(comparison && !snapshot.customerIndexTruncated);
  const effectiveFilter = snapshot.customerIndexTruncated && filter === 'unregistered' ? 'all' : filter;
  const visible = comparison ? selectDeviceContacts(scoped, effectiveFilter, query).filter(
    contact => canClassifyUnknown || contact.matchState !== 'unregistered',
  ) : [];
  const importable = canClassifyUnknown ? visible.filter(contact =>
    contact.matchState === 'unregistered' && Boolean(contact.displayName.trim() && contact.normalizedPhones[0]),
  ) : [];
  const groupControls = groups ? (
    <Inline wrap>
      <Button label="전체 그룹" size="sm" variant={!visibleGroups.length ? 'selected' : 'secondary'}
        onPress={() => setSelectedGroups([])} />
      {groupChoices.map(group => {
        const checked = visibleGroups.includes(group.id);
        return <Button key={group.id} label={`${group.name} ${group.count.toLocaleString()}건`} size="sm"
          accessibilityRole="checkbox" accessibilityState={{ checked }}
          variant={checked ? 'selected' : 'secondary'}
          onPress={() => setSelectedGroups(previous => checked ? previous.filter(id => id !== group.id) : [...previous, group.id])} />;
      })}
    </Inline>
  ) : comparison ? <AppText variant="caption" color="textSecondary">
    {comparison.groupError ? '주소록 그룹을 읽지 못했습니다. 새로고침해 주세요.' : '그룹 조회에는 최신 Android 설치 파일이 필요합니다.'}
  </AppText> : null;
  const selected = snapshot.contacts.find((contact) => contact.contactId === selectedId) ?? null;
  const emptyMessage = deviceContactEmptyMessage({
    filter: effectiveFilter,
    query,
    totalContacts: snapshot.contacts.length,
    visibleCount: visible.length,
  });

  const openDial = async (phone: string, scheme: 'tel' | 'sms') => {
    const url = buildDeviceContactDialUrl(phone, scheme);
    if (!url) {
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      setActionError(scheme === 'tel' ? '전화 앱을 열지 못했습니다.' : '문자 앱을 열지 못했습니다.');
    }
  };

  const openCustomer = (customerId: number) => {
    setSelectedId(null);
    router.push(`/customers/${customerId}`);
  };

  const registerSelected = () => {
    if (!selected || !comparison || snapshot.customerIndexTruncated) {
      setActionError("고객 대조가 완료된 뒤 등록해 주세요.");
      return;
    }
    const fresh = deviceContactStore.rematchContact(selected.contactId) ?? selected;
    const decision = decideContactRegistration(fresh.matchedCustomerIds);
    if (decision.type === 'already_registered') {
      setAlreadyCustomerId(decision.customerId);
      return;
    }
    if (decision.type === 'choose_candidate') {
      setCandidateNotice('이미 등록된 고객이 여러 명입니다. 아래에서 고객을 선택해 주세요.');
      return;
    }
    const params = buildContactRegistrationParams(fresh);
    setSelectedId(null);
    router.push({ pathname: '/customers/new', params: { name: params.name, phone: params.phone, source: params.source } });
  };

  return (
    <View style={styles.root}>
      <AppHeader
        title="휴대폰 연락처"
        showMenu={false}
        showBack
        rightAction={<Button label="새로고침" size="sm" variant="ghost" onPress={() => void refresh('manual')} />}
      />
      {token && importable.length ? (
        <Button label="연락처 가져오기" onPress={() => setImportCandidates(importable)} />
      ) : null}
      {token && importCandidates ? <DeviceContactImportModal contacts={importCandidates} token={token}
        onClose={() => setImportCandidates(null)} onImported={() => {
          void queryClient.invalidateQueries({ queryKey: ['customers'] });
          void refresh('manual');
        }} /> : null}
      <Screen padded={false}>
        <ContactsBody
          phase={phase}
          loading={loading}
          refreshing={refreshing}
          errorMessage={errorMessage ?? actionError}
          contacts={comparison ? snapshot.contacts : []}
          counts={counts}
          groupControls={groupControls}
          visible={visible}
          filter={effectiveFilter}
          query={query}
          truncated={snapshot.customerIndexTruncated}
          cacheFailed={snapshot.cacheWrite === 'failed'}
          emptyMessage={emptyMessage}
          onRetry={() => void refresh('manual')}
          onRequestAccess={() => void requestAccess()}
          onOpenSettings={() => {
            void Linking.openSettings().catch(() => {
              setActionError('설정 화면을 열지 못했습니다.');
            });
          }}
          onQueryChange={setQuery}
          onFilterChange={setFilter}
          onRefresh={() => void refresh('manual')}
          onOpenContact={(contactId) => {
            setCandidateNotice(null);
            setSelectedId(contactId);
          }}
        />
      </Screen>
      <DeviceContactDetailModal
        contact={selected}
        customers={snapshot.customers}
        alreadyRegistered={alreadyCustomerId != null}
        candidateNotice={candidateNotice}
        onClose={() => setSelectedId(null)}
        onCall={(phone) => void openDial(phone, 'tel')}
        onSms={(phone) => void openDial(phone, 'sms')}
        onOpenCustomer={openCustomer}
        onRegister={registerSelected}
        onConfirmAlready={() => {
          const customerId = alreadyCustomerId;
          setAlreadyCustomerId(null);
          if (customerId != null) {
            openCustomer(customerId);
          }
        }}
        onDismissAlready={() => setAlreadyCustomerId(null)}
      />
    </View>
  );
}

function ContactsBody(props: {
  phase: ContactsPermissionPhase;
  loading: boolean;
  refreshing: boolean;
  errorMessage: string | null;
  contacts: DeviceContactRecord[];
  counts: ReturnType<typeof contactFilterCounts> | null;
  groupControls: React.ReactNode;
  visible: DeviceContactRecord[];
  filter: DeviceContactFilter;
  query: string;
  truncated: boolean;
  cacheFailed: boolean;
  emptyMessage: string | null;
  onRetry: () => void;
  onRequestAccess: () => void;
  onOpenSettings: () => void;
  onQueryChange: (value: string) => void;
  onFilterChange: (filter: DeviceContactFilter) => void;
  onRefresh: () => void;
  onOpenContact: (contactId: string) => void;
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (props.phase === 'checking' || ((props.loading || props.refreshing) && !props.counts && props.phase === 'granted')) {
    return <LoadingState message="연락처를 불러오는 중…" />;
  }
  if (contactsPermissionPanelModel(props.phase)) {
    return (
      <DeviceContactsPermissionPanel
        phase={props.phase}
        onRequestAccess={props.onRequestAccess}
        onOpenSettings={props.onOpenSettings}
      />
    );
  }
  if (props.errorMessage && props.contacts.length === 0) {
    return <ErrorState title="연락처를 불러오지 못했습니다" message={props.errorMessage} onRetry={props.onRetry} />;
  }
  return (
    <FlatList
      data={props.visible}
      keyExtractor={(item) => item.contactId}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={props.refreshing} onRefresh={props.onRefresh} />}
      ListHeaderComponent={
        <ContactListHeader
          filter={props.filter}
          counts={props.counts}
          groupControls={props.groupControls}
          query={props.query}
          truncated={props.truncated}
          cacheFailed={props.cacheFailed}
          errorMessage={props.errorMessage}
          onQueryChange={props.onQueryChange}
          onFilterChange={props.onFilterChange}
        />
      }
      ListEmptyComponent={props.emptyMessage ? <EmptyState title={props.emptyMessage} /> : null}
      renderItem={({ item }) => <ContactRow contact={item} onPress={() => props.onOpenContact(item.contactId)} />}
    />
  );
}

function ContactListHeader(props: {
  counts: ReturnType<typeof contactFilterCounts> | null;
  groupControls: React.ReactNode;
  filter: DeviceContactFilter;
  query: string;
  truncated: boolean;
  cacheFailed: boolean;
  errorMessage: string | null;
  onQueryChange: (value: string) => void;
  onFilterChange: (filter: DeviceContactFilter) => void;
}) {
  return (
    <Stack gap="sm">
      <SearchControlRow
        placeholder="이름, 번호, 회사"
        accessibilityLabel="연락처 검색"
        value={props.query}
        onChangeText={props.onQueryChange}
        onSubmit={() => undefined}
        showSearchButton={false}
      />
      {props.groupControls}
      <Inline wrap>
        {FILTERS.map((filter) => (
          <Button
            key={filter}
            label={`${DEVICE_CONTACT_FILTER_LABELS[filter]} ${props.counts && !(props.truncated && filter === "unregistered") ? props.counts[filter].toLocaleString() : "—"}`}
            disabled={props.truncated && filter === "unregistered"}
            size="sm"
            variant={props.filter === filter ? 'selected' : 'secondary'}
            onPress={() => props.onFilterChange(filter)}
          />
        ))}
      </Inline>
      {props.truncated ? (
        <AppText variant="caption" color="textSecondary">
          고객 대조 범위를 초과하여 미등록 건수와 가져오기를 표시할 수 없습니다.
        </AppText>
      ) : null}
      {props.cacheFailed ? (
        <AppText variant="caption" color="danger">
          연락처 대조 캐시를 저장하지 못했습니다. 이번 화면의 결과는 유지됩니다.
        </AppText>
      ) : null}
      {props.errorMessage ? <AppText color="danger">{props.errorMessage}</AppText> : null}
    </Stack>
  );
}

function ContactRow({ contact, onPress }: { contact: DeviceContactRecord; onPress: () => void }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const phone = contact.phones[0] || '전화번호 없음';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${contact.displayName || '이름 없음'} ${MATCH_LABEL[contact.matchState]}`} onPress={onPress} style={styles.card}>
      <Inline justify="space-between">
        <AppText variant="bodyStrong" numberOfLines={1} style={styles.name}>
          {contact.displayName.trim() || '이름 없음'}
        </AppText>
        <Badge
          label={MATCH_LABEL[contact.matchState]}
          tone={contact.matchState === 'duplicate' ? 'warning' : contact.matchState === 'customer' ? 'success' : 'default'}
        />
      </Inline>
      <AppText variant="body" color="textSecondary">{phone}</AppText>
      {contact.organization ? <AppText variant="caption" color="textMuted">{contact.organization}</AppText> : null}
    </Pressable>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.colors.background },
    list: { padding: theme.layout.screenPaddingHorizontal, gap: theme.spacing.sm, flexGrow: 1 },
    card: {
      gap: theme.spacing.xs,
      padding: theme.spacing.md,
      borderRadius: theme.radius.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    name: { flex: 1, marginRight: theme.spacing.sm },
  });
}
