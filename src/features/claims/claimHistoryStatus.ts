export type ClaimHistoryState =
  | "writing"
  | "written"
  | "fax_sending"
  | "fax_failed"
  | "fax_sent";

const COMPLETE_REQUEST_STATUSES = new Set([
  "generated",
  "downloaded",
  "fax_ready",
  "fax_sent",
]);

const FAX_INACTIVE = new Set(["not_ready", "pending"]);

export const CLAIM_HISTORY_STATE_LABELS: Record<ClaimHistoryState, string> = {
  writing: "작성중",
  written: "작성완료",
  fax_sending: "팩스 전송중",
  fax_failed: "팩스 전송실패",
  fax_sent: "팩스 전송완료",
};

export const CLAIM_HISTORY_STATE_BADGE_TONES: Record<
  ClaimHistoryState,
  "default" | "success" | "warning" | "danger" | "info"
> = {
  writing: "default",
  written: "info",
  fax_sending: "warning",
  fax_failed: "danger",
  fax_sent: "success",
};

export function claimHistoryHasFinalPdf(statuses: string[]): boolean {
  return statuses.some((status) => COMPLETE_REQUEST_STATUSES.has(status));
}

function allRequestsFaxSent(
  statuses: string[],
  faxStatuses: (string | null | undefined)[],
): boolean {
  if (statuses.length === 0) return false;
  return statuses.every((status, index) => {
    const fax = faxStatuses[index];
    return fax === "sent" || status === "fax_sent";
  });
}

function hasFaxActivity(faxStatuses: (string | null | undefined)[]): boolean {
  return faxStatuses.some(
    (fax) => fax != null && fax !== "" && !FAX_INACTIVE.has(fax),
  );
}

function allRequestsComplete(statuses: string[]): boolean {
  return (
    statuses.length > 0 &&
    statuses.every((status) => COMPLETE_REQUEST_STATUSES.has(status))
  );
}

export function deriveClaimHistoryState(input: {
  statuses: string[];
  faxStatuses: (string | null | undefined)[];
  caseEditable?: boolean;
  caseStatus?: string;
}): ClaimHistoryState {
  const { statuses, faxStatuses, caseEditable, caseStatus } = input;

  if (statuses.length === 0) {
    if (caseStatus === "ready") return "written";
    return "writing";
  }

  if (allRequestsFaxSent(statuses, faxStatuses)) return "fax_sent";
  if (faxStatuses.some((fax) => fax === "sending")) return "fax_sending";
  if (faxStatuses.some((fax) => fax === "failed")) return "fax_failed";

  if (
    statuses.some((status) => COMPLETE_REQUEST_STATUSES.has(status)) ||
    allRequestsComplete(statuses)
  ) {
    return "written";
  }

  if (
    !hasFaxActivity(faxStatuses) &&
    caseEditable === false &&
    !allRequestsComplete(statuses)
  ) {
    return "written";
  }

  return "writing";
}

export function claimHistoryAction(
  state: ClaimHistoryState,
  opts: { hasFinalPdf: boolean },
): { label: string; mode: "resume" } {
  switch (state) {
    case "writing":
      return { label: "이어서 작성", mode: "resume" };
    case "written":
      return {
        label: opts.hasFinalPdf ? "팩스 전송" : "이어서 작성",
        mode: "resume",
      };
    case "fax_sending":
      return { label: "상태 확인", mode: "resume" };
    case "fax_failed":
    case "fax_sent":
      return { label: "재전송", mode: "resume" };
  }
}