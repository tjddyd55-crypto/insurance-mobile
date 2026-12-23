import { useState } from 'react';
import { Alert } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useAuth } from '../../auth/AuthProvider';
import { phoneSearchNeedles, uniqueMatchKeys } from '../device-contacts/phoneMatchKey';
import { apiRequest } from '../../api/client';
import { AppText, Badge, Button, Card, IconButton, Inline, Stack, TextField } from '../../design-system';
import type { ClaimEntry } from './claimCaseApi';
import {
  CLAIM_HISTORY_STATE_BADGE_TONES,
  CLAIM_HISTORY_STATE_LABELS,
  claimHistoryAction,
  claimHistoryHasFinalPdf,
  deriveClaimHistoryState,
} from './claimHistoryStatus';
import { formatClaimDate } from './claimsModel';

type Row = {
  id: number;
  caseId?: number | null;
  caseEditable?: boolean;
  canDelete?: boolean;
  customerId?: number;
  status: string;
  faxStatus?: string | null;
  customerName?: string;
  insuranceCompanyName?: string;
  createdAt?: string;
  updatedAt?: string;
  unassignedDraft?: boolean;
};

type GroupedRow = Row & {
  companies: string[];
  requestStatuses: string[];
  requestFaxStatuses: (string | null | undefined)[];
};

const LEGACY_IN_PROGRESS = new Set(['draft', 'ready', 'signature_pending']);

export function AgentClaimHistory({ token, busy, onOpen }: {
  token: string;
  busy: boolean;
  onOpen: (entry: ClaimEntry) => void;
}) {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const contacts = useQuery({
    queryKey: ['insurance-claim-cases', 'history-phone-index', user?.id, user?.gaId],
    queryFn: () => apiRequest<{ customers: { id: number; phone: string }[] }>('/api/customers/device-contact-index', { token }),
    enabled: /\d/.test(search) && /^[+()\d .-]+$/.test(search.trim()),
  });
  const history = useQuery({
    queryKey: ['insurance-claim-cases', 'agent-history', user?.id, user?.gaId],
    queryFn: async () => {
      const [claims, pending] = await Promise.all([
        apiRequest<{ requests: Row[] }>('/api/insurance-claim/requests', { token }),
        apiRequest<{ drafts: Row[] }>('/api/insurance-claim/drafts-without-companies', { token }),
      ]);
      const rows = [...claims.requests, ...pending.drafts.map((row) => ({ ...row, caseId: row.id, unassignedDraft: true }))]
        .sort((a, b) => (b.updatedAt ?? b.createdAt ?? '').localeCompare(a.updatedAt ?? a.createdAt ?? '') || b.id - a.id);
      const distinct = new Map<string, GroupedRow>();
      for (const row of rows) {
        const key = row.caseId ? `case-${row.caseId}` : `request-${row.id}`;
        if (!distinct.has(key)) {
          distinct.set(key, {
            ...row,
            companies: [],
            requestStatuses: [],
            requestFaxStatuses: [],
          });
        }
        const grouped = distinct.get(key)!;
        if (row.insuranceCompanyName && !grouped.companies.includes(row.insuranceCompanyName)) {
          grouped.companies.push(row.insuranceCompanyName);
        }
        if (!row.unassignedDraft) {
          grouped.requestStatuses.push(row.status);
          grouped.requestFaxStatuses.push(row.faxStatus);
        }
      }
      return [...distinct.entries()];
    },
  });
  const remove = useMutation({
    mutationFn: (row: Row) => apiRequest(row.caseId
      ? `/api/insurance-claim/cases/${row.caseId}`
      : `/api/insurance-claim/requests/${row.id}`, { token, method: 'DELETE' }),
    onSuccess: () => history.refetch(),
  });
  const term = search.trim().toLowerCase();
  const digits = /^[+()\d .-]+$/.test(term) ? phoneSearchNeedles(term) : [];
  const phones = new Map(contacts.data?.customers.map(row => [row.id, uniqueMatchKeys([row.phone])]));
  const filtered = history.data?.filter(([, row]) =>
    !term || row.customerName?.toLowerCase().includes(term) ||
      (row.customerId && phones.get(row.customerId)?.some(phone => digits.some(needle => phone.includes(needle)))));
  return (
    <Stack gap="sm">
      <TextField placeholder="고객명 또는 전화번호 검색" value={search} onChangeText={setSearch} />
      {digits.length > 0 && contacts.isFetching ? <AppText>전화번호 검색 중…</AppText> : null}
      {digits.length > 0 && contacts.isError ? <AppText color="danger">전화번호를 불러오지 못했습니다.</AppText> : null}
      {remove.isError ? <AppText color="danger">{remove.error.message}</AppText> : null}
      {history.isPending ? <AppText>청구내역을 불러오는 중…</AppText> : null}
      {history.error ? <><AppText color="danger">{history.error.message}</AppText>
        <Button label="다시 시도" onPress={() => void history.refetch()} /></> : null}
      {filtered?.length === 0 && !(digits.length > 0 && contacts.isFetching) ? <AppText>{term ? '검색 결과가 없습니다.' : '등록된 청구 건이 없습니다.'}</AppText> : null}
      {filtered?.map(([key, row]) => {
        const state = deriveClaimHistoryState({
          statuses: row.requestStatuses,
          faxStatuses: row.requestFaxStatuses,
          caseEditable: row.caseId != null ? row.caseEditable : undefined,
          caseStatus: row.status,
        });
        const hasFinalPdf = claimHistoryHasFinalPdf(row.requestStatuses);
        const action = claimHistoryAction(state, { hasFinalPdf });
        const legacyDraft = !row.caseId && LEGACY_IN_PROGRESS.has(row.status);
        const entry: ClaimEntry | null = row.caseId
          ? { kind: 'resume', caseId: row.caseId }
          : legacyDraft ? null : { kind: 'legacy_reclaim', requestId: row.id };
        return (
          <Card key={key} variant="outlined">
            <Stack gap="xs">
              <Inline justify="space-between">
                <AppText variant="title">{row.customerName || '고객'}</AppText>
                {row.canDelete === true ? <IconButton accessibilityLabel="청구내역 삭제" variant="ghost" tone="danger"
                  icon={(color) => <SymbolView name={{ ios: 'trash', android: 'delete' }} size={18} tintColor={color}
                    fallback={<AppText variant="caption" color="danger">삭제</AppText>} />}
                  disabled={busy || remove.isPending}
                  onPress={() => {
                    Alert.alert('청구내역을 삭제하시겠습니까?', row.companies.length > 1
                      ? '이 청구에 포함된 모든 보험회사 내역이 함께 삭제됩니다.' : undefined, [
                      { text: '취소', style: 'cancel' },
                      { text: '삭제', style: 'destructive', onPress: () => remove.mutate(row) },
                    ]);
                  }} /> : null}
              </Inline>
              {row.canDelete === false ? <AppText variant="caption">발송 중이거나 기록 보존 대상인 청구는 삭제할 수 없습니다.</AppText> : null}
              <AppText>{row.companies.join(' · ') || '미선택'}</AppText>
              <Inline justify="space-between" align="center">
                <AppText variant="caption">{formatClaimDate(row.updatedAt ?? row.createdAt ?? '')}</AppText>
                <Badge
                  label={CLAIM_HISTORY_STATE_LABELS[state]}
                  tone={CLAIM_HISTORY_STATE_BADGE_TONES[state]}
                />
              </Inline>
              {entry ? <Button label={action.label} disabled={busy}
                onPress={() => onOpen(entry)} /> : null}
            </Stack>
          </Card>
        );
      })}
    </Stack>
  );
}
