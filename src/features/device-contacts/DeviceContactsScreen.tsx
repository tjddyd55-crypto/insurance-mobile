import { useQueryClient } from '@tanstack/react-query';
import { DeviceContactImportModal } from './DeviceContactImportModal';
import type { ImportGroup } from './deviceContactImportPlan';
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
  ModalShell,
  TextField,
  Button,
  Inline,
  Stack,
  useAppTheme,
  type AppTheme,
  Screen,
} from '../../design-system';
import { DeviceContactDetailModal } from './DeviceContactDetailModal';
import { buildDeviceGroupChoices, matchesDeviceGroupName } from './deviceContactGroupChoices';
import { DeviceContactsPermissionPanel } from './DeviceContactsPermissionPanel';
import {
  contactsPermissionPanelModel,
  deviceContactEmptyMessage,
  type ContactsPermissionPhase,
} from './deviceContactPermission';
import {
  DEVICE_CONTACT_FILTER_LABELS,
  contactFilterCounts, groupContactIds,
  selectDeviceContacts,
} from './deviceContactQuery';
import { DEFAULT_DEVICE_CONTACT_FILTER } from './deviceContactTypes';
import {
  buildDeviceContactDialUrl,
} from './deviceContactRegistration';
import { deviceContactStore } from './deviceContactSession';
import type { DeviceContactFilter, DeviceContactRecord } from './deviceContactTypes';
import { useDeviceContacts } from './useDeviceContacts';

const FILTERS: DeviceContactFilter[] = ['all', 'unregistered', 'customer'];

export function DeviceContactsScreen() {
  const { token, user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [importSelection, setImportSelection] = useState<{
    token: string;
    contacts: DeviceContactRecord[];
    groups: ImportGroup[];
  } | null>(null);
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
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const groups = comparison?.groups;
  const contacts = useMemo(() => snapshot.contacts.filter(contact => contact.normalizedPhones.length), [snapshot.contacts]);
  const [groupFilterOpen, setGroupFilterOpen] = useState(false);
  const [groupSearch, setGroupSearch] = useState('');
  const groupChoices = useMemo(() => groups ? buildDeviceGroupChoices(contacts, groups) : [], [contacts, groups]);
  const visibleGroups = selectedGroups.filter(id => groupChoices.some(group => group.id === id));
  const contactIds = groups ? groupContactIds(contacts, groupChoices, visibleGroups) : null;
  const scoped = contactIds ? contacts.filter(contact => contactIds.has(contact.contactId)) : contacts;
  const counts = comparison ? contactFilterCounts(scoped.map(contact => ({ matchState: contact.matchedCustomerIds.length ? 'customer' : 'unregistered' }))) : null;
  const canClassifyUnknown = Boolean(comparison && !snapshot.customerIndexTruncated);
  const effectiveFilter = snapshot.customerIndexTruncated && filter === 'unregistered' ? 'all' : filter;
  const visible = comparison ? selectDeviceContacts(scoped, 'all', query).filter(contact => {
    const existing = contact.matchedCustomerIds.length > 0;
    if (!existing && !canClassifyUnknown && effectiveFilter !== 'all') return false;
    return effectiveFilter === 'all' || (effectiveFilter === 'customer' ? existing : !existing);
  }) : [];
  const groupControls = groups ? (
    <Button label={`그룹 선택: ${visibleGroups.length ? `${visibleGroups.length}개 그룹 선택` : '전체 그룹'} ▾`}
      variant="secondary" onPress={() => { setGroupSearch(''); setGroupFilterOpen(true); }} />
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


  return (
    <View style={styles.root}>
      <AppHeader
        title="휴대폰 연락처"
        showMenu={false}
        showBack
        rightAction={<Button label="새로고침" size="sm" variant="ghost" onPress={() => void refresh('manual')} />}
      />
      {token && groups && canClassifyUnknown && contacts.length ? (
        <Button label="연락처 가져오기" onPress={() => setImportSelection({ token, groups, contacts })} />
      ) : null}
      {importSelection && importSelection.token === token ? <DeviceContactImportModal {...importSelection}
        onClose={() => setImportSelection(null)} onImported={() => {
          void queryClient.invalidateQueries({ queryKey: ['customers'] });
          setImportSelection(null);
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
            setSelectedId(contactId);
          }}
        />
      </Screen>
      <ModalShell open={groupFilterOpen} title="그룹 필터" onRequestClose={() => setGroupFilterOpen(false)}>
        <Stack gap="sm">
          <TextField placeholder="그룹명 검색" value={groupSearch} onChangeText={setGroupSearch} />
          <Button label="전체 그룹" variant={!visibleGroups.length ? 'selected' : 'secondary'}
            onPress={() => setSelectedGroups([])} />
          {groupChoices.filter(group => matchesDeviceGroupName(group.name, groupSearch)).map(group => {
            const checked = visibleGroups.includes(group.id);
            return <Button key={group.id} label={`${group.name} · ${group.contactIds.length.toLocaleString()}명`}
              accessibilityRole="checkbox" accessibilityState={{ checked }} variant={checked ? 'selected' : 'secondary'}
              onPress={() => setSelectedGroups(previous => checked ? previous.filter(id => id !== group.id) : [...previous, group.id])} />;
          })}
          <Button label="완료" onPress={() => setGroupFilterOpen(false)} />
        </Stack>
      </ModalShell>
      <DeviceContactDetailModal
        contact={selected}
        customers={snapshot.customers}
        onClose={() => setSelectedId(null)}
        onCall={(phone) => void openDial(phone, 'tel')}
        onSms={(phone) => void openDial(phone, 'sms')}
        onOpenCustomer={openCustomer}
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
    <Pressable accessibilityRole="button" accessibilityLabel={`${contact.displayName || '이름 없음'} ${(contact.matchedCustomerIds.length ? '기존 고객' : '미등록')}`} onPress={onPress} style={styles.card}>
      <Inline justify="space-between">
        <AppText variant="bodyStrong" numberOfLines={1} style={styles.name}>
          {contact.displayName.trim() || '이름 없음'}
        </AppText>
        <Badge
          label={(contact.matchedCustomerIds.length ? '기존 고객' : '미등록')}
          tone={contact.matchedCustomerIds.length ? 'success' : 'default'}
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
