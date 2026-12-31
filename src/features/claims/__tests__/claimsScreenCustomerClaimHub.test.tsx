import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Text } from "react-native";
import { apiRequest } from "../../../api/client";
import { DesignSystemProvider } from "../../../design-system";
import { ClaimsScreen } from "../ClaimsScreen";
import { openClaimEntry } from "../claimCaseApi";

jest.mock("../../../api/client", () => ({
  apiRequest: jest.fn(),
  resolveApiUrl: (path: string) => `https://example.test${path}`,
}));

jest.mock("../../../auth/AuthProvider", () => ({
  useAuth: () => ({ token: "fixture-token", user: { id: 1, gaId: "ga-test" } }),
}));

jest.mock("../claimCaseApi", () => {
  const actual = jest.requireActual("../claimCaseApi");
  return { ...actual, openClaimEntry: jest.fn(actual.openClaimEntry) };
});

function MockCustomerClaimCaseHistory(props: {
  customerId: number;
  onNewClaim: () => void;
  onOpen: (entry: unknown) => void;
}) {
  return (
    <>
      <Text testID="customer-history-stub">{props.customerId}</Text>
      <Text onPress={props.onNewClaim}>신규 청구</Text>
    </>
  );
}

const mockCustomerHistory = jest.fn(MockCustomerClaimCaseHistory);

jest.mock("../CustomerClaimCaseHistory", () => ({
  CustomerClaimCaseHistory: (props: {
    customerId: number;
    onNewClaim: () => void;
    onOpen: (entry: unknown) => void;
  }) => mockCustomerHistory(props),
}));

function mockClaimCaseEditor(props: { onClose?: () => void }) {
  return (
    <>
      <Text testID="claim-editor">editor</Text>
      <Text testID="editor-close" onPress={props.onClose}>
        닫기
      </Text>
    </>
  );
}

jest.mock("../ClaimCaseEditor", () => ({
  ClaimCaseEditor: (props: { onClose?: () => void }) => mockClaimCaseEditor(props),
}));

function mockAppHeader({ title }: { title: string }) {
  return <Text>{title}</Text>;
}

jest.mock("../../../components/AppHeader", () => ({
  AppHeader: (props: { title: string }) => mockAppHeader(props),
}));

jest.mock("../../customers/customerWorkspaceNavigation", () => ({
  useCustomerDetailBack: () => jest.fn(),
}));

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: () => {},
}));

const request = jest.mocked(apiRequest);
const openEntry = jest.mocked(openClaimEntry);

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

type RenderResult = ReturnType<typeof render> & { client: QueryClient };

function renderScreen(ui: ReactElement): RenderResult {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={safeAreaMetrics}>
        <DesignSystemProvider>{ui}</DesignSystemProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
  return { ...view, client };
}

let activeScreen: RenderResult | null = null;

beforeEach(() => {
  request.mockReset();
  openEntry.mockReset();
  mockCustomerHistory.mockClear();
  request.mockImplementation(async (path) => {
    if (path === "/api/customers/42") {
      return { id: 42, name: "홍길동", phone: "01012345678" };
    }
    throw new Error(`unexpected path ${path}`);
  });
  openEntry.mockResolvedValue({
    case: {
      id: 0,
      customerId: 42,
      commonData: {
        insured: { name: "", ssn: "", phone: "" },
        contractor: { name: "", ssn: "", phone: "" },
        beneficiary: { name: "", ssn: "", phone: "" },
        contractorMode: "same",
        beneficiaryMode: "insured",
        claimData: {},
        paymentData: {},
      },
      attachments: [],
      requests: [],
    },
  });
});

afterEach(async () => {
  if (!activeScreen) return;
  const { client, unmount } = activeScreen;
  await act(async () => {
    await client.cancelQueries();
    unmount();
    client.clear();
  });
  activeScreen = null;
});

describe("ClaimsScreen 고객 청구하기", () => {
  it("고객 컨텍스트 history 모드에서 헤더를 청구하기로 표시한다", async () => {
    activeScreen = renderScreen(
      <ClaimsScreen mode="history" initialCustomerId={42} />,
    );
    await waitFor(() => expect(activeScreen!.getByText("청구하기")).toBeTruthy());
    await waitFor(() =>
      expect(activeScreen!.client.getQueryState(["claim-selected-customer", 42])?.status).toBe(
        "success",
      ),
    );
    expect(mockCustomerHistory).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: 42 }),
    );
  });

  it("신규 청구는 선택 고객으로 드래프트만 연다", async () => {
    activeScreen = renderScreen(
      <ClaimsScreen mode="history" initialCustomerId={42} />,
    );
    await waitFor(() => expect(activeScreen!.getByText("신규 청구")).toBeTruthy());
    await act(async () => {
      fireEvent.press(activeScreen!.getByText("신규 청구"));
    });
    await waitFor(() =>
      expect(openEntry).toHaveBeenCalledWith("fixture-token", {
        kind: "new",
        customerId: 42,
      }),
    );
    await waitFor(() => expect(activeScreen!.getByTestId("claim-editor")).toBeTruthy());
  });

  it("에디터를 닫으면 청구내역 쿼리를 무효화한다", async () => {
    activeScreen = renderScreen(
      <ClaimsScreen mode="history" initialCustomerId={42} />,
    );
    const invalidateSpy = jest.spyOn(activeScreen.client, "invalidateQueries");
    await waitFor(() => expect(activeScreen!.getByText("신규 청구")).toBeTruthy());
    await act(async () => {
      fireEvent.press(activeScreen!.getByText("신규 청구"));
    });
    await waitFor(() => expect(activeScreen!.getByTestId("claim-editor")).toBeTruthy());
    invalidateSpy.mockClear();
    await act(async () => {
      fireEvent.press(activeScreen!.getByTestId("editor-close"));
    });
    await waitFor(() =>
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ["insurance-claim-cases"] }),
      ),
    );
    invalidateSpy.mockRestore();
  });
});