import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../api/client';
import { AppText, Button, Card, Stack } from '../../design-system';
import type { ClaimEntry } from './claimCaseApi';
import { formatClaimDate } from './claimsModel';

type Row = { id: number; caseId?: number | null; status: string; customerName?: string; insuranceCompanyName?: string;
  createdAt?: string; updatedAt?: string };

export function AgentClaimHistory({ token, busy, onOpen }: {
  token: string;
  busy: boolean;
  onOpen: (entry: ClaimEntry) => void;
}) {
  const history = useQuery({
    queryKey: ['insurance-claim-cases', 'agent-history'],
    queryFn: async () => {
      const [claims, pending] = await Promise.all([
        apiRequest<{ requests: Row[] }>('/api/insurance-claim/requests', { token }),
        apiRequest<{ drafts: Row[] }>('/api/insurance-claim/drafts-without-companies', { token }),
      ]);
      const rows = [...claims.requests, ...pending.drafts.map((row) => ({ ...row, caseId: row.id }))]
        .sort((a, b) => (b.updatedAt ?? b.createdAt ?? '').localeCompare(a.updatedAt ?? a.createdAt ?? '') || b.id - a.id);
      const distinct = new Map<string, Row & { companies: string[] }>();
      for (const row of rows) {
        const key = row.caseId ? `case-${row.caseId}` : `request-${row.id}`;
        if (!distinct.has(key)) distinct.set(key, { ...row, companies: [] });
        const companies = distinct.get(key)?.companies;
        if (row.insuranceCompanyName && !companies?.includes(row.insuranceCompanyName)) companies?.push(row.insuranceCompanyName);
      }
      return [...distinct.entries()];
    },
  });
  return (
    <Stack gap="sm">
      {history.isPending ? <AppText>청구내역을 불러오는 중…</AppText> : null}
      {history.error ? <><AppText color="danger">{history.error.message}</AppText>
        <Button label="다시 시도" onPress={() => void history.refetch()} /></> : null}
      {history.data?.length === 0 ? <AppText>등록된 청구 건이 없습니다.</AppText> : null}
      {history.data?.map(([key, row]) => {
        const draft = ['draft', 'ready', 'signature_pending'].includes(row.status);
        const entry: ClaimEntry | null = row.caseId
          ? { kind: draft ? 'resume' : 'reclaim', caseId: row.caseId }
          : draft ? null : { kind: 'legacy_reclaim', requestId: row.id };
        return (
          <Card key={key} variant="outlined">
            <Stack gap="xs">
              <AppText variant="title">{row.customerName || '고객'}</AppText>
              <AppText>{row.companies.join(' · ') || '미선택'}</AppText>
              <AppText variant="caption">{formatClaimDate(row.updatedAt ?? row.createdAt ?? '')} · {draft ? '작성 중' : '청구 기록'}</AppText>
              {entry ? <Button label={draft ? '이어서 작성' : '재청구'} disabled={busy}
                onPress={() => onOpen(entry)} /> : null}
            </Stack>
          </Card>
        );
      })}
    </Stack>
  );
}
