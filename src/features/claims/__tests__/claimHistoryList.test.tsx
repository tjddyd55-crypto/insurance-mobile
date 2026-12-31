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

const request = jest.mocked(apiRequest);

function buildAppRequests(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: 500 + index,
    title: index === 0 ? "청구 요청" : `접수 ${index + 1}`,
    submittedAt: `2026-01-${String(index + 1).padStart(2, "0")}T09:00:00.000Z`,
    files: Array.from({ length: index + 1 }, (_, fileIndex) => ({ id: fileIndex + 1 })),
  }));
}

const emptyCases = [
  {
    id: 101,
    createdAt: "2026-01-01T00:00:00Z",
    status: "draft",
    editable: true,
    attachmentsCount: 0,
    requestSummaries: [{ companyName: "KB손보", status: "draft", faxStatus: "not_ready" }],
  },
];

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function renderHistory(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <DesignSystemProvider>{ui}</DesignSystemProvider>
        </SafeAreaProvider>
      </QueryClientProvider>,
    ),
  };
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
      if (path === "/api/insurance-claim/customers/9/app-requests") return { requests: [] };
      throw new Error(path);
    });

    const onOpen = jest.fn();
    const screen = renderHistory(
      <CustomerClaimCaseHistory customerId={9} token="t" busy={false} onOpen={onOpen} />,
    );

    await waitFor(() => expect(screen.getByText("작성중")).toBeTruthy());
    expect(screen.getByText("팩스 전송완료")).toBeTruthy();

    fireEvent.press(screen.getAllByText("재전송")[0]);
    expect(onOpen).toHaveBeenCalledWith({ kind: "resume", caseId: 102 });
  });

  test("고객앱 접수 0건이면 불러오기 버튼이 없다", async () => {
    request.mockImplementation(async (path) => {
      if (path === "/api/customers/9/insurance-claim/cases") return { cases: [] };
      if (path === "/api/insurance-claim/customers/9/app-requests") return { requests: [] };
      throw new Error(path);
    });

    const screen = renderHistory(
      <CustomerClaimCaseHistory customerId={9} token="t" busy={false} onOpen={() => {}} />,
    );

    await waitFor(() => expect(screen.getByText("등록된 청구 건이 없습니다.")).toBeTruthy());
    expect(screen.queryByText(/고객 앱 청구 불러오기/)).toBeNull();
  });

  test("고객앱 접수 1건이면 기존 라벨로 바로 연다", async () => {
    const onOpen = jest.fn();
    request.mockImplementation(async (path) => {
      if (path === "/api/customers/9/insurance-claim/cases") return { cases: [] };
      if (path === "/api/insurance-claim/customers/9/app-requests") {
        return { requests: [{ id: 88, title: "단건 접수", submittedAt: "2026-01-10T00:00:00Z", files: [{ id: 1 }] }] };
      }
      throw new Error(path);
    });

    const screen = renderHistory(
      <CustomerClaimCaseHistory customerId={9} token="t" busy={false} onOpen={onOpen} />,
    );

    await waitFor(() => expect(screen.getByText("고객 앱 청구 불러오기 · 단건 접수")).toBeTruthy());
    expect(screen.queryByText("고객 청구 불러오기")).toBeNull();
    fireEvent.press(screen.getByText("고객 앱 청구 불러오기 · 단건 접수"));
    expect(onOpen).toHaveBeenCalledWith({ kind: "customer_app", customerId: 9, requestId: 88 });
  });

  test("고객앱 접수 8건이면 불러오기 버튼은 1개만 보이고 선택 UI로 연다", async () => {
    const requests = buildAppRequests(8);
    const onOpen = jest.fn();
    request.mockImplementation(async (path) => {
      if (path === "/api/customers/9/insurance-claim/cases") return { cases: emptyCases };
      if (path === "/api/insurance-claim/customers/9/app-requests") return { requests };
      throw new Error(path);
    });

    const screen = renderHistory(
      <CustomerClaimCaseHistory customerId={9} token="t" busy={false} onOpen={onOpen} />,
    );

    await waitFor(() => expect(screen.getByText("고객 앱 청구 불러오기 (8건)")).toBeTruthy());
    expect(screen.getAllByText(/고객 앱 청구 불러오기/)).toHaveLength(1);

    fireEvent.press(screen.getByText("고객 앱 청구 불러오기 (8건)"));
    await waitFor(() => expect(screen.getByText("고객 청구 불러오기")).toBeTruthy());
    expect(screen.getByText("접수 8")).toBeTruthy();

    fireEvent.press(screen.getAllByLabelText("선택")[0]);
    expect(onOpen).toHaveBeenCalledWith({ kind: "customer_app", customerId: 9, requestId: requests[0].id });
    expect(screen.queryByText("고객 청구 불러오기")).toBeNull();

    fireEvent.press(screen.getByText("고객 앱 청구 불러오기 (8건)"));
    await waitFor(() => expect(screen.getByText("접수 8")).toBeTruthy());
    fireEvent.press(screen.getAllByLabelText("선택")[7]);
    expect(onOpen).toHaveBeenCalledWith({ kind: "customer_app", customerId: 9, requestId: requests[7].id });

    fireEvent.press(screen.getByText("고객 앱 청구 불러오기 (8건)"));
    await waitFor(() => expect(screen.getByText("접수 8")).toBeTruthy());
    fireEvent.press(screen.getByLabelText("닫기"));
    expect(screen.queryByText("고객 청구 불러오기")).toBeNull();
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  test("불러오기 버튼과 선택은 busy 일 때 비활성이다", async () => {
    const requests = buildAppRequests(2);
    const onOpen = jest.fn();
    request.mockImplementation(async (path) => {
      if (path === "/api/customers/9/insurance-claim/cases") return { cases: [] };
      if (path === "/api/insurance-claim/customers/9/app-requests") return { requests };
      throw new Error(path);
    });

    const rendered = renderHistory(
      <CustomerClaimCaseHistory customerId={9} token="t" busy={false} onOpen={onOpen} />,
    );
    const { client, ...screen } = rendered;

    await waitFor(() => expect(screen.getByText("고객 앱 청구 불러오기 (2건)")).toBeTruthy());
    fireEvent.press(screen.getByText("고객 앱 청구 불러오기 (2건)"));
    await waitFor(() => expect(screen.getByText("고객 청구 불러오기")).toBeTruthy());

    screen.rerender(
      <QueryClientProvider client={client}>
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <DesignSystemProvider>
            <CustomerClaimCaseHistory customerId={9} token="t" busy onOpen={onOpen} />
          </DesignSystemProvider>
        </SafeAreaProvider>
      </QueryClientProvider>,
    );

    for (const selectButton of screen.getAllByLabelText("선택")) {
      expect(selectButton.props.accessibilityState?.disabled).toBe(true);
    }
    fireEvent.press(screen.getAllByLabelText("선택")[0]);
    expect(onOpen).not.toHaveBeenCalled();
  });

  test("고객 전환 시 선택 UI가 닫히고 다른 고객 requestId 로 열리지 않는다", async () => {
    const onOpen = jest.fn();
    const customer9Requests = buildAppRequests(2);
    request.mockImplementation(async (path) => {
      if (path === "/api/customers/9/insurance-claim/cases") return { cases: [] };
      if (path === "/api/insurance-claim/customers/9/app-requests") return { requests: customer9Requests };
      if (path === "/api/customers/10/insurance-claim/cases") return { cases: [] };
      if (path === "/api/insurance-claim/customers/10/app-requests") {
        return { requests: [{ id: 900, title: "고객10 접수", submittedAt: "2026-02-01T00:00:00Z", files: [] }] };
      }
      throw new Error(path);
    });

    const rendered = renderHistory(
      <CustomerClaimCaseHistory customerId={9} token="t" busy={false} onOpen={onOpen} />,
    );
    const { client, ...screen } = rendered;

    await waitFor(() => expect(screen.getByText("고객 앱 청구 불러오기 (2건)")).toBeTruthy());
    fireEvent.press(screen.getByText("고객 앱 청구 불러오기 (2건)"));
    await waitFor(() => expect(screen.getByText("고객 청구 불러오기")).toBeTruthy());

    screen.rerender(
      <QueryClientProvider client={client}>
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <DesignSystemProvider>
            <CustomerClaimCaseHistory customerId={10} token="t" busy={false} onOpen={onOpen} />
          </DesignSystemProvider>
        </SafeAreaProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText("고객 앱 청구 불러오기 · 고객10 접수")).toBeTruthy());
    expect(screen.queryByText("고객 청구 불러오기")).toBeNull();
    expect(onOpen).not.toHaveBeenCalled();
  });
});