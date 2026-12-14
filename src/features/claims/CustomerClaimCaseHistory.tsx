import {FaxPanel} from "./FaxPanel";
import { useQuery } from "@tanstack/react-query";

import { apiRequest } from "../../api/client";
import { AppText, Button, Card, Inline, Stack } from "../../design-system";
import type { ClaimEntry } from "./claimCaseApi";
import { formatClaimDate } from "./claimsModel";

type ClaimCaseHistoryRow = {
  id: number;
  createdAt: string;
  updatedAt?: string;
  status: string;
  editable?: boolean;
  attachmentsCount: number;
  requestSummaries: { companyName: string | null }[];
};

const STATUS_LABELS: Readonly<Record<string, string>> = {
  draft: "작성 중",
  ready: "작성 완료",
  signed: "서명 완료",
  completed: "완료",
  canceled: "취소",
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
    queryFn: () => apiRequest<{ requests: { id: number; title: string | null; files: { id: number }[] }[] }>(
      `/api/insurance-claim/customers/${customerId}/app-requests`, { token },
    ),
  });

  return (
    <Stack gap="sm">
      {incoming.data?.requests.map((request) => (
        <Button key={request.id} variant="secondary" disabled={busy}
          label={`고객 앱 청구 불러오기 · ${request.title ?? "청구 요청"}`}
          onPress={() => onOpen({ kind: "customer_app", customerId, requestId: request.id })} />
      ))}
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
        const editable = row.editable ?? ["draft", "ready", "signature_pending"].includes(row.status);
        const companies = row.requestSummaries.map((request) => request.companyName).filter(Boolean);
        return (
          <Card key={row.id} variant="outlined">
          <FaxPanel summary token={token} id={row.id}/>
            <Stack gap="xs">
              <Inline justify="space-between">
                <AppText variant="caption">{formatClaimDate(row.createdAt)}</AppText>
                <AppText variant="label">{STATUS_LABELS[row.status] ?? "청구 기록"}</AppText>
              </Inline>
              <AppText variant="title">{companies.join(" · ") || "보험회사 미선택"}</AppText>
              <AppText variant="caption">첨부 {row.attachmentsCount}개</AppText>
              {editable ? (
                <Button label="이어서 작성" variant="secondary" disabled={busy}
                  onPress={() => onOpen({ kind: "resume", caseId: row.id })} />
              ) : null}
              {!editable ? (
                <Button label="재청구" variant="secondary" disabled={busy}
                  onPress={() => onOpen({ kind: "reclaim", caseId: row.id })} />
              ) : null}
            </Stack>
          </Card>
        );
      })}
    </Stack>
  );
}
