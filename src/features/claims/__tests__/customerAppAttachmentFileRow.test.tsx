import type { ReactElement } from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { DesignSystemProvider } from "../../../design-system";
import {
  CustomerAppAttachmentFileRow,
  canPreviewCustomerAppAttachment,
} from "../CustomerAppAttachmentFileRow";

function mount(ui: ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 320, height: 640 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>{ui}</DesignSystemProvider>
    </SafeAreaProvider>,
  );
}

test("shows file name and type label without raw MIME", () => {
  const ui = mount(
    <CustomerAppAttachmentFileRow file={{ id: 1, fileName: "건강검진.pdf", contentType: "application/pdf" }}
      checked={false} alreadyAttached={false} selectionDisabled={false}
      onToggle={jest.fn()} onPreview={jest.fn()} />,
  );
  expect(ui.getByText("건강검진.pdf")).toBeTruthy();
  expect(ui.getByText("PDF")).toBeTruthy();
  expect(ui.queryByText(/application\/pdf/)).toBeNull();
});

test("toggles selection on and off via checkbox", () => {
  const onToggle = jest.fn();
  const screen = mount(
    <CustomerAppAttachmentFileRow file={{ id: 2, fileName: "사진.jpg", contentType: "image/jpeg" }}
      checked={false} alreadyAttached={false} selectionDisabled={false}
      onToggle={onToggle} onPreview={jest.fn()} />,
  );
  fireEvent.press(screen.getByRole("checkbox", { name: "사진.jpg" }));
  expect(onToggle).toHaveBeenCalledTimes(1);
  screen.rerender(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 320, height: 640 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>
        <CustomerAppAttachmentFileRow file={{ id: 2, fileName: "사진.jpg", contentType: "image/jpeg" }}
          checked onToggle={onToggle} alreadyAttached={false} selectionDisabled={false} onPreview={jest.fn()} />
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );
  fireEvent.press(screen.getByRole("checkbox", { name: "사진.jpg" }));
  expect(onToggle).toHaveBeenCalledTimes(2);
});

test("marks already attached files checked, disabled, and labeled", () => {
  const onToggle = jest.fn();
  const screen = mount(
    <CustomerAppAttachmentFileRow file={{ id: 3, fileName: "기존.pdf", contentType: "application/pdf" }}
      checked={false} alreadyAttached selectionDisabled={false}
      onToggle={onToggle} onPreview={jest.fn()} />,
  );
  expect(screen.getByText("추가됨")).toBeTruthy();
  const box = screen.getByRole("checkbox", { name: "기존.pdf, 추가됨" });
  expect(box).toBeChecked();
  expect(box).toBeDisabled();
  fireEvent.press(box);
  expect(onToggle).not.toHaveBeenCalled();
});

test("preview is separate from selection", () => {
  const onToggle = jest.fn();
  const onPreview = jest.fn();
  const screen = mount(
    <CustomerAppAttachmentFileRow file={{ id: 4, fileName: "미리보기.pdf", contentType: "application/pdf" }}
      checked={false} alreadyAttached={false} selectionDisabled={false}
      onToggle={onToggle} onPreview={onPreview} />,
  );
  expect(screen.getByText("보기")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "미리보기.pdf 보기" }));
  expect(onPreview).toHaveBeenCalledTimes(1);
  expect(onToggle).not.toHaveBeenCalled();
});

test("file name allows up to three lines with middle ellipsis", () => {
  const longName = "2026년_건강검진_결과_및_추가_서류_전체_본_스캔_최종본.pdf";
  const screen = mount(
    <CustomerAppAttachmentFileRow file={{ id: 6, fileName: longName, contentType: "application/pdf" }}
      checked={false} alreadyAttached={false} selectionDisabled={false}
      onToggle={jest.fn()} onPreview={jest.fn()} />,
  );
  const fileName = screen.getByText(longName);
  expect(fileName.props.numberOfLines).toBe(3);
  expect(fileName.props.ellipsizeMode).toBe("middle");
});

test("preview is offered only for PDF and images", () => {
  expect(canPreviewCustomerAppAttachment("application/pdf")).toBe(true);
  expect(canPreviewCustomerAppAttachment("image/png")).toBe(true);
  expect(canPreviewCustomerAppAttachment("text/plain")).toBe(false);
  const screen = mount(
    <CustomerAppAttachmentFileRow file={{ id: 5, fileName: "memo.txt", contentType: "text/plain" }}
      checked={false} alreadyAttached={false} selectionDisabled={false}
      onToggle={jest.fn()} onPreview={jest.fn()} />,
  );
  expect(screen.queryByRole("button", { name: /보기/ })).toBeNull();
});