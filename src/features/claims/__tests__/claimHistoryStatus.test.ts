import {
  CLAIM_HISTORY_STATE_BADGE_TONES,
  CLAIM_HISTORY_STATE_LABELS,
  claimHistoryAction,
  claimHistoryHasFinalPdf,
  deriveClaimHistoryState,
} from "../claimHistoryStatus";

describe("deriveClaimHistoryState", () => {
  test("보험사 미선택 초안은 case status 로 판단한다", () => {
    expect(
      deriveClaimHistoryState({ statuses: [], faxStatuses: [], caseStatus: "draft" }),
    ).toBe("writing");
    expect(
      deriveClaimHistoryState({ statuses: [], faxStatuses: [], caseStatus: "ready" }),
    ).toBe("written");
  });

  test("모든 요청이 팩스 전송 완료면 fax_sent", () => {
    expect(
      deriveClaimHistoryState({
        statuses: ["fax_sent", "fax_sent"],
        faxStatuses: ["sent", "sent"],
      }),
    ).toBe("fax_sent");
    expect(
      deriveClaimHistoryState({
        statuses: ["fax_sent", "generated"],
        faxStatuses: ["not_ready", "sent"],
      }),
    ).toBe("fax_sent");
  });

  test("전송 중·실패 상태를 구분한다", () => {
    expect(
      deriveClaimHistoryState({
        statuses: ["fax_ready", "generated"],
        faxStatuses: ["sending", "not_ready"],
      }),
    ).toBe("fax_sending");
    expect(
      deriveClaimHistoryState({
        statuses: ["fax_ready", "generated"],
        faxStatuses: ["failed", "not_ready"],
      }),
    ).toBe("fax_failed");
  });

  test("PDF 생성 계열은 작성완료", () => {
    expect(
      deriveClaimHistoryState({
        statuses: ["generated", "draft"],
        faxStatuses: ["not_ready", "pending"],
      }),
    ).toBe("written");
    expect(
      deriveClaimHistoryState({
        statuses: ["downloaded", "fax_ready"],
        faxStatuses: ["pending", "pending"],
      }),
    ).toBe("written");
  });

  test("진행 중 작성은 writing", () => {
    expect(
      deriveClaimHistoryState({
        statuses: ["draft", "signature_pending"],
        faxStatuses: ["not_ready", "not_ready"],
      }),
    ).toBe("writing");
  });

  test("팩스 흔적 없이 잠긴 케이스는 보수적으로 written", () => {
    expect(
      deriveClaimHistoryState({
        statuses: ["ready", "signature_pending"],
        faxStatuses: ["not_ready", "pending"],
        caseEditable: false,
      }),
    ).toBe("written");
  });
});

describe("claimHistoryHasFinalPdf", () => {
  test("generated 계열 status 면 true", () => {
    expect(claimHistoryHasFinalPdf(["draft", "generated"])).toBe(true);
    expect(claimHistoryHasFinalPdf(["draft", "ready"])).toBe(false);
  });
});

describe("claimHistoryAction", () => {
  test.each([
    ["writing", false, "이어서 작성"],
    ["written", false, "이어서 작성"],
    ["written", true, "팩스 전송"],
    ["fax_sending", true, "상태 확인"],
    ["fax_failed", true, "재전송"],
    ["fax_sent", true, "재전송"],
  ] as const)("state %s hasFinalPdf %s → %s", (state, hasFinalPdf, label) => {
    expect(claimHistoryAction(state, { hasFinalPdf }).label).toBe(label);
    expect(claimHistoryAction(state, { hasFinalPdf }).mode).toBe("resume");
  });
});

describe("labels and badge tones", () => {
  test("상태 라벨과 배지 tone 이 정의되어 있다", () => {
    expect(CLAIM_HISTORY_STATE_LABELS.writing).toBe("작성중");
    expect(CLAIM_HISTORY_STATE_LABELS.fax_sent).toBe("팩스 전송완료");
    expect(CLAIM_HISTORY_STATE_BADGE_TONES.fax_failed).toBe("danger");
    expect(CLAIM_HISTORY_STATE_BADGE_TONES.written).toBe("info");
  });
});