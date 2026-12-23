import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { Alert, Share } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { apiRequest } from "../../../api/client";
import { DesignSystemProvider } from "../../../design-system";
import * as formDataUploadPart from "../../files/formDataUploadPart";
import { downloadRemoteFile, shareRemoteFile } from "../../files/remoteFileSharing";
import { ClaimCaseEditor } from "../ClaimCaseEditor";
import type { ClaimCase } from "../claimCaseApi";

jest.mock("../../../api/client", () => ({
  apiRequest: jest.fn(),
  resolveApiUrl: (path: string) => `https://example.test${path}`,
}));
jest.mock("../../../components/NewsDetailImageViewerModal", () => ({ NewsDetailImageViewerModal: () => null }));
jest.mock("expo-file-system", () => ({
  File: class {
    exists = true;
    uri = "file:///cache/test-signature.png";
    bytes = jest.fn().mockResolvedValue(new Uint8Array([1, 2, 3]));
    create() { this.exists = true; }
    write() {}
    delete() { this.exists = false; }
  },
  Paths: { cache: "file:///cache" },
}));
jest.mock("expo-image-picker", () => ({}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("react-native-pdf", () => ({
  __esModule: true,
  default: ({ onLoadComplete }: { onLoadComplete: () => void }) => {
    const { Pressable, Text } = jest.requireActual("react-native");
    return <Pressable onPress={onLoadComplete}><Text>PDF 렌더 완료</Text></Pressable>;
  },
}));
jest.mock("../ClaimSignaturePad", () => ({
  ClaimSignaturePad: ({ onChange, disabled }: { onChange: (png: string) => void; disabled: boolean }) => {
    const { Pressable, Text } = jest.requireActual("react-native");
    return <Pressable accessibilityRole="button" disabled={disabled} onPress={() => onChange("synthetic-png")}><Text>대면 서명 입력 영역</Text></Pressable>;
  },
}));
jest.mock("../../files/remoteFileSharing", () => ({ downloadRemoteFile: jest.fn(), shareRemoteFile: jest.fn() }));

test("renders one inline signature pad per person and opens the existing PDF viewer", async () => {
  const person = { name: "가상 고객", ssn: "0000000000000", phone: "01000000000" };
  const record: ClaimCase = {
    id: 12, customerId: 34, attachments: [],
    commonData: {
      insured: person, contractor: person, beneficiary: person,
      contractorMode: "same", beneficiaryMode: "insured", claimData: {}, paymentData: {},
    },
    requests: [{ id: 56, companyName: "테스트 보험사", generated: false, insuranceCompanyId: 78 }],
  };
  let signatureAttempts = 0;
  let firstSignatureBody: unknown;
  let signatureSaved = false;
  jest.mocked(apiRequest).mockImplementation(async (path, options) => {
    if (path.endsWith("/signature-status")) return { requests: [{
      requestId: 56, documentRevision: "v1", documentsReady: true,
      requiredSigners: [{ role: "insured", label: "피보험자", personName: person.name, personKey: "person1", state: signatureSaved ? "signed" : "missing" }],
    }] } as never;
    if (path.endsWith("/signatures")) {
      signatureAttempts++;
      if (signatureAttempts === 1) {
        firstSignatureBody = options?.body;
        throw new Error("테스트 전송 실패");
      }
      expect(options?.body).toBe(firstSignatureBody);
      signatureSaved = true;
      return { ok: true } as never;
    }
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
  expect(ui.getByDisplayValue("000000-0000000").props.secureTextEntry).toBeFalsy();
  expect(ui.getByDisplayValue("010-0000-0000")).toBeTruthy();
  await waitFor(() => expect(ui.getByRole("radio", { name: "비대면서명" })).toBeEnabled());
  fireEvent.press(ui.getByRole("radio", { name: "대면서명" }));
  await waitFor(() => expect(ui.getByRole("button", { name: "대면 서명 입력 영역" })).toBeEnabled());
  fireEvent.press(ui.getByRole("button", { name: "대면 서명 입력 영역" }));
  expect(ui.getAllByText("대면 서명 입력 영역")).toHaveLength(1);
  fireEvent.press(ui.getByRole("button", { name: "서명 문서 확인" }));
  expect(await ui.findByRole("button", { name: "동의서 확인" })).toBeTruthy();
  fireEvent.press(ui.getByRole("button", { name: "청구서 확인" }));
  expect(await ui.findByText("PDF 렌더 완료")).toBeTruthy();
  expect(downloadRemoteFile).toHaveBeenCalledWith(expect.objectContaining({
    url: "https://example.test/api/insurance-claim/cases/12/requests/56/preview/claim",
  }));
  fireEvent.press(ui.getByRole("button", { name: "닫기" }));
  const confirm = jest.spyOn(Alert, "alert").mockImplementation((_title, _body, buttons) => {
    buttons?.find(button => button.text === "동의 및 저장")?.onPress?.();
  });
  fireEvent.press(ui.getByRole("button", { name: "저장" }));
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith(
    "/api/insurance-claim/cases/12/requests/56/signatures",
    expect.objectContaining({ method: "POST", body: expect.stringContaining('"signaturePngBase64":') }),
  ));
  expect(await ui.findByText(/입력한 서명이 유지됩니다/)).toBeTruthy();
  fireEvent.press(ui.getByRole("button", { name: "저장" }));
  expect(await ui.findByText("청구 정보를 저장했습니다.")).toBeTruthy();
  expect(ui.queryByText(/테스트 전송 실패/)).toBeNull();
  expect(signatureAttempts).toBe(2);
  expect(await ui.findByLabelText("저장된 서명")).toBeTruthy();
  confirm.mockRestore();
  ui.unmount();
  queryClient.clear();
});

test("opens a fresh draft for attachments and reuses it for signing and PDF generation", async () => {
  const person = { name: "합성 고객", ssn: "", phone: "" };
  const record: ClaimCase = {
    id: 0, customerId: 34, attachments: [], requests: [],
    commonData: {
      insured: person, contractor: person, beneficiary: person,
      contractorMode: "same", beneficiaryMode: "insured", claimData: {}, paymentData: {},
    },
  };
  const created = { ...record, id: 12 };
  const request = { id: 56, companyName: "테스트 보험사", generated: false, insuranceCompanyId: 78 };
  let selected = false;
  let attached = false;
  const uploaded = { id: "test-file", fileName: "test.pdf", contentType: "application/pdf" };
  const appendUpload = jest.spyOn(formDataUploadPart, "appendPickedFiles");
  const api = jest.mocked(apiRequest);
  api.mockClear();
  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/availability")) return { companies: [
      { id: 78, companyName: "테스트 보험사", companyType: "life", ready: true, reason: "" },
      { id: 90, companyName: "미설정 보험사", companyType: "life", ready: false, reason: "동의서 양식 없음" },
    ] } as never;
    if (path === "/api/insurance-claim/customers/34/app-requests") return { requests: [{
      id: 3, title: "합성 접수", submittedAt: "2026-12-12T01:00:00.000Z", files: [
        { id: 41, fileName: "고객A.pdf", contentType: "application/pdf" },
        { id: 42, fileName: "고객B.pdf", contentType: "application/pdf" },
      ],
    }] } as never;
    if (path === "/api/insurance-claim/cases/12/attachments/import-app") return {
      case: { ...created, requests: [request], attachments: [uploaded] }, added: 2, skipped: [],
    } as never;
    if (path === "/api/insurance-claim/cases" && options?.method === "POST") return { case: created } as never;
    if (path === "/api/insurance-claim/cases/12/companies") selected = true;
    if (path === "/api/insurance-claim/cases/12/signature-status") return { requests: selected ? [{
      requestId: 56, documentRevision: "v1", documentsReady: true,
      requiredSigners: [{ role: "insured", personName: person.name, personKey: "person1", state: "missing" }],
    }] : [] } as never;
    if (path === "/api/insurance-claim/cases/12/sign-links") return { url: "https://example.test/claim-sign/test-link" } as never;
    if (path === "/api/insurance-claim/cases/12/attachments") attached = true;
    if (path === "/api/insurance-claim/cases/12/generate") {
      return { case: { ...created, requests: [{ ...request, generated: true, generatedDocumentMetadata: { documents: [{ kind: "claim" }, { kind: "consent" }, { kind: "full", fileName: "테스트보험사_청구서_합성고객_20261213.pdf" }] } }] } } as never;
    }
    if (path.startsWith("/api/insurance-claim/cases/12")) return { case: {
      ...created, requests: selected ? [request] : [],
      attachments: attached ? [uploaded] : [],
    } } as never;
    throw new Error(`Unexpected API request: ${path}`);
  });
  jest.mocked(DocumentPicker.getDocumentAsync)
    .mockResolvedValueOnce({ canceled: true, assets: null })
    .mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///cache/test.pdf", name: "test.pdf", mimeType: "application/pdf", lastModified: 0 }] });
  const share = jest.spyOn(Share, "share").mockResolvedValue({ action: Share.sharedAction });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  const ui = render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 360, height: 800 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}><DesignSystemProvider><QueryClientProvider client={queryClient}>
      <ClaimCaseEditor record={record} token="synthetic-token" onClose={jest.fn()} />
    </QueryClientProvider></DesignSystemProvider></SafeAreaProvider>,
  );
  expect(await ui.findByRole("checkbox", { name: "미설정 보험사" })).toBeDisabled();
  expect(ui.getByRole("radio", { name: "대면서명" })).toBeChecked();
  const attachment = ui.getByRole("button", { name: "PDF 파일 선택" });
  expect(attachment).toBeEnabled();
  fireEvent.press(attachment);
  await waitFor(() => expect(attachment).toBeEnabled());
  expect(api).not.toHaveBeenCalledWith("/api/insurance-claim/cases", expect.objectContaining({ method: "POST" }));
  fireEvent.press(ui.getByRole("checkbox", { name: "테스트 보험사" }));
  fireEvent.press(ui.getByRole("tab", { name: "손해보험" }));
  expect(ui.queryByRole("checkbox", { name: "테스트 보험사" })).toBeNull();
  expect(ui.getByText("선택 1개 · 테스트 보험사")).toBeTruthy();
  fireEvent.press(ui.getByRole("tab", { name: "생명보험" }));
  expect(ui.getByRole("checkbox", { name: "테스트 보험사" })).toBeChecked();
  fireEvent.press(ui.getByRole("radio", { name: "비대면서명" }));
  fireEvent.press(ui.getByRole("button", { name: "비대면 서명 링크 공유" }));
  await waitFor(() => expect(share).toHaveBeenCalledWith({ message: "https://example.test/claim-sign/test-link" }));
  await waitFor(() => expect(attachment).toBeEnabled());
  fireEvent.press(attachment);
  expect(await ui.findByText("test.pdf")).toBeTruthy();
  fireEvent.press(ui.getByRole("button", { name: "고객앱 청구 첨부파일 가져오기" }));
  fireEvent.press(await ui.findByRole("checkbox", { name: "고객A.pdf · application/pdf" }));
  fireEvent.press(ui.getByRole("checkbox", { name: "고객B.pdf · application/pdf" }));
  fireEvent.press(ui.getByRole("button", { name: "선택 파일 2개 추가" }));
  expect(await ui.findByText("고객앱 파일 2개 추가")).toBeTruthy();
  expect(api).toHaveBeenCalledWith("/api/insurance-claim/cases/12/attachments/import-app",
    expect.objectContaining({ method: "POST", body: JSON.stringify({ fileIds: [41, 42] }) }));
  await waitFor(() => expect(ui.getByRole("button", { name: "PDF 생성" })).toBeEnabled());
  fireEvent.press(ui.getByRole("button", { name: "PDF 생성" }));
  expect(await ui.findByText("테스트 보험사 청구서")).toBeTruthy();
  expect(ui.queryByRole("button", { name: "동의서 저장" })).toBeNull();
  expect(ui.getAllByRole("button", { name: /^테스트 보험사 청구서$/ })).toHaveLength(1);
  fireEvent.press(ui.getByRole("button", { name: /^테스트 보험사 청구서$/ }));
  expect(await ui.findByText("PDF 렌더 완료")).toBeTruthy();
  fireEvent.press(ui.getByRole("button", { name: /^공유$/ }));
  await waitFor(() => expect(shareRemoteFile).toHaveBeenCalledWith(expect.objectContaining({
    url: "https://example.test/api/insurance-claim/cases/12/requests/56/documents/full?disposition=attachment",
    fileName: "테스트보험사_청구서_합성고객_20261213.pdf",
  })));
  expect(api.mock.calls.filter(([path]) => path === "/api/insurance-claim/cases")).toHaveLength(1);
  expect(api).toHaveBeenCalledWith("/api/insurance-claim/cases/12/attachments", expect.objectContaining({
    method: "POST",
    headers: { "X-ONEFC-Filename-Encoding": "uri-component" },
  }));
  expect(appendUpload).toHaveBeenCalledWith(expect.any(FormData), "files", [
    { uri: "file:///cache/test.pdf", name: "test.pdf", type: "application/pdf" },
  ]);
  const uploadPart = formDataUploadPart.createExpoFetchFormDataPart(
    "file:///cache/test.pdf", "test.pdf", "application/pdf",
  ) as { bytes?: () => unknown; uri?: string };
  expect(typeof uploadPart.bytes).toBe("function");
  expect(uploadPart.uri).toBeUndefined();
  appendUpload.mockRestore();
  expect(api).toHaveBeenCalledWith("/api/insurance-claim/cases/12/generate", expect.objectContaining({ method: "POST" }));
  share.mockRestore();
  ui.unmount();
  queryClient.clear();
});

