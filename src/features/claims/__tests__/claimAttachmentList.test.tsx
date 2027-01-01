import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { apiRequest } from "../../../api/client";
import { DesignSystemProvider } from "../../../design-system";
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
jest.mock("../ClaimAttachmentViewerModal", () => ({
  ClaimAttachmentViewerModal: ({
    visible,
    onClose,
    file,
    actions,
  }: {
    visible: boolean;
    onClose: () => void;
    file: { fileName: string; rotation?: number };
    actions: { onRotate: () => void; onMoveUp: () => void; canMoveUp: boolean };
  }) => {
    const { Pressable, Text } = jest.requireActual("react-native");
    return visible ? (
      <>
        <Text>뷰어:{file.fileName}:{file.rotation ?? 0}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="첨부 회전" onPress={actions.onRotate} />
        {actions.canMoveUp ? (
          <Pressable accessibilityRole="button" accessibilityLabel="첨부 위로" onPress={actions.onMoveUp} />
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="첨부 뷰어 닫기" onPress={onClose} />
      </>
    ) : null;
  },
}));
jest.mock("../../files/remoteFileSharing", () => ({ downloadRemoteFile: jest.fn(), shareRemoteFile: jest.fn() }));

const person = { name: "고객", ssn: "", phone: "" };
const record: ClaimCase = {
  id: 12,
  customerId: 34,
  attachments: [
    { id: "a1", fileName: "건강검진.pdf", contentType: "application/pdf" },
    { id: "a2", fileName: "진단서.jpg", contentType: "image/jpeg" },
  ],
  requests: [],
  commonData: {
    insured: person, contractor: person, beneficiary: person,
    contractorMode: "same", beneficiaryMode: "insured", claimData: {}, paymentData: {},
  },
};

beforeEach(() => {
  jest.mocked(apiRequest).mockImplementation(async (path) => {
    if (path.endsWith("/availability")) return { companies: [] } as never;
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    return { case: record } as never;
  });
});

test("첨부 행 탭은 뷰어를 열고 제외는 뷰어를 열지 않는다", () => {
  const ui = render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 360, height: 800 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <ClaimCaseEditor record={record} token="token" onClose={jest.fn()} />
        </QueryClientProvider>
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );
  expect(ui.queryByRole("button", { name: "첨부 PDF 확대" })).toBeNull();
  expect(ui.queryByRole("button", { name: "회전" })).toBeNull();
  fireEvent.press(ui.getByLabelText("건강검진.pdf"));
  expect(ui.getByText("뷰어:건강검진.pdf:0")).toBeTruthy();
  fireEvent.press(ui.getByRole("button", { name: "첨부 뷰어 닫기" }));
  fireEvent.press(ui.getAllByRole("button", { name: "제외" })[0]);
  expect(ui.queryByText("건강검진.pdf")).toBeNull();
  expect(ui.queryByText("뷰어:")).toBeNull();
});

test("뷰어 회전은 첨부 rotation을 유지하고 위로는 순서를 바꾼다", () => {
  const ui = render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 360, height: 800 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <ClaimCaseEditor record={record} token="token" onClose={jest.fn()} />
        </QueryClientProvider>
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );
  fireEvent.press(ui.getByLabelText("진단서.jpg"));
  fireEvent.press(ui.getByRole("button", { name: "첨부 회전" }));
  expect(ui.getByText("뷰어:진단서.jpg:90")).toBeTruthy();
  fireEvent.press(ui.getByRole("button", { name: "첨부 뷰어 닫기" }));
  fireEvent.press(ui.getByLabelText("진단서.jpg"));
  expect(ui.getByText("뷰어:진단서.jpg:90")).toBeTruthy();
  fireEvent.press(ui.getByRole("button", { name: "첨부 위로" }));
  fireEvent.press(ui.getByRole("button", { name: "첨부 뷰어 닫기" }));
  expect(ui.getByLabelText("진단서.jpg")).toBeTruthy();
});