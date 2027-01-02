import { claimBirthDate } from "../claimBirthDate";
import { Alert } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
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

const person = { name: "피보험자", ssn: "9001011234567", phone: "01011112222" };
const record: ClaimCase = {
  id: 0,
  customerId: 34,
  attachments: [],
  requests: [],
  commonData: {
    insured: person,
    contractor: { name: "", ssn: "", phone: "" },
    beneficiary: person,
    contractorMode: "different",
    beneficiaryMode: "insured",
    claimData: {},
    paymentData: {},
  },
};

beforeEach(() => {
  jest.mocked(apiRequest).mockImplementation(async (path) => {
    if (path.endsWith("/relations")) return [{ relatedCustomerId: 5 }] as never;
    if (path.endsWith("/relation-groups")) return [{ members: [{ customerId: 34 }, { customerId: 5 }] }] as never;
    if (path.endsWith("/availability")) return { companies: [] } as never;
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    if (path.startsWith("/api/customers/search")) {
      return [{ id: 5, name: "검색고객", phone: "01099998888", gender: "female", birthDate: null, ssn: "880102-2000000" }] as never;
    }
    if (path === "/api/customers/5") {
      return { id: 5, name: "검색고객", phone: "01099998888", ssn: "8801021234567" } as never;
    }
    return { case: { ...record, id: 12, customerId: 5 } } as never;
  });
});

test("계약자 직접 입력에서 고객 검색으로 필드를 채운다", async () => {
  const ui = render(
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
  const contractor = () => ui.getAllByRole("radio", { name: "직접 입력" })[0];
  expect(contractor().props.accessibilityState.checked).toBe(true);
  fireEvent.press(ui.getByRole("radio", { name: "피보험자와 동일" }));
  expect(contractor().props.accessibilityState.checked).toBe(false);
  fireEvent.press(contractor());
  expect(contractor().props.accessibilityState.checked).toBe(true);
  expect(ui.getByLabelText("피보험자와 계약자 교체").props.accessibilityState.disabled).toBe(true);
  fireEvent.press(ui.getAllByRole("button", { name: "고객 검색" })[0]);
  fireEvent.changeText(await ui.findByPlaceholderText("이름 · 연락처"), "검색");
  await waitFor(() => expect(ui.getByLabelText("검색고객 고객 선택")).toBeTruthy());
  expect(ui.getByText("1988.01.02 · 여 · 010-9999-8888")).toBeTruthy();
  fireEvent.press(ui.getByLabelText("검색고객 고객 선택"));
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/api/customers/5", expect.anything()));
  expect(ui.getByDisplayValue("검색고객")).toBeTruthy();
  expect(ui.getByDisplayValue("01099998888")).toBeTruthy();
  const swap = () => fireEvent.press(ui.getByLabelText("피보험자와 계약자 교체"));
  swap();
  expect(ui.getByDisplayValue("010-9999-8888")).toBeTruthy();
  expect(ui.getByDisplayValue("01011112222")).toBeTruthy();
  swap();
  expect(ui.getByDisplayValue("010-1111-2222")).toBeTruthy();
  expect(ui.getByDisplayValue("01099998888")).toBeTruthy();
  swap();
  fireEvent.press(ui.getAllByRole("button", { name: "저장" }).at(-1)!);
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/api/insurance-claim/cases",
    expect.objectContaining({ method: "POST", body: JSON.stringify({ customerId: 5, entryType: "new" }) })));
  await waitFor(() => expect(ui.getByLabelText("피보험자와 계약자 교체").props.accessibilityState.disabled).toBe(false));
});
test("고객앱 접수에서 두 번 교체해도 첨부를 유지하고 같은 건에 새 피보험자를 저장한다", async () => {
  jest.clearAllMocks();
  const attachments = [{ id: "original", customerFileId: 99, fileName: "접수.pdf", contentType: "application/pdf" }];
  const linked = { ...record, id: 12, entryType: "customer_app", customerClaimRequestId: 77, attachments };
  const ui = render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <ClaimCaseEditor record={linked} token="token" onClose={jest.fn()} />
        </QueryClientProvider>
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );
  const contractor = () => ui.getAllByRole("radio", { name: "직접 입력" })[0];
  expect(contractor().props.accessibilityState.checked).toBe(true);
  fireEvent.press(ui.getByRole("radio", { name: "피보험자와 동일" }));
  expect(contractor().props.accessibilityState.checked).toBe(false);
  fireEvent.press(contractor());
  expect(contractor().props.accessibilityState.checked).toBe(true);
  expect(ui.getByLabelText("피보험자와 계약자 교체").props.accessibilityState.disabled).toBe(true);
  fireEvent.press(ui.getAllByRole("button", { name: "고객 검색" })[0]);
  fireEvent.changeText(await ui.findByPlaceholderText("이름 · 연락처"), "검색");
  await waitFor(() => expect(ui.getByLabelText("검색고객 고객 선택")).toBeTruthy());
  expect(ui.getByText("1988.01.02 · 여 · 010-9999-8888")).toBeTruthy();
  fireEvent.press(ui.getByLabelText("검색고객 고객 선택"));
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/api/customers/5", expect.anything()));
  expect(ui.getByDisplayValue("검색고객")).toBeTruthy();
  expect(ui.getByDisplayValue("01099998888")).toBeTruthy();

  await waitFor(() => expect(ui.getByLabelText("피보험자와 계약자 교체").props.accessibilityState.disabled).toBe(false));
  const swap = () => fireEvent.press(ui.getByLabelText("피보험자와 계약자 교체"));
  swap();
  swap();
  expect(ui.getByDisplayValue("010-1111-2222")).toBeTruthy();
  swap();
  expect(ui.getByText("접수.pdf")).toBeTruthy();
  expect(ui.getByLabelText("첨부파일 전체 삭제 (1개)")).toBeTruthy();
  fireEvent.press(ui.getAllByRole("button", { name: "저장" }).at(-1)!);
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/api/insurance-claim/cases/12/insured",
    expect.objectContaining({ method: "PATCH", body: expect.stringContaining('"insuredCustomerId":5') })));
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/api/insurance-claim/cases/12",
    expect.objectContaining({ method: "PATCH", body: expect.stringContaining('"customerFileId":99') })));
  expect(apiRequest).not.toHaveBeenCalledWith("/api/insurance-claim/cases", expect.anything());
});