test("retains an edited generated case when save-and-exit fails, then discards only on request", async () => {
  const person = { name: "합성 고객", ssn: "", phone: "" };
  const record: ClaimCase = {
    id: 12, customerId: 34, status: "generated", editable: true, attachments: [],
    requests: [{ id: 56, companyName: "테스트 보험사", generated: true, insuranceCompanyId: 78,
      generatedDocumentMetadata: { documents: [{ kind: "full" }] } }],
    commonData: {
      insured: person, contractor: person, beneficiary: person,
      contractorMode: "same", beneficiaryMode: "insured", claimData: {}, paymentData: {},
    },
  };
  const api = jest.mocked(apiRequest);
  api.mockClear();
  api.mockImplementation(async (path, options) => {
    if (options?.method === "PATCH") throw new Error("저장 재시도 필요");
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    if (path.endsWith("/availability")) return { companies: [] } as never;
    return {} as never;
  });
  const onClose = jest.fn();
  let exitOption = "저장하고 나가기";
  const confirm = jest.spyOn(Alert, "alert").mockImplementation((_title, _body, buttons) => {
    buttons?.find(button => button.text === exitOption)?.onPress?.();
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  const ui = render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 360, height: 800 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}><DesignSystemProvider><QueryClientProvider client={queryClient}>
      <ClaimCaseEditor record={record} token="synthetic-token" onClose={onClose} />
    </QueryClientProvider></DesignSystemProvider></SafeAreaProvider>,
  );
  expect(ui.getByRole("button", { name: "테스트 보험사 청구서" })).toBeEnabled();
  fireEvent.changeText(ui.getByLabelText("사고경위"), "수정 내용");
  expect(ui.queryByRole("button", { name: "테스트 보험사 청구서" })).toBeNull();
  fireEvent.press(ui.getByRole("button", { name: "나가기" }));
  expect(await ui.findByText("저장 재시도 필요")).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  expect(api).toHaveBeenCalledWith("/api/insurance-claim/cases/12", expect.objectContaining({ method: "PATCH" }));
  exitOption = "그냥 나가기";
  fireEvent.press(ui.getByRole("button", { name: "나가기" }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(api.mock.calls.filter(([, options]) => options?.method === "PATCH")).toHaveLength(1);
  confirm.mockRestore();
  ui.unmount();
  queryClient.clear();
});

test("generates PDF without a consent alert when an in-person signature is present", async () => {
  const person = { name: "합성 고객", ssn: "", phone: "" };
  const record: ClaimCase = {
    id: 12, customerId: 34, attachments: [],
    commonData: {
      insured: person, contractor: person, beneficiary: person,
      contractorMode: "same", beneficiaryMode: "insured", claimData: {}, paymentData: {},
    },
    requests: [{ id: 56, companyName: "테스트 보험사", generated: false, insuranceCompanyId: 78 }],
  };
  const api = jest.mocked(apiRequest);
  api.mockClear();
  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/availability")) return { companies: [
      { id: 78, companyName: "테스트 보험사", companyType: "life", ready: true, reason: "" },
    ] } as never;
    if (path.endsWith("/signature-status")) return { requests: [{
      requestId: 56, documentRevision: "v1", documentsReady: true,
      requiredSigners: [{ role: "insured", personName: person.name, personKey: "person1", state: "missing" }],
    }] } as never;
    if (path.endsWith("/signatures")) return { ok: true } as never;
    if (path.endsWith("/generate") && options?.method === "POST") {
      return { case: { ...record, requests: [{ ...record.requests[0], generated: true }] } } as never;
    }
    if (path.startsWith("/api/insurance-claim/cases/12")) return { case: record } as never;
    throw new Error(`Unexpected API request: ${path}`);
  });
  const alert = jest.spyOn(Alert, "alert");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  const ui = render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 360, height: 800 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}><DesignSystemProvider><QueryClientProvider client={queryClient}>
      <ClaimCaseEditor record={record} token="synthetic-token" onClose={jest.fn()} />
    </QueryClientProvider></DesignSystemProvider></SafeAreaProvider>,
  );
  await waitFor(() => expect(ui.getByRole("button", { name: "대면 서명 입력 영역" })).toBeEnabled());
  fireEvent.press(ui.getByRole("button", { name: "대면 서명 입력 영역" }));
  await waitFor(() => expect(ui.getByRole("button", { name: "PDF 생성" })).toBeEnabled());
  fireEvent.press(ui.getByRole("button", { name: "PDF 생성" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("/api/insurance-claim/cases/12/generate", expect.objectContaining({ method: "POST" })));
  expect(alert.mock.calls.some(([title]) => title === "서명 저장 및 PDF 생성")).toBe(false);
  alert.mockRestore();
  ui.unmount();
  queryClient.clear();
});
