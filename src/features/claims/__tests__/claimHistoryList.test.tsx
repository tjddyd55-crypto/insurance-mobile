import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { apiRequest } from "../../../api/client";
import { DesignSystemProvider } from "../../../design-system";
import { AgentClaimHistory } from "../AgentClaimHistory";
import { CustomerClaimCaseHistory } from "../CustomerClaimCaseHistory";
import type { ClaimEntry } from "../claimCaseApi";

jest.mock("../../../api/client", () => ({
  apiRequest: jest.fn(),
  resolveApiUrl: (path: string) => `https://example.test${path}`,
}));

jest.mock("../../../auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: 1, gaId: "ga-test" } }),
}));

jest.mock("../FaxPanel", () => ({
  FaxPanel: () => null,
}));

jest.mock("expo-symbols", () => ({
  SymbolView: () => null,
}));

jest.mock("expo-router", () => ({
  useFocusEffect: () => {},
}));

const request = jest.mocked(apiRequest);

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function renderHistory(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={safeAreaMetrics}>
        <DesignSystemProvider>{ui}</DesignSystemProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  request.mockReset();
  request.mockImplementation(async (path) => {
    if (path === "/api/customers/device-contact-index") {
      return { customers: [] };
    }
    throw new Error(`unexpected path ${path}`);
  });
});

describe("AgentClaimHistory", () => {
  test("작성중·작성완료·팩스 상태별 배지와 버튼 라벨", async () => {
    request.mockImplementation(async (path) => {
      if (path === "/api/insurance-claim/requests") {
        return {
          requests: [
            {
              id: 1,
              caseId: 10,
              customerName: "김고객",
              insuranceCompanyName: "KB손보",
              status: "draft",
              faxStatus: "not_ready",
              canDelete: true,
              updatedAt: "2026-01-01T00:00:00Z",
            },
            {
              id: 2,
              caseId: 20,
              customerName: "이고객",
              insuranceCompanyName: "삼성화재",
              status: "generated",
              faxStatus: "not_ready",
              canDelete: true,
              updatedAt: "2026-01-02T00:00:00Z",
            },
            {
              id: 3,
              caseId: 30,
              customerName: "박고객",
              insuranceCompanyName: "현대해상",
              status: "fax_ready",
              faxStatus: "sending",
              canDelete: false,
              updatedAt: "2026-01-03T00:00:00Z",
            },
            {
              id: 4,
              caseId: 40,
              customerName: "최고객",
              insuranceCompanyName: "메리츠",
              status: "fax_ready",
              faxStatus: "failed",
              canDelete: true,
              updatedAt: "2026-01-04T00:00:00Z",
            },
            {
              id: 5,
              caseId: 50,
              customerName: "정고객",
              insuranceCompanyName: "DB손보",
              status: "fax_sent",
              faxStatus: "sent",
              canDelete: false,
              updatedAt: "2026-01-05T00:00:00Z",
            },
          ],
        };
      }
      if (path === "/api/insurance-claim/drafts-without-companies") return { drafts: [] };
      if (path === "/api/customers/device-contact-index") return { customers: [] };
      throw new Error(path);
    });

    const screen = renderHistory(
      <AgentClaimHistory token="t" busy={false} onOpen={() => {}} />,
    );

    await waitFor(() => expect(screen.getByText("작성중")).toBeTruthy());
    expect(screen.getByText("이어서 작성")).toBeTruthy();
    expect(screen.getByText("작성완료")).toBeTruthy();
    expect(screen.getByText("팩스 전송")).toBeTruthy();
    expect(screen.getByText("팩스 전송중")).toBeTruthy();
    expect(screen.getByText("상태 확인")).toBeTruthy();
    expect(screen.getByText("팩스 전송실패")).toBeTruthy();
    expect(screen.getAllByText("재전송")).toHaveLength(2);
    expect(screen.getByText("팩스 전송완료")).toBeTruthy();
  });

  test("버튼 클릭 시 resume 로 열고 reclaim 이 아니다", async () => {
    request.mockImplementation(async (path) => {
      if (path === "/api/insurance-claim/requests") {
        return {
          requests: [
            {
              id: 5,
              caseId: 50,
              customerName: "정고객",
              insuranceCompanyName: "DB손보",
              status: "fax_sent",
              faxStatus: "sent",
              canDelete: false,
              updatedAt: "2026-01-05T00:00:00Z",
            },
          ],
        };
      }
      if (path === "/api/insurance-claim/drafts-without-companies") return { drafts: [] };
      if (path === "/api/customers/device-contact-index") return { customers: [] };
      throw new Error(path);
    });

    const onOpen = jest.fn();
    const screen = renderHistory(
      <AgentClaimHistory token="t" busy={false} onOpen={onOpen} />,
    );

    await waitFor(() => expect(screen.getByText("재전송")).toBeTruthy());
    fireEvent.press(screen.getByText("재전송"));
    expect(onOpen).toHaveBeenCalledWith({ kind: "resume", caseId: 50 } satisfies ClaimEntry);
    expect(onOpen).not.toHaveBeenCalledWith(expect.objectContaining({ kind: "reclaim" }));
  });

  test("caseId 없는 레거시 요청은 caseEditable=false 여도 작성중으로 표시한다", async () => {
    request.mockImplementation(async (path) => {
      if (path === "/api/insurance-claim/requests") {
        return {
          requests: [
            {
              id: 100,
              customerName: "레거시작성",
              insuranceCompanyName: "KB손보",
              status: "draft",
              faxStatus: "not_ready",
              caseEditable: false,
              canDelete: true,
              updatedAt: "2026-01-07T00:00:00Z",
            },
            {
              id: 101,
              customerName: "레거시서명",
              insuranceCompanyName: "삼성화재",
              status: "signature_pending",
              faxStatus: "pending",
              caseEditable: false,
              canDelete: true,
              updatedAt: "2026-01-08T00:00:00Z",
            },
            {
              id: 102,
              customerName: "레거시준비",
              insuranceCompanyName: "현대해상",
              status: "ready",
              faxStatus: "not_ready",
              caseEditable: false,
              canDelete: true,
              updatedAt: "2026-01-09T00:00:00Z",
            },
          ],
        };
      }
      if (path === "/api/insurance-claim/drafts-without-companies") return { drafts: [] };
      if (path === "/api/customers/device-contact-index") return { customers: [] };
      throw new Error(path);
    });

    const screen = renderHistory(
      <AgentClaimHistory token="t" busy={false} onOpen={() => {}} />,
    );

    await waitFor(() => expect(screen.getAllByText("작성중")).toHaveLength(3));
    expect(screen.queryByText("작성완료")).toBeNull();
  });

  test("여러 보험사 요청을 한 케이스로 집계한다", async () => {
    request.mockImplementation(async (path) => {
      if (path === "/api/insurance-claim/requests") {
        return {
          requests: [
            {
              id: 6,
              caseId: 60,
              customerName: "다보험",
              insuranceCompanyName: "KB손보",
              status: "fax_sent",
              faxStatus: "sent",
              updatedAt: "2026-01-06T00:00:00Z",
            },
            {
              id: 7,
              caseId: 60,
              customerName: "다보험",
              insuranceCompanyName: "삼성화재",
              status: "fax_sent",
              faxStatus: "sent",
              updatedAt: "2026-01-06T00:00:00Z",
            },
          ],
        };
      }
      if (path === "/api/insurance-claim/drafts-without-companies") return { drafts: [] };
      if (path === "/api/customers/device-contact-index") return { customers: [] };
      throw new Error(path);
    });

    const screen = renderHistory(
      <AgentClaimHistory token="t" busy={false} onOpen={() => {}} />,
    );

    await waitFor(() => expect(screen.getByText("팩스 전송완료")).toBeTruthy());
    expect(screen.getByText(/KB손보 · 삼성화재|삼성화재 · KB손보/)).toBeTruthy();
    expect(screen.getAllByText("다보험")).toHaveLength(1);
  });
});

