import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { Alert, Share } from "react-native";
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
jest.mock("../ClaimAttachmentViewerModal", () => ({ ClaimAttachmentViewerModal: () => null }));
jest.mock("../../files/remoteFileSharing", () => ({ downloadRemoteFile: jest.fn(), shareRemoteFile: jest.fn() }));
jest.mock("../ClaimSignaturePad", () => ({
  ClaimSignaturePad: ({ onChange, disabled }: { onChange: (png: string) => void; disabled: boolean }) => {
    const { Pressable, Text } = jest.requireActual("react-native");
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="서명 패드" disabled={disabled}
        onPress={() => onChange("stroke-png")}>
        <Text>서명 패드</Text>
      </Pressable>
    );
  },
}));

const minor = { name: "미성년", ssn: "1001013000000", phone: "01000001111", birthDate: "2010-01-01" };
const parent = { name: "부모", ssn: "8001012000000", phone: "01022223333" };

function wrap(record: ClaimCase) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>
        <QueryClientProvider client={client}>
          <ClaimCaseEditor record={record} token="token" onClose={jest.fn()} />
        </QueryClientProvider>
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.spyOn(Alert, "alert").mockImplementation(jest.fn());
});

test("피보험자 주민번호 변경 시 birthDate를 갱신해 미성년 판정이 이전 생년에 묶이지 않는다", async () => {
  jest.mocked(apiRequest).mockImplementation(async (path) => {
    if (path.endsWith("/availability")) return { companies: [] } as never;
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    return {} as never;
  });
  const ui = wrap({
    id: 1,
    customerId: 1,
    attachments: [],
    requests: [],
    commonData: {
      insured: { ...minor, birthDate: "1990-01-01", customerId: 1 },
      contractor: { ...parent, customerId: 2 },
      beneficiary: minor,
      contractorMode: "different",
      beneficiaryMode: "insured",
      claimData: {},
      paymentData: {},
    },
  });
  expect(ui.queryByText("법정대리인 확인")).toBeNull();
  fireEvent.changeText(ui.getByDisplayValue("100101-3000000"), "100101-3000001");
  await waitFor(() => expect(ui.getByText("법정대리인 확인")).toBeTruthy());
});

test("별도 법정대리인 구성 시 API 대리인 항목이 중복 서명 섹션으로 붙지 않는다", async () => {
  const guardian = { name: "할머니", ssn: "5001012000000", phone: "01033334444", relationToInsured: "조모", customerId: null };
  jest.mocked(apiRequest).mockImplementation(async (path) => {
    if (path.endsWith("/availability")) {
      return { companies: [{ id: 78, companyName: "테스트", ready: true, companyType: "life" }] } as never;
    }
    if (path.endsWith("/signature-status")) {
      return {
        requests: [{
          requestId: 56,
          documentRevision: "v1",
          documentsReady: true,
          requiredSigners: [{
            role: "guardian",
            label: "법정대리인",
            personName: guardian.name,
            personKey: JSON.stringify(["guardian", guardian.name, guardian.ssn, guardian.phone]),
            state: "missing",
          }],
        }],
      } as never;
    }
    return {} as never;
  });
  const ui = wrap({
    id: 12,
    customerId: 1,
    attachments: [],
    requests: [{ id: 56, companyName: "테스트", generated: false, insuranceCompanyId: 78 }],
    commonData: {
      insured: { ...minor, customerId: 1 },
      contractor: { ...parent, customerId: 2 },
      beneficiary: minor,
      contractorMode: "different",
      beneficiaryMode: "insured",
      guardianMode: "custom",
      guardian,
      claimData: {},
      paymentData: {},
    },
  });
  await waitFor(() => expect(ui.getAllByText(/^법정대리인 서명 ·/)).toHaveLength(1));
});

test("계약자 서명 완료 후에도 통합 법정대리인이 남으면 비대면 링크를 다시 요청할 수 있다", async () => {
  jest.mocked(apiRequest).mockImplementation(async (path, options) => {
    if (path.endsWith("/availability")) {
      return { companies: [{ id: 78, companyName: "테스트", ready: true, companyType: "life" }] } as never;
    }
    if (path.endsWith("/signature-status")) {
      return {
        requests: [{
          requestId: 56,
          documentRevision: "v1",
          documentsReady: true,
          requiredSigners: [
            { role: "insured", label: "피보험자", personName: minor.name, personKey: "i", state: "missing" },
            { role: "contractor", label: "계약자", personName: parent.name, personKey: "c", state: "signed" },
            {
              role: "guardian",
              label: "법정대리인",
              personName: parent.name,
              personKey: "g",
              state: "missing",
              unifiedWithRole: "contractor",
            },
          ],
        }],
      } as never;
    }
    if (path.endsWith("/sign-links") && options?.method === "POST") {
      return { url: "https://example.test/claim-sign/reissue" } as never;
    }
    return {} as never;
  });
  const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" } as never);
  const ui = wrap({
    id: 12,
    customerId: 1,
    attachments: [],
    requests: [{ id: 56, companyName: "테스트", generated: true, insuranceCompanyId: 78 }],
    commonData: {
      insured: { ...minor, customerId: 1 },
      contractor: { ...parent, customerId: 2 },
      beneficiary: minor,
      contractorMode: "different",
      beneficiaryMode: "insured",
      guardianMode: "contractor",
      guardianConfirmedAsContractor: true,
      claimData: {},
      paymentData: {},
    },
  });
  await waitFor(() => expect(ui.getByText(/계약자·법정대리인 서명 · 부모/)).toBeTruthy());
  const remoteChoices = ui.getAllByRole("radio", { name: "비대면서명" });
  fireEvent.press(remoteChoices[remoteChoices.length - 1]);
  const shareButton = ui.getByRole("button", { name: "비대면 서명 링크 공유" });
  await waitFor(() => expect(shareButton).toBeEnabled());
  fireEvent.press(shareButton);
  await waitFor(() => expect(share).toHaveBeenCalledWith({ message: "https://example.test/claim-sign/reissue" }));
});

test("피보험자 이름 또는 주민번호 변경 시 계약자 법정대리인 확인을 초기화한다", () => {
  jest.mocked(apiRequest).mockImplementation(async (path) => {
    if (path.endsWith("/availability")) return { companies: [] } as never;
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    return {} as never;
  });
  const ui = wrap({
    id: 12,
    customerId: 1,
    attachments: [],
    requests: [],
    commonData: {
      insured: { ...minor, customerId: 1 },
      contractor: { ...parent, customerId: 2 },
      beneficiary: minor,
      contractorMode: "different",
      beneficiaryMode: "insured",
      claimData: {},
      paymentData: {},
    },
  });
  const confirm = ui.getByRole("radio", { name: /계약자\(부모\)가 법정대리인임을 확인/ });
  fireEvent.press(confirm);
  expect(confirm.props.accessibilityState.checked).toBe(true);
  fireEvent.changeText(ui.getByDisplayValue("미성년"), "다른이름");
  expect(confirm.props.accessibilityState.checked).toBe(false);
  fireEvent.press(confirm);
  fireEvent.changeText(ui.getByDisplayValue("100101-3000000"), "100101-3000001");
  expect(confirm.props.accessibilityState.checked).toBe(false);
});