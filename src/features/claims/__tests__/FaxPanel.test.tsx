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