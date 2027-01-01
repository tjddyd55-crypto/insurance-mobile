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
  File: class { exists = true; uri = "file:///cache/a.pdf"; delete() {} },
  Paths: { cache: "file:///cache" },
}));
jest.mock("expo-image-picker", () => ({}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("react-native-pdf", () => ({
  __esModule: true,
  default: () => {
    const { Text } = jest.requireActual("react-native");
    return <Text>PDF 렌더 완료</Text>;
  },
}));
jest.mock("../ClaimSignaturePad", () => ({ ClaimSignaturePad: () => null }));
jest.mock("../ClaimAttachmentViewerModal", () => ({ ClaimAttachmentViewerModal: () => null }));
jest.mock("../../files/remoteFileSharing", () => ({ downloadRemoteFile: jest.fn(), shareRemoteFile: jest.fn() }));

const person = { name: "합성 고객", ssn: "", phone: "" };
const base: ClaimCase = {
  id: 12,
  customerId: 34,
  attachments: [],
  commonData: {
    insured: person, contractor: person, beneficiary: person,
    contractorMode: "same", beneficiaryMode: "insured", claimData: {}, paymentData: {},
  },
  requests: [{ id: 56, companyName: "테스트 보험사", generated: false, insuranceCompanyId: 78 }],
};

beforeEach(() => {
  jest.mocked(apiRequest).mockClear();
});

function renderEditor(record: ClaimCase) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  return render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { left: 0, right: 0, top: 0, bottom: 0 },
    }}>
      <DesignSystemProvider>
        <QueryClientProvider client={queryClient}>
          <ClaimCaseEditor record={record} token="token" onClose={jest.fn()} />
        </QueryClientProvider>
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );
}

test("청구서 보기는 PDF 생성 후 바로 열고 per-insurer 버튼은 두지 않는다", async () => {
  const api = jest.mocked(apiRequest);
  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/availability")) {
      return { companies: [{ id: 78, companyName: "테스트 보험사", companyType: "life", ready: true, reason: "" }] } as never;
    }
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    if (path.endsWith("/generate") && options?.method === "POST") {
      return { case: {
        ...base,
        requests: [{
          ...base.requests[0],
          generated: true,
          generatedDocumentMetadata: { documents: [{ kind: "full", fileName: "full.pdf" }] },
        }],
      } } as never;
    }
    if (path.endsWith("/faxes")) {
      return { enabled: true, mockMode: true, docs: [{ company: "테스트 보험사", request: 56, pages: 1, revision: "r1", recipient: "0212345678" }], history: [] } as never;
    }
    if (path.startsWith("/api/insurance-claim/cases/12")) return { case: base } as never;
    throw new Error(path);
  });
  jest.mocked(downloadRemoteFile).mockResolvedValue({ uri: "file:///cache/claim.pdf", savedToUserAccessibleLocation: false });
  const ui = renderEditor(base);
  await waitFor(() => expect(ui.getByRole("button", { name: "청구서 보기" })).toBeEnabled());
  fireEvent.press(ui.getByRole("button", { name: "청구서 보기" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("/api/insurance-claim/cases/12/generate", expect.objectContaining({ method: "POST" })));
  expect(await ui.findByText("PDF 렌더 완료")).toBeTruthy();
  expect(ui.queryByRole("button", { name: "PDF 생성" })).toBeNull();
  expect(ui.queryByRole("button", { name: "테스트 보험사 청구서" })).toBeNull();
});