test("첨부 전체 삭제는 취소 시 유지하고 확인 시 현재 목록만 비운다", () => {
  jest.clearAllMocks();
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const linked = { ...record, id: 12, entryType: "new", attachments: [
    { id: "a", fileName: "촬영.jpg", contentType: "image/jpeg" },
    { id: "b", fileName: "접수.pdf", customerFileId: 77, contentType: "application/pdf" },
  ] };
  const ui = render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <ClaimCaseEditor record={linked} token="token" onClose={jest.fn()} />
        </QueryClientProvider>
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );

  try {
    const press = () => fireEvent.press(ui.getByLabelText("첨부파일 전체 삭제 (2개)"));
    press();
    expect(alert.mock.calls[0][2]?.[0].style).toBe("cancel");
    expect(ui.getByText("촬영.jpg")).toBeTruthy();
    expect(ui.getByText("접수.pdf")).toBeTruthy();
    press();
    act(() => { alert.mock.calls[1][2]?.[1].onPress?.(); });
    expect(ui.queryByText("촬영.jpg")).toBeNull();
    expect(ui.queryByText("접수.pdf")).toBeNull();
    expect(apiRequest).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: "DELETE" }));
  } finally {
    alert.mockRestore();
  }
});

test("생년월일 누락 시 세기와 윤년을 확인하고 주민번호가 불완전하면 추정하지 않는다", () => {
  expect(claimBirthDate({ ssn: "000229-3000000" })).toBe("2000-02-29");
  expect(claimBirthDate({ ssn: "000229-1000000" })).toBeUndefined();
  expect(claimBirthDate({ ssn: "880102" })).toBeUndefined();
  expect(claimBirthDate({ birthDate: "1991-04-03", ssn: "880102-2000000" })).toBe("1991-04-03");
});

test("이어서 작성에서 연계고객 선택 후 생성된 원본은 새 청구로만 교체한다", async () => {
  const reopened: ClaimCase = { ...record, id: 42, status: "draft", requests: [
    { id: 1, insuranceCompanyId: 2, companyName: "보험사", generated: true }
  ] };
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const copied = jest.fn();
  const ui = render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <ClaimCaseEditor record={reopened} onCopied={copied} token="token" onClose={jest.fn()} />
        </QueryClientProvider>
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );

  try {
    fireEvent.press(ui.getByText("연계고객"));
    fireEvent.press(await ui.findByText("검색고객"));
    const swap = () => ui.getByLabelText("피보험자와 계약자 교체");
    await waitFor(() => expect(swap().props.accessibilityState.disabled).toBe(false));
    fireEvent.press(swap());
    const choices = alert.mock.calls.at(-1)?.[2] ?? [];
    expect(choices.map(c => c.text)).toEqual(["취소", "새 청구로 저장"]);
    act(() => { choices[1].onPress?.(); });
    await waitFor(() => expect(copied).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith("/api/insurance-claim/cases/42/copy-insured",
      expect.objectContaining({ method: "POST", body: expect.stringContaining('"companyIds":[2]') }));
  } finally { alert.mockRestore(); }
});
