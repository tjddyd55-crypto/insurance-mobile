import type { ReactElement } from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { apiRequest } from "../../../api/client";
import { DesignSystemProvider } from "../../../design-system";
import { FaxPanel } from "../FaxPanel";
import { SEND_BLOCKED_NOTICE } from "../useFax";

jest.mock("../../../api/client", () => ({
  apiRequest: jest.fn(),
  resolveApiUrl: (path: string) => `https://example.test${path}`,
}));

const request = jest.mocked(apiRequest);

const CASE_ID = 42;
const FAX_PATH = `/api/insurance-claim/cases/${CASE_ID}/faxes`;

const baseDoc = {
  company: "KB손보",
  request: 1,
  pages: 2,
  revision: "r1",
  recipient: "0212345678",
};

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function renderPanel(ui: ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={safeAreaMetrics}>
      <DesignSystemProvider>{ui}</DesignSystemProvider>
    </SafeAreaProvider>,
  );
}

function mockFaxResponse(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    enabled: true,
    realSend: false,
    mockMode: false,
    docs: [baseDoc],
    history: [],
    ...overrides,
  };
}

beforeEach(() => {
  request.mockReset();
});

describe("FaxPanel", () => {
  test("realSend 활성 시 모의 문구 없이 모달·발송 확인 가능", async () => {
    request.mockResolvedValue(
      mockFaxResponse({ realSend: true, mockMode: false }),
    );

    const screen = renderPanel(
      <FaxPanel token="t" id={CASE_ID} />,
    );

    await waitFor(() => expect(screen.getByText("KB손보 · 미발송")).toBeTruthy());
    expect(screen.queryByText(/모의/)).toBeNull();

    fireEvent.press(screen.getByRole("button", { name: "팩스 발송" }));
    await waitFor(() =>
      expect(screen.getByText("KB손보 · 2페이지 · 미발송")).toBeTruthy(),
    );

    const confirm = screen.getByRole("button", { name: "발송 확인" });
    expect(confirm.props.accessibilityState.disabled).toBe(false);
  });

  test("realSend 비활성·mockMode 아님: 준비중 안내, 발송 확인 비활성·POST 없음", async () => {
    request.mockResolvedValue(
      mockFaxResponse({ realSend: false, mockMode: false, enabled: true }),
    );

    const screen = renderPanel(
      <FaxPanel token="t" id={CASE_ID} />,
    );

    await waitFor(() =>
      expect(screen.getByText(SEND_BLOCKED_NOTICE)).toBeTruthy(),
    );

    fireEvent.press(screen.getByRole("button", { name: "팩스 발송" }));
    await waitFor(() =>
      expect(screen.getAllByText(SEND_BLOCKED_NOTICE).length).toBeGreaterThan(
        1,
      ),
    );

    const confirm = screen.getByRole("button", { name: "발송 확인" });
    expect(confirm.props.accessibilityState.disabled).toBe(true);

    const postCallsBefore = request.mock.calls.filter(
      ([path, init]) =>
        path === FAX_PATH && (init as { method?: string } | undefined)?.method === "POST",
    ).length;

    fireEvent.press(confirm);

    const postCallsAfter = request.mock.calls.filter(
      ([path, init]) =>
        path === FAX_PATH && (init as { method?: string } | undefined)?.method === "POST",
    ).length;

    expect(postCallsAfter).toBe(postCallsBefore);
  });

  test("mockMode일 때 모의 문구 유지", async () => {
    request.mockResolvedValue(
      mockFaxResponse({ mockMode: true, realSend: false }),
    );

    const screen = renderPanel(
      <FaxPanel token="t" id={CASE_ID} />,
    );

    await waitFor(() =>
      expect(screen.getByText("KB손보 · 모의 미발송")).toBeTruthy(),
    );

    fireEvent.press(screen.getByRole("button", { name: "팩스 발송" }));
    await waitFor(() =>
      expect(screen.getByText("팩스 발송 · 모의 테스트")).toBeTruthy(),
    );
  });

  test("openFlowNonce는 메타 조회 후 발송 완료 건도 재발송 선택으로 모달을 연다", async () => {
    request.mockResolvedValue(mockFaxResponse({
      mockMode: true,
      docs: [{
        ...baseDoc,
        last: {
          id: "j1",
          company: "KB손보",
          request_id: 1,
          status: "SUCCESS",
          sent: 2,
          pages: 2,
          reason: null,
          recipient: "0212345678",
          revision: "r1",
          created_at: "2026-01-01T00:00:00Z",
          completed_at: "2026-01-01T00:01:00Z",
        },
      }],
    }));

    const onFlowBlocked = jest.fn();
    const screen = renderPanel(
      <FaxPanel token="t" id={CASE_ID} summary openFlowNonce={1} onFlowBlocked={onFlowBlocked} />,
    );

    await waitFor(() =>
      expect(screen.getByText("팩스 발송 · 모의 테스트")).toBeTruthy(),
    );
    expect(onFlowBlocked).not.toHaveBeenCalled();
    expect(screen.getByLabelText("KB손보 선택").props.value).toBe(true);
  });

  test("summary 모드에서 docs가 없으면 비활성 안내를 노출하지 않는다", async () => {
    request.mockResolvedValue(mockFaxResponse({ enabled: false, docs: [] }));

    const screen = renderPanel(
      <FaxPanel token="t" id={CASE_ID} summary />,
    );

    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(screen.queryByText("팩스 발송 기능이 현재 비활성화되어 있습니다.")).toBeNull();
  });

  test("이미 소비된 openFlowNonce로 리마운트해도 모달을 다시 열지 않는다", async () => {
    request.mockResolvedValue(mockFaxResponse({ mockMode: true }));

    const onOpenFlowConsumed = jest.fn();
    const first = renderPanel(
      <FaxPanel
        token="t"
        id={CASE_ID}
        summary
        openFlowNonce={3}
        onOpenFlowConsumed={onOpenFlowConsumed}
      />,
    );

    await waitFor(() =>
      expect(first.getByText("팩스 발송 · 모의 테스트")).toBeTruthy(),
    );
    expect(onOpenFlowConsumed).toHaveBeenCalledWith(3);
    first.unmount();

    const second = renderPanel(
      <FaxPanel
        token="t"
        id={CASE_ID}
        summary
        openFlowNonce={3}
        consumedOpenFlowNonce={3}
      />,
    );

    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(second.queryByText("팩스 발송 · 모의 테스트")).toBeNull();
  });

  test("모든 보험사가 발송 완료면 일괄 플로우는 미선택 상태로 모달을 연다", async () => {
    const completed = {
      id: "j1",
      company: "KB손보",
      request_id: 1,
      status: "SUCCESS",
      sent: 2,
      pages: 2,
      reason: null,
      recipient: "0212345678",
      revision: "r1",
      created_at: "2026-01-01T00:00:00Z",
      completed_at: "2026-01-01T00:01:00Z",
    };
    request.mockResolvedValue(mockFaxResponse({
      mockMode: true,
      docs: [
        { ...baseDoc, request: 1, company: "KB손보", last: completed },
        {
          ...baseDoc,
          request: 2,
          company: "삼성화재",
          recipient: "0223456789",
          last: { ...completed, id: "j2", company: "삼성화재", request_id: 2 },
        },
      ],
    }));

    const onFlowBlocked = jest.fn();
    const screen = renderPanel(
      <FaxPanel token="t" id={CASE_ID} summary openFlowNonce={1} onFlowBlocked={onFlowBlocked} />,
    );

    await waitFor(() =>
      expect(screen.getByText("팩스 발송 · 모의 테스트")).toBeTruthy(),
    );
    expect(onFlowBlocked).not.toHaveBeenCalled();
    expect(screen.getByLabelText("KB손보 선택").props.value).toBe(false);
    expect(screen.getByLabelText("삼성화재 선택").props.value).toBe(false);
  });

  test("조회 실패 시 enabled가 없어도 안내하고 nonce를 소비한다", async () => {
    request.mockRejectedValue(new Error("network"));

    const onFlowBlocked = jest.fn();
    const onOpenFlowConsumed = jest.fn();
    renderPanel(
      <FaxPanel
        token="t"
        id={CASE_ID}
        summary
        openFlowNonce={2}
        onFlowBlocked={onFlowBlocked}
        onOpenFlowConsumed={onOpenFlowConsumed}
      />,
    );

    await waitFor(() =>
      expect(onFlowBlocked).toHaveBeenCalledWith("팩스 상태를 조회하지 못했습니다."),
    );
    expect(onOpenFlowConsumed).toHaveBeenCalledWith(2);
  });

  test("조회 실패 후 새 openFlowNonce면 재조회하고 성공 시 모달을 연다", async () => {
    request
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValue(mockFaxResponse({ mockMode: true }));

    const onFlowBlocked = jest.fn();
    const onOpenFlowConsumed = jest.fn();
    const first = renderPanel(
      <FaxPanel
        token="t"
        id={CASE_ID}
        summary
        openFlowNonce={1}
        onFlowBlocked={onFlowBlocked}
        onOpenFlowConsumed={onOpenFlowConsumed}
      />,
    );

    await waitFor(() =>
      expect(onFlowBlocked).toHaveBeenCalledWith("팩스 상태를 조회하지 못했습니다."),
    );
    expect(onOpenFlowConsumed).toHaveBeenCalledWith(1);
    expect(first.queryByText("팩스 발송 · 모의 테스트")).toBeNull();
    first.unmount();
    onFlowBlocked.mockClear();
    onOpenFlowConsumed.mockClear();

    const second = renderPanel(
      <FaxPanel
        token="t"
        id={CASE_ID}
        summary
        openFlowNonce={2}
        consumedOpenFlowNonce={1}
        onFlowBlocked={onFlowBlocked}
        onOpenFlowConsumed={onOpenFlowConsumed}
      />,
    );

    await waitFor(() =>
      expect(second.getByText("팩스 발송 · 모의 테스트")).toBeTruthy(),
    );
    expect(onFlowBlocked).not.toHaveBeenCalled();
    expect(onOpenFlowConsumed).toHaveBeenCalledWith(2);
    const getCalls = request.mock.calls.filter(([path]) => path === FAX_PATH).length;
    expect(getCalls).toBeGreaterThanOrEqual(2);
  });

  test("enabled false일 때 비활성 안내", async () => {
    request.mockResolvedValue(mockFaxResponse({ enabled: false, docs: [] }));

    const screen = renderPanel(
      <FaxPanel token="t" id={CASE_ID} />,
    );

    await waitFor(() =>
      expect(
        screen.getByText("팩스 발송 기능이 현재 비활성화되어 있습니다."),
      ).toBeTruthy(),
    );
  });
});