import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { DesignSystemProvider } from "../../../design-system";
import { ClaimAttachmentViewerModal } from "../ClaimAttachmentViewerModal";

const actions = {
  canRotate: true,
  canMoveUp: true,
  onRotate: jest.fn(),
  onMoveUp: jest.fn(),
};

jest.mock("react-native-pdf", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    __esModule: true,
    default: ({ scale, source }: { scale?: number; source: { uri: string } }) => (
      <Text accessibilityLabel={`pdf-scale-${scale ?? 1}`}>{source.uri}</Text>
    ),
  };
});

jest.mock("expo-file-system", () => {
  class MockFile {
    exists = true;
    uri: string;
    constructor(_dir: string, name: string) {
      this.uri = `file:///cache/${name}`;
    }
    create() {}
    write() {}
    delete() {}
  }
  return { File: MockFile, Paths: { cache: "file:///cache" } };
});

beforeEach(() => {
  jest.spyOn(global, "fetch").mockResolvedValue({
    ok: true,
    arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
  } as Response);
  actions.onRotate.mockClear();
  actions.onMoveUp.mockClear();
});

afterEach(() => {
  jest.mocked(global.fetch).mockRestore();
});

function renderViewer(file: { fileName: string; contentType: string; rotation?: number }) {
  return render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>
        <ClaimAttachmentViewerModal
          visible
          file={{ id: "1", fileName: file.fileName, contentType: file.contentType, rotation: file.rotation }}
          url="https://example.test/file"
          token="token"
          actions={actions}
          onClose={jest.fn()}
        />
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );
}

test("PDF는 확대·축소와 회전 시 scale prop이 갱신된다", async () => {
  const ui = renderViewer({ fileName: "doc.pdf", contentType: "application/pdf", rotation: 0 });
  await waitFor(() => expect(ui.getByLabelText("pdf-scale-1")).toBeTruthy());
  fireEvent.press(ui.getByRole("button", { name: "확대" }));
  await waitFor(() => expect(ui.getByLabelText("pdf-scale-1.25")).toBeTruthy());
  fireEvent.press(ui.getByRole("button", { name: "축소" }));
  await waitFor(() => expect(ui.getByLabelText("pdf-scale-1")).toBeTruthy());
  fireEvent.press(ui.getByRole("button", { name: "회전" }));
  expect(actions.onRotate).toHaveBeenCalled();
});

test("이미지는 확대 보기 대신 뷰어 내 축소·확대 버튼을 제공한다", async () => {
  const ui = renderViewer({ fileName: "scan.jpg", contentType: "image/jpeg", rotation: 90 });
  await waitFor(() => expect(ui.getByRole("button", { name: "확대" })).toBeTruthy());
  expect(ui.queryByRole("button", { name: "확대 보기" })).toBeNull();
  fireEvent.press(ui.getByRole("button", { name: "확대" }));
  expect(ui.getByText(/확대 125%/)).toBeTruthy();
});

test("이미지 확대 시 가로·세로 스크롤을 모두 제공한다", async () => {
  const ui = renderViewer({ fileName: "scan.jpg", contentType: "image/jpeg" });
  await waitFor(() => expect(ui.getByTestId("claim-attach-image-scroll-y")).toBeTruthy());
  expect(ui.getByTestId("claim-attach-image-scroll-x").props.horizontal).toBe(true);
  fireEvent.press(ui.getByRole("button", { name: "확대" }));
  await waitFor(() => expect(ui.getByText(/확대 125%/)).toBeTruthy());
  expect(ui.getByTestId("claim-attach-image-scroll-x")).toBeTruthy();
  expect(ui.getByTestId("claim-attach-image-scroll-y")).toBeTruthy();
});