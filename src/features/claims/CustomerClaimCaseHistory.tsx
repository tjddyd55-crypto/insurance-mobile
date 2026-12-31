import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { apiRequest } from "../../api/client";
import { AppText, Badge, Button, Card, Inline, Stack } from "../../design-system";
import {
  CustomerClaimAppImportPickerModal,
  type CustomerClaimAppRequestRow,
} from "./CustomerClaimAppImportPickerModal";
import type { ClaimEntry } from "./claimCaseApi";
import {
  CLAIM_HISTORY_STATE_BADGE_TONES,
  CLAIM_HISTORY_STATE_LABELS,
  claimHistoryAction,
  claimHistoryHasFinalPdf,
  deriveClaimHistoryState,
} from "./claimHistoryStatus";
import { formatClaimDate } from "./claimsModel";

type ClaimCaseHistoryRow = {
  id: number;
  createdAt: string;
  updatedAt?: string;
  status: string;
  editable?: boolean;
  attachmentsCount: number;
  requestSummaries: {
    companyName: string | null;
    status?: string;
    faxStatus?: string | null;
  }[];
};

export function CustomerClaimCaseHistory({
  customerId,
  token,
  onOpen,
  busy,
}: {
  customerId: number;
  token: string;
  onOpen: (entry: ClaimEntry) => void;
  busy: boolean;
}) {
  const [importPickerOpen, setImportPickerOpen] = useState(false);

  useEffect(() => {
    setImportPickerOpen(false);
  }, [customerId]);

  const history = useQuery({
    queryKey: ["insurance-claim-cases", customerId],
    queryFn: async () => {
      const result = await apiRequest<{ cases: ClaimCaseHistoryRow[] }>(
        `/api/customers/${customerId}/insurance-claim/cases`,
        { token },
      );
      return [...result.cases].sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt) || b.id - a.id);
    },
  });

  const incoming = useQuery({
    queryKey: ["insurance-claim-app-requests", customerId],
    queryFn: () => apiRequest<{ requests: CustomerClaimAppRequestRow[] }>(
      `/api/insurance-claim/customers/${customerId}/app-requests`, { token },
    ),
  });

  const appRequests = incoming.data?.requests ?? [];

  const openCustomerAppImport = (requestId: number) => {
    if (!appRequests.some((row) => row.id === requestId)) return;
    setImportPickerOpen(false);
    onOpen({ kind: "customer_app", customerId, requestId });
  };

  return (
    <Stack gap="sm">
      {appRequests.length > 0 ? (
        <Button
          variant="secondary"
          disabled={busy}
          label={
            appRequests.length === 1
              ? `고객 앱 청구 불러오기 · ${appRequests[0].title ?? "청구 요청"}`
              : `고객 앱 청구 불러오기 (${appRequests.length}건)`
          }
          onPress={() => {
            if (appRequests.length === 1) {
              openCustomerAppImport(appRequests[0].id);
              return;
            }
            setImportPickerOpen(true);
          }}
        />
      ) : null}
      <CustomerClaimAppImportPickerModal
        open={importPickerOpen}
        requests={appRequests}
        busy={busy}
        onClose={() => setImportPickerOpen(false)}
        onSelect={openCustomerAppImport}
      />
      <AppText variant="heading">청구내역</AppText>
      {history.isPending ? <AppText color="textSecondary">청구내역을 불러오는 중…</AppText> : null}
      {history.isError ? (
        <Stack gap="xs">
          <AppText color="textSecondary">청구내역을 불러오지 못했습니다.</AppText>
          <Button label="다시 시도" variant="secondary" onPress={() => void history.refetch()} />
        </Stack>
      ) : null}
      {history.data?.length === 0 ? (
        <AppText color="textSecondary">등록된 청구 건이 없습니다.</AppText>
      ) : null}
      {history.data?.map((row) => {
        const requestStatuses = row.requestSummaries
          .map((request) => request.status)
          .filter((status): status is string => Boolean(status));
        const requestFaxStatuses = row.requestSummaries.map((request) => request.faxStatus);
        const state = deriveClaimHistoryState({
          statuses: requestStatuses,
          faxStatuses: requestFaxStatuses,
          caseEditable: row.editable,
          caseStatus: row.status,
        });
        const hasFinalPdf = claimHistoryHasFinalPdf(requestStatuses);
        const action = claimHistoryAction(state, { hasFinalPdf });
        const companies = row.requestSummaries.map((request) => request.companyName).filter(Boolean);
        return (
          <Card key={row.id} variant="outlined">
            <Stack gap="xs">
              <Inline justify="space-between" align="center">
                <AppText variant="caption">{formatClaimDate(row.createdAt)}</AppText>
                <Badge
                  label={CLAIM_HISTORY_STATE_LABELS[state]}
                  tone={CLAIM_HISTORY_STATE_BADGE_TONES[state]}
                />
              </Inline>
              <AppText variant="title">{companies.join(" · ") || "보험회사 미선택"}</AppText>
              <AppText variant="caption">첨부 {row.attachmentsCount}개</AppText>
              <Button label={action.label} variant="secondary" disabled={busy}
                onPress={() => onOpen({ kind: "resume", caseId: row.id })} />
            </Stack>
          </Card>
        );
      })}
    </Stack>
  );
}
