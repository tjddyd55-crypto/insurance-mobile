import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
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
  ClaimSignaturePad: ({ onChange }: { onChange: (png: string) => void }) => {
    const { Pressable, Text } = jest.requireActual("react-native");
    return <Pressable onPress={() => onChange("synthetic-png")}><Text>대면 서명 입력 영역</Text></Pressable>;
  },
}));
jest.mock("../../files/remoteFileSharing", () => ({ downloadRemoteFile: jest.fn() }));

test("renders one inline signature pad per person and opens the existing PDF viewer", async () => {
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
      requestId: 56, documentRevision: "v1", documentsReady: true,
      requiredSigners: [{ role: "insured", label: "피보험자", personName: person.name, personKey: "person1", state: "missing" }],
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
  await ui.findByText("청구 정보를 저장했습니다.");
  await waitFor(() => expect(ui.getByRole("button", { name: "비대면서명" })).toBeEnabled());
  fireEvent.press(await ui.findByText("대면 서명 입력 영역"));
  expect(ui.getAllByText("대면 서명 입력 영역")).toHaveLength(1);
  expect(await ui.findByText("테스트 보험사 동의서")).toBeTruthy();
  fireEvent.press(await ui.findByText("테스트 보험사 청구서"));
  expect(await ui.findByText("PDF 렌더 완료")).toBeTruthy();
  expect(downloadRemoteFile).toHaveBeenCalledWith(expect.objectContaining({
    url: "https://example.test/api/insurance-claim/cases/12/requests/56/preview/claim",
  }));
  ui.unmount();
  queryClient.clear();
});
