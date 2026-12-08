import { useQuery } from "@tanstack/react-query";

import { apiRequest } from "../../api/client";
import { AppText, Button, Card, Inline, Stack } from "../../design-system";
import { formatClaimDate } from "./claimsModel";

type ClaimCaseHistoryRow = {
  id: number;
  createdAt: string;
  status: string;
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
}: {
  customerId: number;
  token: string;
}) {
  const history = useQuery({
    queryKey: ["insurance-claim-cases", customerId],
    queryFn: async () => {
      const result = await apiRequest<{ cases: ClaimCaseHistoryRow[] }>(
        `/api/customers/${customerId}/insurance-claim/cases`,
        { token },
      );
      return result.cases;
    },
  });

  return (
    <Stack gap="sm">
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
        const companies = row.requestSummaries.map((request) => request.companyName).filter(Boolean);
        return (
          <Card key={row.id} variant="outlined">
            <Stack gap="xs">
              <Inline justify="space-between">
                <AppText variant="caption">{formatClaimDate(row.createdAt)}</AppText>
                <AppText variant="label">{STATUS_LABELS[row.status] ?? "청구 기록"}</AppText>
              </Inline>
              <AppText variant="title">{companies.join(" · ") || "보험회사 미선택"}</AppText>
              <AppText variant="caption">첨부 {row.attachmentsCount}개</AppText>
            </Stack>
          </Card>
        );
      })}
    </Stack>
  );
}