test("팩스 발송은 PDF 생성 후 발송 모달만 열고 즉시 POST하지 않는다", async () => {
  const api = jest.mocked(apiRequest);
  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/availability")) {
      return { companies: [{ id: 78, companyName: "테스트 보험사", companyType: "life", ready: true, reason: "" }] } as never;
    }
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    if (path.endsWith("/generate") && options?.method === "POST") {
      return { case: {
        ...base,
        requests: [{
          ...base.requests[0],
          generated: true,
          generatedDocumentMetadata: { documents: [{ kind: "full", fileName: "full.pdf" }] },
        }],
      } } as never;
    }
    if (path.endsWith("/faxes")) {
      return { enabled: true, mockMode: true, realSend: false, docs: [{
        company: "테스트 보험사", request: 56, pages: 1, revision: "r1", recipient: "0212345678",
      }], history: [] } as never;
    }
    if (path === "/api/insurance-claim/cases/12" && options?.method === "PATCH") {
      return { case: { ...base, id: 12 } } as never;
    }
    if (path.startsWith("/api/insurance-claim/cases/12")) return { case: { ...base, id: 12 } } as never;
    throw new Error(path);
  });
  const ui = renderEditor({ ...base, id: 12 });
  fireEvent.press(ui.getByRole("button", { name: "저장" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("/api/insurance-claim/cases/12", expect.objectContaining({ method: "PATCH" })));
  fireEvent.press(ui.getByRole("button", { name: "팩스 발송" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("/api/insurance-claim/cases/12/generate", expect.objectContaining({ method: "POST" })));
  expect(await ui.findByText("팩스 발송 · 모의 테스트")).toBeTruthy();
  const postCalls = api.mock.calls.filter(
    ([path, init]) => path.endsWith("/faxes") && (init as { method?: string } | undefined)?.method === "POST",
  );
  expect(postCalls).toHaveLength(0);
});

test("신규 청구 생성 후 청구서 보기는 새 case id로 PDF를 연다", async () => {
  const api = jest.mocked(apiRequest);
  let createdId: number | null = null;
  api.mockImplementation(async (path, options) => {
    if (path === "/api/insurance-claim/cases" && options?.method === "POST") {
      createdId = 99;
      return { case: { ...base, id: 99 } } as never;
    }
    if (path.endsWith("/availability")) {
      return { companies: [{ id: 78, companyName: "테스트 보험사", companyType: "life", ready: true, reason: "" }] } as never;
    }
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    if (path.endsWith("/generate") && options?.method === "POST") {
      return { case: {
        ...base,
        id: createdId ?? 99,
        requests: [{
          ...base.requests[0],
          id: 560,
          generated: true,
          generatedDocumentMetadata: { documents: [{ kind: "full", fileName: "full.pdf" }] },
        }],
      } } as never;
    }
    if (path.endsWith("/faxes")) {
      return { enabled: true, mockMode: true, docs: [], history: [] } as never;
    }
    if (path === "/api/insurance-claim/cases/99/companies" && options?.method === "PUT") {
      return {} as never;
    }
    if (path === "/api/insurance-claim/cases/99" && options?.method === "PATCH") {
      return { case: { ...base, id: 99 } } as never;
    }
    throw new Error(path);
  });
  jest.mocked(downloadRemoteFile).mockResolvedValue({ uri: "file:///cache/claim.pdf", savedToUserAccessibleLocation: false });
  const ui = renderEditor({ ...base, id: 0 });
  fireEvent.press(ui.getByRole("button", { name: "청구서 보기" }));
  await waitFor(() => expect(downloadRemoteFile).toHaveBeenCalledWith(
    expect.objectContaining({ url: expect.stringContaining("/cases/99/requests/560/") }),
  ));
});

test("기존 최종 PDF가 있으면 generate 없이 청구서를 연다", async () => {
  const ready = {
    ...base,
    requests: [{
      ...base.requests[0],
      generated: true,
      pdfStale: false,
      generatedDocumentMetadata: { documents: [{ kind: "full", fileName: "full.pdf" }] },
    }],
  };
  const api = jest.mocked(apiRequest);
  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/availability")) {
      return { companies: [{ id: 78, companyName: "테스트 보험사", companyType: "life", ready: true, reason: "" }] } as never;
    }
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    if (path.endsWith("/generate")) throw new Error("generate should not run");
    if (path.endsWith("/faxes")) {
      return { enabled: true, mockMode: true, docs: [{
        company: "테스트 보험사", request: 56, pages: 1, revision: "r1", recipient: "0212345678",
      }], history: [] } as never;
    }
    throw new Error(path);
  });
  jest.mocked(downloadRemoteFile).mockResolvedValue({ uri: "file:///cache/claim.pdf", savedToUserAccessibleLocation: false });
  const ui = renderEditor(ready);
  fireEvent.press(ui.getByRole("button", { name: "청구서 보기" }));
  await waitFor(() => expect(downloadRemoteFile).toHaveBeenCalled());
  const generateCalls = api.mock.calls.filter(([path, init]) =>
    String(path).endsWith("/generate") && (init as { method?: string } | undefined)?.method === "POST",
  );
  expect(generateCalls).toHaveLength(0);
});

test("PDF 생성 실패 시 팩스 발송 플로우를 열지 않는다", async () => {
  const api = jest.mocked(apiRequest);
  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/availability")) {
      return { companies: [{ id: 78, companyName: "테스트 보험사", companyType: "life", ready: true, reason: "" }] } as never;
    }
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    if (path.endsWith("/generate") && options?.method === "POST") {
      throw new Error("생성 실패");
    }
    if (path.endsWith("/faxes")) {
      return { enabled: true, mockMode: true, docs: [{
        company: "테스트 보험사", request: 56, pages: 1, revision: "r1", recipient: "0212345678",
      }], history: [] } as never;
    }
    throw new Error(path);
  });
  const ui = renderEditor({ ...base, id: 12 });
  fireEvent.press(ui.getByRole("button", { name: "팩스 발송" }));
  await waitFor(() => expect(ui.getByText("생성 실패")).toBeTruthy());
  expect(ui.queryByText("팩스 발송 · 모의 테스트")).toBeNull();
});

