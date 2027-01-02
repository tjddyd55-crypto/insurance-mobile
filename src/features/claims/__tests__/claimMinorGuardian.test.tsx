import { Alert } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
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
jest.mock("../ClaimAttachmentViewerModal", () => ({ ClaimAttachmentViewerModal: () => null }));
jest.mock("../../files/remoteFileSharing", () => ({ downloadRemoteFile: jest.fn(), shareRemoteFile: jest.fn() }));

const minor = { name: "미성년", ssn: "1001013000000", phone: "01000001111", birthDate: "2010-01-01" };
const parent = { name: "부모", ssn: "8001012000000", phone: "01022223333" };

function wrap(record: ClaimCase) {
  return render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <ClaimCaseEditor record={record} token="token" onClose={jest.fn()} />
        </QueryClientProvider>
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );
}

const baseRecord: ClaimCase = {
  id: 12,
  customerId: 1,
  attachments: [{ id: "keep", fileName: "첨부.pdf", contentType: "application/pdf" }],
  requests: [],
  commonData: {
    insured: { ...minor, customerId: 1 },
    contractor: { ...parent, customerId: 9 },
    beneficiary: minor,
    contractorMode: "different",
    beneficiaryMode: "insured",
    claimData: {},
    paymentData: {},
  },
};

beforeEach(() => {
  jest.spyOn(Alert, "alert").mockImplementation(jest.fn());
  jest.mocked(apiRequest).mockImplementation(async (path) => {
    if (path.endsWith("/availability")) return { companies: [] } as never;
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
  });
});

test("미성년 피보험자는 기본적으로 별도 법정대리인 입력·서명 패드를 보이지 않는다", () => {
  const ui = wrap(baseRecord);
  expect(ui.getByText("법정대리인 확인")).toBeTruthy();
  expect(ui.queryByLabelText("피보험자와의 관계")).toBeNull();
  expect(ui.queryByText(/^법정대리인 서명 ·/)).toBeNull();
});

test("계약자 법정대리인 확인 시 통합 서명 라벨과 안내 문구를 표시한다", () => {
  const ui = wrap(baseRecord);
  const confirm = ui.getByRole("radio", { name: /계약자\(부모\)가 법정대리인임을 확인/ });
  expect(confirm.props.accessibilityState.checked).toBe(false);
  fireEvent.press(confirm);
  expect(confirm.props.accessibilityState.checked).toBe(true);
  expect(ui.getByText(/계약자·법정대리인 서명 · 부모/)).toBeTruthy();
  expect(ui.getByText(/확인된 동일인 서명으로 계약자·법정대리인 서명이 함께 적용됩니다/)).toBeTruthy();
  expect(ui.queryByText(/^법정대리인 서명 ·/)).toBeNull();
});

test("계약자 정보 변경 시 법정대리인 확인을 초기화한다", () => {
  const ui = wrap(baseRecord);
  const confirm = ui.getByRole("radio", { name: /계약자\(부모\)가 법정대리인임을 확인/ });
  fireEvent.press(confirm);
  fireEvent.changeText(ui.getByDisplayValue("부모"), "다른부모");
  expect(confirm.props.accessibilityState.checked).toBe(false);
});

test("별도 입력 예외 경로에서만 법정대리인 필드를 연다", () => {
  const ui = wrap(baseRecord);
  fireEvent.press(ui.getByRole("button", { name: "법정대리인이 계약자와 다른 경우 별도 입력" }));
  expect(ui.getAllByLabelText("이름").length).toBeGreaterThan(0);
  expect(ui.getByLabelText("피보험자와의 관계")).toBeTruthy();
  expect(ui.queryByText(/^계약자·법정대리인 서명 ·/)).toBeNull();
  expect(ui.getByText(/^법정대리인 서명 ·/)).toBeTruthy();
});

test("교체 시 법정대리인 확인을 초기화하고 첨부는 유지한다", async () => {
  const ui = wrap({
    ...baseRecord,
    id: 0,
    commonData: { ...baseRecord.commonData, guardianConfirmedAsContractor: true, guardianMode: "contractor" },
  });
  expect(ui.getByRole("radio", { name: /계약자\(부모\)가 법정대리인임을 확인/ }).props.accessibilityState.checked).toBe(true);
  fireEvent.press(ui.getByLabelText("피보험자와 계약자 교체"));
  fireEvent.press(ui.getByLabelText("피보험자와 계약자 교체"));
  await waitFor(() => expect(ui.getByRole("radio", { name: /계약자\(부모\)가 법정대리인임을 확인/ }).props.accessibilityState.checked).toBe(false));
  expect(ui.getByText("첨부.pdf")).toBeTruthy();
});