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
jest.mock("expo-file-system", () => ({
  File: class { exists = true; delete() {} },
  Paths: { cache: "file:///cache" },
}));
jest.mock("expo-image-picker", () => ({}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("react-native-pdf", () => ({ __esModule: true, default: () => null }));
jest.mock("../ClaimSignaturePad", () => ({ ClaimSignaturePad: () => null }));
jest.mock("../../files/remoteFileSharing", () => ({ downloadRemoteFile: jest.fn(), shareRemoteFile: jest.fn() }));

const person = { name: "테스트 고객", ssn: "", phone: "" };
const baseRecord: ClaimCase = {
  id: 12,
  customerId: 34,
  attachments: [{ id: "a1", fileName: "기존첨부.pdf", contentType: "application/pdf", customerFileId: 50 }],
  requests: [],
  commonData: {
    insured: person, contractor: person, beneficiary: person,
    contractorMode: "same", beneficiaryMode: "insured", claimData: {}, paymentData: {},
  },
};

function renderEditor(record: ClaimCase = baseRecord) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  const ui = render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 360, height: 800 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>
        <QueryClientProvider client={queryClient}>
          <ClaimCaseEditor record={record} token="token" onClose={jest.fn()} />
        </QueryClientProvider>
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );
  return { ui, queryClient };
}

beforeEach(() => {
  jest.mocked(apiRequest).mockImplementation(async (path) => {
    if (path.endsWith("/availability")) return { companies: [] } as never;
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    if (path === "/api/insurance-claim/customers/34/app-requests") {
      return {
        requests: [{
          id: 9,
          title: null,
          submittedAt: "2026-12-01T00:00:00.000Z",
          files: [
            { id: 41, fileName: "고객A.pdf", contentType: "application/pdf" },
            { id: 42, fileName: "고객사진.png", contentType: "image/png" },
            { id: 50, fileName: "기존첨부.pdf", contentType: "application/pdf" },
          ],
        }],
      } as never;
    }
    if (path === "/api/insurance-claim/cases/12/attachments/import-app") {
      return {
        case: baseRecord,
        added: 1,
        skipped: [],
      } as never;
    }
  });
  jest.mocked(downloadRemoteFile).mockResolvedValue({ uri: "file:///cache/preview", savedToUserAccessibleLocation: false });
});

test("customer app attachment picker import and previews", async () => {
  const { ui, queryClient } = renderEditor();
  fireEvent.press(ui.getByRole("button", { name: "고객앱 청구 첨부파일 가져오기" }));
  expect(await ui.findByText("고객앱 청구 · 2026-12-01")).toBeTruthy();
  expect(ui.queryByText(/application\/pdf/)).toBeNull();
  expect(ui.queryByText(/image\/png/)).toBeNull();
  fireEvent.press(ui.getByRole("button", { name: "고객A.pdf 미리보기" }));
  await waitFor(() => expect(downloadRemoteFile).toHaveBeenCalledWith(expect.objectContaining({
    url: "https://example.test/api/insurance-claim/customers/34/app-files/41",
    mimeType: "application/pdf",
  })));
  fireEvent.press(ui.getByRole("button", { name: "고객사진.png 미리보기" }));
  await waitFor(() => expect(downloadRemoteFile).toHaveBeenCalledWith(expect.objectContaining({
    url: "https://example.test/api/insurance-claim/customers/34/app-files/42",
    mimeType: "image/png",
  })));
  const attached = ui.getByRole("checkbox", { name: "기존첨부.pdf, 추가됨" });
  expect(attached).toBeDisabled();
  const row = ui.getByRole("checkbox", { name: "고객A.pdf" });
  fireEvent.press(row);
  expect(row).toBeChecked();
  fireEvent.press(row);
  expect(row).not.toBeChecked();
  fireEvent.press(row);
  fireEvent.press(ui.getByRole("button", { name: "선택 파일 1개 추가" }));
  expect(await ui.findByText("고객앱 파일 1개 추가")).toBeTruthy();
  expect(apiRequest).toHaveBeenCalledWith("/api/insurance-claim/cases/12/attachments/import-app",
    expect.objectContaining({ method: "POST", body: JSON.stringify({ fileIds: [41] }) }));
  ui.unmount();
  queryClient.clear();
});