test("PDF 갱신 후에도 같은 fax open 요청으로 모달이 다시 열리지 않는다", async () => {
  const ready = {
    ...base,
    requests: [{
      ...base.requests[0],
      generated: true,
      pdfStale: false,
      generatedDocumentMetadata: { documents: [{ kind: "full", fileName: "full.pdf" }] },
    }],
  };
  const api = jest.mocked(apiRequest);
  let faxRevision = "r1";
  api.mockImplementation(async (path, options) => {
    if (path.endsWith("/availability")) {
      return { companies: [{ id: 78, companyName: "테스트 보험사", companyType: "life", ready: true, reason: "" }] } as never;
    }
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    if (path === "/api/insurance-claim/cases/12" && options?.method === "PATCH") {
      return { case: ready } as never;
    }
    if (path.endsWith("/generate") && options?.method === "POST") {
      faxRevision = "r2";
      return { case: { ...ready, requests: [{ ...ready.requests[0], generatedDocumentMetadata: { documents: [{ kind: "full", fileName: "full-v2.pdf" }] } }] } } as never;
    }
    if (path.endsWith("/faxes")) {
      return {
        enabled: true,
        mockMode: true,
        docs: [{
          company: "테스트 보험사", request: 56, pages: 1, revision: faxRevision, recipient: "0212345678",
        }],
        history: [],
      } as never;
    }
    throw new Error(path);
  });
  jest.mocked(downloadRemoteFile).mockResolvedValue({ uri: "file:///cache/claim.pdf", savedToUserAccessibleLocation: false });
  const ui = renderEditor(ready);
  fireEvent.press(ui.getByRole("button", { name: "팩스 발송" }));
  await waitFor(() => expect(ui.getByText("팩스 발송 · 모의 테스트")).toBeTruthy());
  fireEvent.press(ui.getAllByRole("button", { name: "취소" }).at(-1)!);
  await waitFor(() => expect(ui.queryByText("팩스 발송 · 모의 테스트")).toBeNull());
  fireEvent.changeText(ui.getAllByDisplayValue("합성 고객")[0], "합성 고객 수정");
  fireEvent.press(ui.getByRole("button", { name: "청구서 보기" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("/api/insurance-claim/cases/12/generate", expect.objectContaining({ method: "POST" })));
  await waitFor(() => expect(ui.queryByText("팩스 발송 · 모의 테스트")).toBeNull());
});

test("미저장 편집 중에도 기존 팩스 발송내역은 계속 볼 수 있다", async () => {
  const ready = {
    ...base,
    requests: [{
      ...base.requests[0],
      generated: true,
      pdfStale: false,
      generatedDocumentMetadata: { documents: [{ kind: "full", fileName: "full.pdf" }] },
    }],
  };
  const api = jest.mocked(apiRequest);
  api.mockImplementation(async (path) => {
    if (path.endsWith("/availability")) {
      return { companies: [{ id: 78, companyName: "테스트 보험사", companyType: "life", ready: true, reason: "" }] } as never;
    }
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    if (path.endsWith("/faxes")) {
      return {
        enabled: true,
        mockMode: true,
        docs: [{
          company: "테스트 보험사", request: 56, pages: 1, revision: "r1", recipient: "0212345678",
        }],
        history: [{
          id: "job-1",
          company: "테스트 보험사",
          request_id: 56,
          status: "SUCCESS",
          sent: 1,
          pages: 1,
          reason: null,
          recipient: "0212345678",
          revision: "r1",
          created_at: "2026-01-01T00:00:00Z",
          completed_at: "2026-01-01T00:01:00Z",
        }],
      } as never;
    }
    throw new Error(path);
  });
  const ui = renderEditor(ready);
  await waitFor(() => expect(ui.getByRole("button", { name: /발송내역/ })).toBeTruthy());
  const nameField = ui.getAllByDisplayValue("합성 고객")[0];
  fireEvent.changeText(nameField, "합성 고객 수정");
  await waitFor(() => expect(ui.getByRole("button", { name: /발송내역/ })).toBeTruthy());
  expect(ui.queryByText("팩스 발송 · 모의 테스트")).toBeNull();
});

test("읽기 전용 청구는 PDF 재생성이 필요할 때 청구서 보기를 막는다", async () => {
  const api = jest.mocked(apiRequest);
  api.mockImplementation(async (path) => {
    if (path.endsWith("/availability")) {
      return { companies: [{ id: 78, companyName: "테스트 보험사", companyType: "life", ready: true, reason: "" }] } as never;
    }
    if (path.endsWith("/signature-status")) return { requests: [] } as never;
    return { case: base } as never;
  });
  const ui = renderEditor({ ...base, editable: false });
  await waitFor(() => expect(ui.getByRole("button", { name: "청구서 보기" })).toBeDisabled());
  expect(ui.getByRole("button", { name: "팩스 발송" })).toBeDisabled();
});