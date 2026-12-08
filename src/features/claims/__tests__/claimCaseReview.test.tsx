import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { apiRequest } from "../../../api/client";
import { DesignSystemProvider } from "../../../design-system";
import { downloadRemoteFile } from "../../files/remoteFileSharing";
import { ClaimCaseEditor } from "../ClaimCaseEditor";
import type { ClaimCase } from "../claimCaseApi";

jest.mock("../../../api/client", () => ({
  apiRequest: jest.fn(),
  resolveApiUrl: (path: string) => `https://example.test${path}`,
}));
jest.mock("../../../components/NewsDetailImageViewerModal", () => ({ NewsDetailImageViewerModal: () => null }));
jest.mock("expo-file-system", () => ({ File: class { exists = false; }, Paths: { cache: "file:///cache" } }));
jest.mock("expo-image-picker", () => ({}));
jest.mock("react-native-pdf", () => ({
  __esModule: true,
  default: ({ onLoadComplete }: { onLoadComplete: () => void }) => {
    const { Pressable, Text } = jest.requireActual("react-native");
    return <Pressable onPress={onLoadComplete}><Text>PDF 렌더 완료</Text></Pressable>;
  },
}));
jest.mock("../ClaimSignaturePad", () => ({
  ClaimSignaturePad: () => {
    const { Text } = jest.requireActual("react-native");
    return <Text>대면 서명 입력 영역</Text>;
  },
}));
jest.mock("../../files/remoteFileSharing", () => ({ downloadRemoteFile: jest.fn() }));

test("requires both insurer documents to render before opening the in-person signature pad", async () => {
  const person = { name: "가상 고객", ssn: "", phone: "" };
  const record: ClaimCase = {
    id: 12, customerId: 34, attachments: [],
    commonData: {
      insured: person, contractor: person, beneficiary: person,
      contractorMode: "same", beneficiaryMode: "insured", claimData: {}, paymentData: {},
    },
    requests: [{ id: 56, companyName: "테스트 보험사", generated: false, insuranceCompanyId: 78 }],
  };
  jest.mocked(apiRequest).mockImplementation(async (path) => {
    if (path.endsWith("/signature-status")) return { requests: [{
      requestId: 56,
      requiredSigners: [{ role: "insured", label: "피보험자", personName: person.name, state: "missing" }],
    }] } as never;
    if (path.endsWith("/availability")) return { companies: [] } as never;
    if (path.endsWith("/app-requests")) return { requests: [] } as never;
    return { case: record } as never;
  });
  jest.mocked(downloadRemoteFile)
    .mockResolvedValueOnce({ uri: "file:///cache/claim.pdf", savedToUserAccessibleLocation: false })
    .mockResolvedValueOnce({ uri: "file:///cache/consent.pdf", savedToUserAccessibleLocation: false });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  const ui = render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>
        <QueryClientProvider client={queryClient}>
          <ClaimCaseEditor record={record} token="synthetic-test-token" onClose={jest.fn()} />
        </QueryClientProvider>
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );
  fireEvent.press(await ui.findByText("임시 저장"));
  await ui.findByText("청구 정보를 저장했습니다.");
  fireEvent.press(ui.getByText("대면 서명"));
  await ui.findByText("청구서 확인");
  expect(ui.getByRole("button", { name: "청구서 확인 · 동의서 보기" })).toBeDisabled();
  fireEvent.press(ui.getByText("PDF 렌더 완료"));
  fireEvent.press(ui.getByText("청구서 확인 · 동의서 보기"));
  await ui.findByText("동의서 확인");
  expect(ui.getByRole("button", { name: "동의서 확인 · 서명하기" })).toBeDisabled();
  fireEvent.press(ui.getByText("PDF 렌더 완료"));
  fireEvent.press(ui.getByText("동의서 확인 · 서명하기"));
  expect(ui.getByText("대면 서명 입력 영역")).toBeTruthy();
  expect(downloadRemoteFile).toHaveBeenNthCalledWith(1, expect.objectContaining({
    url: "https://example.test/api/insurance-claim/cases/12/requests/56/preview/claim",
    headers: { Authorization: "Bearer synthetic-test-token" },
  }));
  expect(downloadRemoteFile).toHaveBeenNthCalledWith(2, expect.objectContaining({
    url: "https://example.test/api/insurance-claim/cases/12/requests/56/preview/consent",
  }));
  ui.unmount();
  queryClient.clear();
});