describe("CustomerClaimCaseHistory", () => {
  test("작성중과 팩스 전송완료 케이스", async () => {
    request.mockImplementation(async (path) => {
      if (path === "/api/customers/9/insurance-claim/cases") {
        return {
          cases: [
            {
              id: 101,
              createdAt: "2026-01-01T00:00:00Z",
              status: "draft",
              editable: true,
              attachmentsCount: 0,
              requestSummaries: [
                { companyName: "KB손보", status: "draft", faxStatus: "not_ready" },
              ],
            },
            {
              id: 102,
              createdAt: "2026-01-02T00:00:00Z",
              status: "generated",
              editable: false,
              attachmentsCount: 2,
              requestSummaries: [
                { companyName: "삼성화재", status: "fax_sent", faxStatus: "sent" },
              ],
            },
          ],
        };
      }
      throw new Error(path);
    });

    const onOpen = jest.fn();
    const onNewClaim = jest.fn();
    const screen = renderHistory(
      <CustomerClaimCaseHistory
        customerId={9}
        token="t"
        busy={false}
        onOpen={onOpen}
        onNewClaim={onNewClaim}
      />,
    );

    await waitFor(() => expect(screen.getByText("작성중")).toBeTruthy());
    expect(screen.getByText("팩스 전송완료")).toBeTruthy();
    expect(screen.getByText("신규 청구")).toBeTruthy();

    fireEvent.press(screen.getByText("신규 청구"));
    expect(onNewClaim).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getAllByText("재전송")[0]);
    expect(onOpen).toHaveBeenCalledWith({ kind: "resume", caseId: 102 });
  });

  test("고객 앱 청구 불러오기 버튼은 노출하지 않는다", async () => {
    let casesCalls = 0;
    request.mockImplementation(async (path) => {
      if (path === "/api/customers/9/insurance-claim/cases") {
        casesCalls += 1;
        return { cases: [] };
      }
      if (path === "/api/insurance-claim/customers/9/app-requests") {
        throw new Error("app-requests should not be requested");
      }
      throw new Error(path);
    });

    const screen = renderHistory(
      <CustomerClaimCaseHistory
        customerId={9}
        token="t"
        busy={false}
        onOpen={() => {}}
        onNewClaim={() => {}}
      />,
    );

    await waitFor(() => expect(screen.getByText("등록된 청구 건이 없습니다.")).toBeTruthy());
    expect(screen.queryByText(/고객 앱 청구 불러오기/)).toBeNull();
    expect(casesCalls).toBe(1);
    expect(request).not.toHaveBeenCalledWith(
      "/api/insurance-claim/customers/9/app-requests",
      expect.anything(),
    );
  });
});