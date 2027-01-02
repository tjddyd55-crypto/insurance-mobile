import { searchCustomers } from "../customers/customerSearchApi";
import {FaxPanel} from "./FaxPanel";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import Pdf from "react-native-pdf";
import * as DocumentPicker from "expo-document-picker";
import { type ReactNode, useRef, useState } from "react";
import { Alert, Image, Pressable, Share, StyleSheet, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { NewsDetailImageViewerModal } from "../../components/NewsDetailImageViewerModal";
import { apiRequest, resolveApiUrl } from "../../api/client";
import { AppText, Button, Card, Inline, Screen, Stack, TextField, controlSize, lightTheme, spacing, useAppTheme } from "../../design-system";
import { KeyboardAwareModal } from "../../design-system/components/KeyboardAwareModal";
import { appendPickedFiles } from "../files/formDataUploadPart";
import { downloadRemoteFile, shareRemoteFile } from "../files/remoteFileSharing";

import { insuranceNewsletterLogo } from "../insurance-contacts/insuranceContactLogo";
import { getInsurerSites } from "../insurer-sites/insurerSitesApi";
import { formatKoreanResidentNumber } from "../../utils/inputFormatters";
import { formatCustomerPhone } from "../customers/customerModel";

import { ClaimAttachmentViewerModal } from "./ClaimAttachmentViewerModal";
import { ClaimPersonCustomerSearchModal } from "./ClaimPersonCustomerSearchModal";
import { claimEditorChoiceLabelStyle, claimEditorChoiceSurface } from "./claimEditorChoiceStyle";
import { claimBirthDate, isMinorInsured, isSameClaimPerson } from "./claimBirthDate";
import { verifyUploadedSignatures, signatureBlockers, resolveClaimStrokeTargets, contractorRemoteSignatureIncomplete, strokesWithoutRole, type PersonTarget, type SignatureStatus, type Signer } from "./claimStrokeTargets";
import { ClaimSignaturePad } from "./ClaimSignaturePad";
import { CustomerAppAttachmentFileRow } from "./CustomerAppAttachmentFileRow";
import type { Attachment, ClaimCase, CommonData, Company, Request } from "./claimCaseApi";

type Review = {
  requestId: number;
  kind: "claim" | "consent";
};
const PERSON_FIELDS = [["name", "이름"], ["ssn", "주민등록번호"], ["phone", "연락처"]] as const;
const ACCIDENT_FIELDS = [["accidentDatetime", "사고일시"], ["accidentPlace", "사고장소"], ["description", "사고경위"]] as const;
const BANK_FIELDS = [["bankName", "은행"], ["accountNumber", "계좌번호"], ["accountHolder", "예금주"]] as const;

function finalPdf(request: Request) {
  if (!request.generated || request.pdfStale) return undefined;
  return request.generatedDocumentMetadata?.documents?.find(document => document.kind === "full" || document.type === "full");
}

function buildFaxDataVersion(
  requests: Request[],
  selectedCompanyIds: number[],
  generationEpoch: number,
) {
  return `${generationEpoch}|${requests
    .filter((request) => selectedCompanyIds.includes(request.insuranceCompanyId))
    .map((request) => {
      const document = finalPdf(request);
      return `${request.id}:${document?.fileName ?? "none"}:${request.generated ? 1 : 0}:${request.pdfStale ? "stale" : "fresh"}`;
    })
    .join("|")}`;
}

export function ClaimCaseEditor({ onCopied, renderHeader, record, token, onClose, onHistory = onClose, customerSummary }: {
  onCopied?: (next: ClaimCase) => void;
  renderHeader?: (handleMenu: (open: () => void) => void) => ReactNode;
  record: ClaimCase; token: string; onClose: () => void; onHistory?: (id: number | null) => void;
  customerSummary?: { name?: string | null; birthDate?: string | null; phone?: string | null };
}) {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [insuredId, setInsuredId] = useState(record.customerId);
  const [linkedInsured, setLinkedInsured] = useState(record.commonData.insured);
  const [pickedId, setContractorId] = useState<number | null | undefined>(record.commonData.contractor?.customerId ?? undefined);
  const [attachmentChanges, setAttachmentChanges] = useState(false);
  const [attachments, setAttachments] = useState(record.attachments);
  const [requests, setRequests] = useState(record.requests);
  const [saveNotice, setSaveNotice] = useState<{ error: boolean; message: string } | null>(null);
  const [fileNotice, setFileNotice] = useState("");
  const [editable, setEditable] = useState(record.editable !== false);
  const [caseId, setCaseId] = useState(record.id);
  const persistedInsured = useRef(record.customerId);
  const caseIdRef = useRef(record.id);
  const creationRef = useRef<Promise<number> | null>(null);
  const path = `/api/insurance-claim/cases/${caseId}`;
  const [data, setData] = useState(record.commonData);
  const customer = insuredId === record.customerId ? customerSummary ?? record.commonData.insured : data.insured;
  const [savedData, setSavedData] = useState(record.commonData);
  const [selected, setSelected] = useState(() => record.requests.map((item) => item.insuranceCompanyId));
  const [persistedCompanies, setPersistedCompanies] = useState(selected);
  const [saved, setSaved] = useState(Boolean(record.id));
  const [drawing, setDrawing] = useState(false);
  const [remoteRoles, setRemoteRoles] = useState<Record<string, boolean>>({});
  const [appAttachmentPicker, setAppAttachmentPicker] = useState(false);
  const [appAttachmentIds, setAppAttachmentIds] = useState<number[]>([]);
  const [strokes, setStrokes] = useState<Record<string, { png: string; person: Signer; targets: PersonTarget[]; data: CommonData; companies: number[] }>>({});
  const [canvasVersions, setCanvasVersions] = useState<Record<string, number>>({});
  const preparedStrokes = useRef(new Map<string, { png: string; person: Signer; targets: PersonTarget[] }>());
  const [rewriting, setRewriting] = useState<string[]>([]);
  const companies = useQuery({
    queryKey: ["claim-company-availability"],
    queryFn: () => apiRequest<{ companies: Company[] }>("/api/insurance-claim/companies/availability", { token }),
  });
  const lifeLogos = useQuery({ queryKey: ["insurer-sites", "life"], queryFn: () => getInsurerSites(token, "life"), staleTime: 120_000 });
  const generalLogos = useQuery({ queryKey: ["insurer-sites", "non_life"], queryFn: () => getInsurerSites(token, "non_life"), staleTime: 120_000 });
  const [companyType, setCompanyType] = useState<"life" | "non_life" | null>(null);
  const [expandedTypes, setExpandedTypes] = useState<Set<string>>(new Set());
  const [savedVisuals, setSavedVisuals] = useState<Record<string, { png: string; revision: string }>>({});
  const availableCompanies = companies.data?.companies ?? [];
  const selectedNames = selected.map(id => availableCompanies.find(company => company.id === id)?.companyName ??
    record.requests.find(request => request.insuranceCompanyId === id)?.companyName).filter(Boolean);
  const activeCompanyType = companyType ?? ((availableCompanies.find(company => selected.includes(company.id)) ?? availableCompanies[0])?.companyType === "life" ? "life" : "non_life");
  const scopedCompanies = availableCompanies.filter(company =>
    activeCompanyType === "life" ? company.companyType === "life" : company.companyType !== "life");
  const visibleCompanies = scopedCompanies.filter((company, index) =>
    expandedTypes.has(activeCompanyType) || index < 10 || selected.includes(company.id));
  const [failedLogos, setFailedLogos] = useState<string[]>([]);
  const identityChanged = data.insured.name.trim() !== linkedInsured.name.trim() ||
    (data.insured.ssn ?? "").replace(/\D/g, "") !== (linkedInsured.ssn ?? "").replace(/\D/g, "");
  const ensureCasePath = async () => {
    if (insuredId !== record.customerId && identityChanged) {
      throw new Error("피보험자 정보가 변경되었습니다. 교체를 되돌린 뒤 계약자를 다시 검색해 주세요.");
    }
    if (!caseIdRef.current) {
      creationRef.current ??= apiRequest<{ case: ClaimCase }>("/api/insurance-claim/cases", {
        token, method: "POST", body: JSON.stringify({ customerId: insuredId, entryType: "new" }),
      }).then(({ case: created }) => {
        if (!created.id) throw new Error("임시 청구 건을 만들지 못했습니다.");
        persistedInsured.current = insuredId;
        caseIdRef.current = created.id;
        setCaseId(created.id);
        return created.id;
      }).finally(() => { creationRef.current = null; });
      await creationRef.current;
    }
    return `/api/insurance-claim/cases/${caseIdRef.current}`;
  };
  const readSignatures = async (currentPath: string) => {
    const status = await apiRequest<{ requests: SignatureStatus[] }>(`${currentPath}/signature-status`, { token });
    queryClient.setQueryData(["claim-signature-status", caseIdRef.current], status);
    return status;
  };
  const save = useMutation({
    mutationFn: async (mode: boolean | "attachments" = false) => {
      const includeSignatures = mode === true;
      const savePath = await ensureCasePath();
      if (persistedInsured.current !== insuredId) {
        const moved = await apiRequest<{ case: ClaimCase }>(`${savePath}/insured`, {
          token, method: "PATCH", body: JSON.stringify({
            insuredCustomerId: insuredId, expectedCustomerId: persistedInsured.current, commonData: data,
          }),
        });
        if (Number(moved.case.customerId) !== insuredId) throw new Error("피보험자를 확인할 수 없습니다. 청구를 다시 열어 주세요.");
        persistedInsured.current = insuredId;
        void queryClient.invalidateQueries({ queryKey: ["insurance-claim-cases"] });
      }
      const original = persistedCompanies;
      if (mode !== "attachments" && (original.length !== selected.length || original.some((id) => !selected.includes(id)))) {
        await apiRequest(`${savePath}/companies`, { token, method: "PUT", body: JSON.stringify({ companyIds: selected }) });
        setPersistedCompanies(selected);
      }
      const result = await apiRequest<{ case: ClaimCase }>(savePath, { token, method: "PATCH", body: JSON.stringify({ commonData: data, attachments }) });
      if (includeSignatures && Object.keys(strokes).length) {
        const latest = await apiRequest<{ requests: SignatureStatus[] }>(`${savePath}/signature-status`, { token });
        const uploads = Object.values(strokes).map(stroke => {
          const { person, targets } = stroke;
          if (stroke.data !== data || stroke.companies !== selected) {
            throw new Error("청구 정보가 변경되었습니다. 서명을 다시 작성해 주세요.");
          }
          const previous = preparedStrokes.current.get(person.personKey);
          const resolved = resolveClaimStrokeTargets(
            previous?.png === stroke.png ? previous.person : person,
            previous?.png === stroke.png ? previous.targets : targets,
            latest.requests,
          );
          const prepared = { png: stroke.png, ...resolved };
          preparedStrokes.current.set(person.personKey, prepared);
          return prepared;
        });
        const unifiedGuardianLocal = isMinorInsured(data.insured) && data.guardianMode !== "custom"
          && Boolean(data.guardianConfirmedAsContractor) && data.contractorMode === "different"
          && !isSameClaimPerson(data.contractor, data.insured);
        for (const { person, targets, png } of uploads) {
          for (const target of targets) {
            try {
              const unifiedGuardianConsent = person.role === "contractor" && (
                unifiedGuardianLocal || latest.requests.some(row => row.requestId === target.requestId &&
                  row.requiredSigners.some(signer => signer.unifiedWithRole === "contractor")));
              await uploadSignature(savePath, token, person, target, png, unifiedGuardianConsent);
            } catch (error) {
              throw new Error(`${person.label} 서명을 저장하지 못했습니다. 청구 기본 정보와 입력한 서명이 유지됩니다. 저장을 다시 눌러 주세요. ${error instanceof Error ? error.message : ""}`.trim());
            }
          }
        }
        const verified = await readSignatures(savePath);
        verifyUploadedSignatures(verified.requests, uploads);
        setSavedVisuals(previous => ({
          ...previous,
          ...Object.fromEntries(uploads.map(({ person, targets, png }) => [
            person.personKey, { png, revision: targets[0]?.revision ?? "" },
          ])),
        }));
        preparedStrokes.current.clear();
        setStrokes({});
        setRewriting([]);
      }
      setRequests(includeSignatures && Object.keys(strokes).length
        ? result.case.requests.map(request => request.generated ? { ...request, pdfStale: true } : request)
        : result.case.requests);
      setEditable(result.case.editable !== false);
      setSavedData(data);
      return savePath;
    },
    onMutate: () => { setSaveNotice(null); setFileNotice(""); },
    onSuccess: (_, mode) => {
      setSaved(mode !== "attachments" || (persistedCompanies.length === selected.length && selected.every(id => persistedCompanies.includes(id))));
      setAttachmentChanges(false);
      void queryClient.invalidateQueries({ queryKey: ["claim-signature-status", caseIdRef.current] });
    },
  });
  const saveManually = (includeSignatures: boolean, afterSave?: () => void) => save.mutate(includeSignatures, {
    onSuccess: () => {
      if (afterSave) afterSave();
      else setSaveNotice({ error: false, message: "청구 정보를 저장했습니다." });
    },
    onError: error => setSaveNotice({ error: true, message: error.message }),
  });
  const signatures = useQuery({
    queryKey: ["claim-signature-status", caseId],
    enabled: Boolean(caseId),
    queryFn: () => apiRequest<{ requests: SignatureStatus[] }>(`${path}/signature-status`, { token }),
  });
  const prepareSignature = useMutation({
    mutationFn: async (person: Signer) => {
      const currentPath = saved && caseId ? path : await save.mutateAsync(false);
      const status = await readSignatures(currentPath);
      const eligible = status.requests.flatMap(row => {
        if (row.locked || !row.documentsReady || !row.documentRevision) return [];
        return row.requiredSigners.filter(signer => signer.role === person.role &&
          signer.personName.trim() === person.personName.trim() && Boolean(signer.personKey) && !signer.missingSigner)
          .map(signer => ({ signer, requestId: row.requestId }));
      });
      const signerKeys = new Set(eligible.map(({ signer }) => signer.personKey));
      if (!person.targets.length && signerKeys.size > 1) {
        throw new Error("보험회사별 서명 대상자가 다릅니다. 저장된 서명 대상자를 다시 선택해 주세요.");
      }
      const signerKey = person.targets.length ? person.personKey : eligible[0]?.signer.personKey;
      const matches = eligible.filter(item => item.signer.personKey === signerKey);
      if (!signerKey || !matches.length) throw new Error("보험회사 양식과 서명 대상자 정보를 확인해 주세요.");
      const requestIds = matches.filter(item => {
        if (item.signer.state !== "signed") return true;
        if (person.role !== "contractor") return false;
        const row = status.requests.find(request => request.requestId === item.requestId);
        return row?.requiredSigners.some(signer =>
          signer.unifiedWithRole === "contractor" && (signer.state !== "signed" || signer.missingSigner)) ?? false;
      }).map(item => item.requestId);
      if (!requestIds.length) throw new Error("서명이 필요한 보험회사가 없습니다.");
      const result = await apiRequest<{ url: string }>(`${currentPath}/sign-links`, {
        token, method: "POST", body: JSON.stringify({ role: person.role, requestIds }),
      });
      const url = new URL(result.url, resolveApiUrl("/"));
      if (url.protocol !== "https:" || !/^\/claim-sign\/[\w-]+$/.test(url.pathname)) {
        throw new Error("유효한 서명 링크를 받지 못했습니다.");
      }
      await Share.share({ message: url.href });
    },
  });
  const minorInsured = isMinorInsured(data.insured);
  const guardianUnifiedFromApi = (signatures.data?.requests ?? []).some(row =>
    row.requiredSigners.some(signer => signer.unifiedWithRole === "contractor"));
  const guardianUnifiedLocal = minorInsured && data.guardianMode !== "custom" && Boolean(data.guardianConfirmedAsContractor)
    && data.contractorMode === "different" && !isSameClaimPerson(data.contractor, data.insured);
  const hideGuardianSignaturePad = guardianUnifiedFromApi || guardianUnifiedLocal;
  const contractorSignLabel = hideGuardianSignaturePad && data.contractorMode === "different"
    ? "계약자·법정대리인" : "계약자";
  const guardianPerson = data.guardian ?? { name: "", ssn: "", phone: "", relationToInsured: "", customerId: null };
  const configured = [
    { role: "insured", label: "피보험자", person: data.insured },
    ...(data.contractorMode === "different" ? [{ role: "contractor", label: contractorSignLabel, person: data.contractor }] : []),
    ...(minorInsured && data.guardianMode === "custom"
      ? [{ role: "guardian", label: "법정대리인", person: guardianPerson }] : []),
    ...(data.beneficiaryMode === "custom" ? [{ role: "beneficiary", label: "수익자", person: data.beneficiary }] : []),
  ];
  const grouped = new Map<string, Signer>();
  {
    for (const row of signatures.data?.requests ?? []) {
      if (!row.documentsReady || !row.documentRevision || row.locked) continue;
      for (const signer of row.requiredSigners) {
        if (!signer.personKey || signer.missingSigner || !signer.personName) continue;
        if (signer.role === "guardian" && hideGuardianSignaturePad) continue;
        if (["insured", "contractor", "beneficiary", "guardian"].includes(signer.role) &&
          !configured.some(item => item.role === signer.role)) continue;
        const person = grouped.get(signer.personKey) ?? { ...signer, personKey: signer.personKey, targets: [] };
        person.targets.push({ requestId: row.requestId, revision: row.documentRevision, state: signer.state });
        grouped.set(signer.personKey, person);
      }
    }
  }
  const signers = [...configured.flatMap(({ role, label, person }) => {
    const previous = role === "guardian"
      ? (savedData.guardian ?? { name: "", ssn: "", phone: "" })
      : savedData[role as "insured" | "contractor" | "beneficiary"];
    const samePerson = person.name === previous.name && person.ssn === previous.ssn && person.phone === previous.phone;
    const matches = samePerson ? [...grouped.values()].filter(signer => signer.role === role) : [];
    return matches.length ? matches.map(signer => ({ ...signer, label })) : [{
      role, label, personName: person.name,
      personKey: JSON.stringify([role, person.name, person.ssn, person.phone]), targets: [],
    }];
  }), ...[...grouped.values()].filter(signer => {
    if (["insured", "contractor", "beneficiary"].includes(signer.role)) return false;
    if (signer.role === "guardian" && hideGuardianSignaturePad) return false;
    if (signer.role === "guardian" && configured.some(item => item.role === "guardian")) return false;
    return true;
  })];
  const [finalPreview, setFinalPreview] = useState<Request | null>(null);
  const [claimPdfChooser, setClaimPdfChooser] = useState(false);
  const [attachmentViewerIndex, setAttachmentViewerIndex] = useState<number | null>(null);
  const [faxOpenTick, setFaxOpenTick] = useState(0);
  const [consumedFaxOpenTick, setConsumedFaxOpenTick] = useState(0);
  const [pdfGenerationEpoch, setPdfGenerationEpoch] = useState(0);
  const [personSearch, setPersonSearch] = useState<
    null | { kind: "person"; related?: boolean; key: "contractor" | "beneficiary" | "guardian" } | { kind: "notify" }
  >(null);
  const [review, setReview] = useState<Review | null>(null);
  const [localPdf, setLocalPdf] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState(false);
  const closePdf = () => {
    if (localPdf) {
      const file = new File(localPdf);
      if (file.exists) file.delete();
    }
    setLocalPdf(null);
    setFinalPreview(null);
  };
  const openLocalPdf = useMutation({
    mutationFn: ({ url, nextReview, finalRequest }: { url: string; nextReview?: Review; finalRequest?: Request }) =>
      downloadRemoteFile({
        url: resolveApiUrl(url), fileName: "claim-review.pdf", mimeType: "application/pdf",
        headers: { Authorization: `Bearer ${token}` },
      }).then((result) => ({ uri: result.uri, nextReview, finalRequest })),
    onMutate: () => { setFileNotice(""); setSaveNotice(null); },
    onSuccess: (result) => {
      closePdf();
      setPdfError(false);
        setReview(result.nextReview ?? null);
      setFinalPreview(result.finalRequest ?? null);
      setLocalPdf(result.uri);
    },
    onError: () => setFileNotice("PDF를 불러오지 못했습니다. 변경된 청구는 최신 PDF를 먼저 생성해 주세요."),
  });
  const pickFiles = useMutation({
    mutationFn: async (source: "files" | "camera" | "gallery") => {
      if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        throw new Error("카메라 권한을 허용해 주세요.");
      }
      const body = new FormData();
      const pickedFiles: { uri: string; name: string; type: string }[] = [];
      if (source === "files") {
        const picked = await DocumentPicker.getDocumentAsync({
          type: "application/pdf", multiple: true, copyToCacheDirectory: true,
        });
        if (picked.canceled) return null;
        picked.assets.forEach((file) => pickedFiles.push({
          uri: file.uri, name: file.name, type: file.mimeType ?? "application/octet-stream",
        }));
      } else {
        const picked = source === "camera"
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"] })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true });
        if (picked.canceled) return null;
        picked.assets.forEach((file, index) => pickedFiles.push({
          uri: file.uri,
          name: file.fileName ?? `photo-${index + 1}.jpg`,
          type: file.mimeType ?? "image/jpeg",
        }));
      }
      appendPickedFiles(body, "files", pickedFiles);
      const currentPath = !saved || attachmentChanges ? await save.mutateAsync("attachments") : await ensureCasePath();
      return apiRequest<{ case: ClaimCase }>(`${currentPath}/attachments`, {
        token,
        method: "POST",
        headers: { "X-ONEFC-Filename-Encoding": "uri-component" },
        body,
      });
    },
    onSuccess: (result) => { if (result) { setAttachments(result.case.attachments); setRequests(result.case.requests); } },
  });
  const appFiles = useQuery({
    queryKey: ["insurance-claim-app-requests", token, insuredId],
    enabled: Boolean(insuredId && appAttachmentPicker),
    queryFn: () => apiRequest<{ requests: { id: number; title: string | null; submittedAt: string | null; files: { id: number; fileName: string; contentType: string }[] }[] }>(
      `/api/insurance-claim/customers/${insuredId}/app-requests`, { token },
    ),
  });
  const importFile = useMutation({
    mutationFn: async (fileIds: number[]) => {
      const currentPath = !saved || attachmentChanges ? await save.mutateAsync("attachments") : await ensureCasePath();
      return apiRequest<{ case: ClaimCase; added: number; skipped: { fileId: number; reason: string }[] }>(`${currentPath}/attachments/import-app`, {
        token, method: "POST", body: JSON.stringify({ fileIds: [...new Set(fileIds)] }),
      });
    },
    onSuccess: (result) => {
      setAttachments(result.case.attachments);
      setRequests(result.case.requests);
      setAppAttachmentIds([]);
      setAppAttachmentPicker(false);
      setFileNotice(`고객앱 파일 ${result.added}개 추가${result.skipped.length ? `, 중복 또는 접근 불가 ${result.skipped.length}개 제외` : ""}`);
    },
  });
  const generate = useMutation({
    mutationFn: async (includeSignatures: boolean) => {
      const currentPath = saved && !includeSignatures ? path : await save.mutateAsync(includeSignatures);
      const status = await readSignatures(currentPath);
      const issues = signatureBlockers(status.requests, requests);
      if (issues) throw new Error(issues);
      return apiRequest<{ case: ClaimCase }>(`${currentPath}/generate`, { token, method: "POST", body: "{}", timeoutMs: 120_000 });
    },
    onMutate: () => { setSaveNotice(null); setFileNotice(""); },
    onSuccess: (result) => {
      setRequests(result.case.requests);
      setEditable(result.case.editable !== false);
      setPdfGenerationEpoch((epoch) => epoch + 1);
      const complete = selected.every(companyId => result.case.requests.some(request =>
        request.insuranceCompanyId === companyId && finalPdf(request)));
      setSaveNotice(complete
        ? { error: false, message: "보험회사별 청구 PDF를 생성했습니다." }
        : { error: true, message: "일부 보험회사의 최종 PDF를 확인할 수 없습니다." });
    },
    onError: error => setSaveNotice({ error: true, message: error.message }),
  });
  const needsPdfRegeneration = () => {
    if (Object.keys(strokes).length > 0) return true;
    if (!saved || attachmentChanges) return true;
    if (selected.some((companyId) => {
      const request = requests.find((item) => item.insuranceCompanyId === companyId);
      return !request || !finalPdf(request);
    })) return true;
    return requests.some((request) =>
      selected.includes(request.insuranceCompanyId) && request.pdfStale);
  };
  const ensureClaimPdf = async () => {
    if (!editable && needsPdfRegeneration()) {
      throw new Error("편집할 수 없는 청구입니다. 최신 PDF를 다시 생성할 수 없습니다.");
    }
    const includeSignatures = Object.keys(strokes).length > 0;
    if (needsPdfRegeneration()) {
      const result = await generate.mutateAsync(includeSignatures);
      if (!selected.every((companyId) => result.case.requests.some((request) =>
        request.insuranceCompanyId === companyId && finalPdf(request)))) {
        throw new Error("일부 보험회사의 최종 PDF를 만들지 못했습니다.");
      }
      return result.case.requests;
    }
    return requests;
  };
  const selectedClaimRequests = (source: Request[]) =>
    source.filter((item) => selected.includes(item.insuranceCompanyId) && finalPdf(item));
  const viewClaimPdf = useMutation({
    mutationFn: async () => {
      const latest = await ensureClaimPdf();
      const viewable = selectedClaimRequests(latest);
      if (!viewable.length) throw new Error("열 수 있는 청구서 PDF가 없습니다.");
      return viewable;
    },
    onMutate: () => { setSaveNotice(null); setFileNotice(""); },
    onSuccess: (viewable) => {
      const casePath = `/api/insurance-claim/cases/${caseIdRef.current}`;
      if (viewable.length === 1) {
        const item = viewable[0];
        openLocalPdf.mutate({
          finalRequest: item,
          url: `${casePath}/requests/${item.id}/documents/full?disposition=inline`,
        });
        return;
      }
      setClaimPdfChooser(true);
    },
    onError: (error) => setSaveNotice({ error: true, message: error instanceof Error ? error.message : "청구서를 열지 못했습니다." }),
  });
  const openFaxFlow = useMutation({
    mutationFn: () => ensureClaimPdf(),
    onMutate: () => { setSaveNotice(null); setFileNotice(""); },
    onSuccess: () => {
      setFaxOpenTick((tick) => tick + 1);
    },
    onError: (error) => setSaveNotice({ error: true, message: error instanceof Error ? error.message : "팩스 발송 준비에 실패했습니다." }),
  });
  const transfer = useMutation({
    mutationFn: async ({ request, share }: { request: Request; share: boolean }) => {
      const document = finalPdf(request);
      if (!document) throw new Error("최종 PDF를 다시 생성해 주세요.");
      const file = {
        url: resolveApiUrl(`${path}/requests/${request.id}/documents/full?disposition=attachment`),
        fileName: document.fileName ?? `${request.companyName ?? "보험회사"}_청구서.pdf`,
        preserveFileName: true,
        mimeType: "application/pdf",
        headers: { Authorization: `Bearer ${token}` },
      };
      if (share) await shareRemoteFile(file);
      else await downloadRemoteFile(file, { saveToUserAccessibleLocation: true });
    },
    onMutate: () => { setFileNotice(""); setSaveNotice(null); },
    onSuccess: () => setFileNotice("PDF 파일을 준비했습니다."),
    onError: error => setFileNotice(error.message),
  });
  const [imageUri, setImageUri] = useState<string | null>(null);
  const imagePreview = useMutation({
    mutationFn: (file: { fileName: string; contentType: string; url: string }) => downloadRemoteFile({
      url: resolveApiUrl(file.url),
      fileName: file.fileName,
      mimeType: file.contentType,
      headers: { Authorization: `Bearer ${token}` },
    }),
    onSuccess: (result) => setImageUri(result.uri),
  });
  const closeImage = () => {
    if (imageUri) {
      const file = new File(imageUri);
      if (file.exists) file.delete();
    }
    setImageUri(null);
  };
  const faxDataVersion = buildFaxDataVersion(requests, selected, pdfGenerationEpoch);
  const faxScopedRequests = selectedClaimRequests(requests);
  const faxRequestIds = faxScopedRequests.map((item) => item.id);
  const showFaxPanel = Boolean(caseId && (faxOpenTick > 0 || faxRequestIds.length > 0));
  const canViewClaimPdf = Boolean(selected.length && (!needsPdfRegeneration() || editable));
  const canOpenFax = Boolean(selected.length && editable);
  const copy = useMutation({
    mutationFn: (target: number) => apiRequest<{ case: ClaimCase }>(path + "/copy-insured", {
      token, method: "POST", body: JSON.stringify({
        companyIds: selected, insuredCustomerId: target, expectedCustomerId: persistedInsured.current,
        commonData: {
          ...data,
          insured: { ...data.contractor, customerId: target },
          contractor: { ...data.insured, customerId: insuredId },
          guardianMode: "contractor",
          guardianConfirmedAsContractor: false,
          guardian: null,
        },
      }),
    }),
    onSuccess: result => {
      void queryClient.invalidateQueries({ queryKey: ["insurance-claim-cases"] });
      onCopied?.(result.case);
    },
    onError: () => Alert.alert("새 청구 저장 실패", "고객 정보와 첨부 상태를 확인해 주세요."),
    retry: false,
  });
  const busy = copy.isPending || openLocalPdf.isPending || imagePreview.isPending || prepareSignature.isPending || save.isPending
    || pickFiles.isPending || importFile.isPending || generate.isPending || transfer.isPending
    || viewClaimPdf.isPending || openFaxFlow.isPending;
  const saveFromEditor = (afterSave?: () => void) => {
    if (!Object.keys(strokes).length) { saveManually(false, afterSave); return; }
    Alert.alert("청구 정보 및 서명 저장", "서명자가 청구서와 개인정보 동의서를 확인하고 동의한 경우에만 저장해 주세요.", [
      { text: "취소", style: "cancel" },
      { text: "동의 및 저장", onPress: () => saveManually(true, afterSave) },
    ], { cancelable: true });
  };
  const closeEditor = (destination = onClose) => {
    if (busy || drawing) return;
    if (Object.keys(strokes).length || (!saved && (data !== record.commonData || selected.length || attachmentChanges))) {
      Alert.alert("청구 작성 종료", "저장하지 않은 변경사항이 있습니다.", [
        { text: "취소", style: "cancel" },
        { text: "그냥 나가기", style: "destructive", onPress: destination },
        { text: "저장하고 나가기", onPress: () => saveFromEditor(destination) },
      ], { cancelable: true });
      return;
    }
    destination();
  };
  const changeAttachments = (items: Attachment[]) => {
    setSaveNotice(null);
    setAttachments(items);
    setAttachmentChanges(true);
    setSaved(false);
  };
  const clearGuardianPendingStrokes = () => {
    setStrokes((previous) => {
      const next = strokesWithoutRole(previous, "guardian");
      if (Object.keys(next).length === Object.keys(previous).length) return previous;
      const guardianKeys = Object.keys(previous).filter((key) => !(key in next));
      guardianKeys.forEach((key) => preparedStrokes.current.delete(key));
      setRewriting((rewriting) => rewriting.filter((key) => !guardianKeys.includes(key)));
      setCanvasVersions((versions) =>
        Object.fromEntries(Object.entries(versions).filter(([key]) => !guardianKeys.includes(key))));
      return next;
    });
  };
  const update = (patch: Partial<CommonData>) => {
    setSaveNotice(null);
    setSaved(false);
    if (patch.guardian !== undefined || patch.guardianMode !== undefined || patch.guardianConfirmedAsContractor !== undefined) {
      clearGuardianPendingStrokes();
    }
    setData((current) => {
      const next = { ...current, ...patch };
      if (patch.insured) next.insured = { ...current.insured, ...patch.insured };
      const contractorChanged = patch.contractorMode !== undefined || patch.contractor !== undefined;
      if (contractorChanged) next.guardianConfirmedAsContractor = false;
      if (patch.insured) {
        const prevName = current.insured.name?.trim() ?? "";
        const prevSsn = (current.insured.ssn ?? "").replace(/\D/g, "");
        const nextName = next.insured.name?.trim() ?? "";
        const nextSsn = (next.insured.ssn ?? "").replace(/\D/g, "");
        if (nextName !== prevName || nextSsn !== prevSsn) next.guardianConfirmedAsContractor = false;
        if (patch.insured.ssn !== undefined) {
          next.insured.birthDate = claimBirthDate({ ssn: next.insured.ssn });
        }
      }
      return next;
    });
  };
  const legacy = useQuery({
    queryKey: ["claim-contractor-match", token, record.id, record.commonData.contractor?.name],
    enabled: Boolean(record.id && pickedId === undefined && data.contractorMode === "different" &&
      data.contractor.name?.trim() && data.contractor.ssn?.replace(/\D/g, "").length === 13),
    queryFn: async () => {
      const name = data.contractor.name.trim();
      const matches = (await searchCustomers(token, name, { limit: 30 })).filter(c =>
        c.name?.trim() === name && c.ssn?.replace(/\D/g, "") === data.contractor.ssn.replace(/\D/g, ""));
      return matches.length === 1 ? matches[0].id : null;
    },
    gcTime: 0, retry: false,
  });
  const contractorId = pickedId === undefined ? legacy.data : pickedId;
  const copyOnly = Boolean(caseId && ((record.status && record.status !== "draft") ||
    requests.some(r => r.generated) || signatures.data?.requests.some(r =>
      r.locked || r.requiredSigners?.some(s => s.state !== "missing"))));
  const swapReason = Object.keys(strokes).length
    ? "작성 중인 서명을 먼저 확인해 주세요."
    : caseId && (!signatures.isSuccess || signatures.isFetching)
      ? "서명 상태를 확인한 후 교체할 수 있습니다."
    : !data.contractor.name?.trim() || !contractorId
      ? "교체하려면 계약자를 고객 검색에서 선택해 주세요."
      : !data.insured.name?.trim() || !insuredId
        ? "피보험자 정보를 먼저 확인해 주세요."
        : insuredId === contractorId ? "서로 다른 고객을 선택해 주세요." : "";
  const swapPeople = () => {
    if (!editable || busy || drawing || swapReason || creationRef.current ||
        data.contractorMode !== "different" || !contractorId || !insuredId) return;
    if (caseId && persistedInsured.current === insuredId && onCopied) {
      Alert.alert("피보험자와 계약자 교체", copyOnly
        ? "원본을 보존하고 서명과 PDF를 제외한 새 청구로 저장합니다."
        : "기존 청구를 수정하거나 원본을 유지하고 새 청구로 저장할 수 있습니다.", [
        { text: "취소", style: "cancel" },
        ...(!copyOnly ? [{ text: "기존 청구 수정", onPress: switchLocal }] : []),
        { text: "새 청구로 저장", onPress: () => {
          if (attachmentChanges) return Alert.alert("변경한 첨부파일을 먼저 저장해 주세요.");
          copy.mutate(contractorId);
        } },
      ]);
      return;
    }
    if (!copyOnly) switchLocal();
  };
  const switchLocal = () => {
    if (!contractorId || !insuredId) return;
    setSaveNotice(null);
    setSaved(false);
    setRemoteRoles({});
    setRewriting([]);
    setAppAttachmentIds([]);
    setAppAttachmentPicker(false);
    setLinkedInsured(data.contractor);
    setInsuredId(contractorId);
    setContractorId(identityChanged ? null : insuredId);
    setStrokes({});
    preparedStrokes.current.clear();
    setData(current => ({
      ...current,
      insured: { ...current.contractor, customerId: contractorId },
      contractor: { ...current.insured, customerId: insuredId },
      guardianMode: "contractor",
      guardianConfirmedAsContractor: false,
      guardian: null,
    }));
  };
  const person = (
    key: "insured" | "contractor" | "beneficiary",
    title: string,
    options?: { customerSearch?: boolean },
  ) => (
    <Stack gap="sm">
      {key === "insured" && data.contractorMode === "different" ? (
        <Stack gap="xs">
          <Inline justify="space-between" wrap>
            <AppText variant="label">{title}</AppText>
            <Button label="⇅ 계약자와 교체" accessibilityLabel="피보험자와 계약자 교체"
              size="sm" variant="secondary" onPress={swapPeople}
              disabled={!editable || busy || drawing || Boolean(swapReason)} />
          </Inline>
          <AppText variant="caption" color="textSecondary">
            {swapReason || "첨부는 유지되고 청구 이력은 저장 시 피보험자에게 남습니다."}
          </AppText>
        </Stack>
      ) : <AppText variant="label">{title}</AppText>}
      {options?.customerSearch ? (
        <Inline>
          <View style={{ flex: 1 }}><Button
          label="고객 검색"
          variant="secondary"
          size="sm"
          disabled={!editable || busy}
          onPress={() => setPersonSearch({ kind: "person", key: key as "contractor" | "beneficiary" })}
        /></View>
          {key === "contractor" && <View style={{ flex: 1 }}>
            <Button label="연계고객" variant="secondary" size="sm" disabled={!editable || busy || !insuredId}
              onPress={() => setPersonSearch({ kind: "person", key, related: true })} />
          </View>}
        </Inline>
      ) : null}
      {PERSON_FIELDS.map(([field, label]) => (
        <TextField key={field} label={label} value={key !== "beneficiary" && field === "ssn" ? formatKoreanResidentNumber(data[key]?.[field]) :
          key === "insured" && field === "phone" ? formatCustomerPhone(data[key]?.[field] ?? "") : data[key]?.[field] ?? ""}
          secureTextEntry={key === "beneficiary" && field === "ssn"}
          keyboardType={field === "name" ? "default" : "number-pad"}
          editable={editable && !busy}
          onChangeText={(value) => {
            if (key === "contractor" && field !== "phone") setContractorId(null);
            update({ [key]: { ...data[key], ...(key === "contractor" && field !== "phone" ? {customerId: null} : {}), [field]: value } });
          }} />
      ))}
    </Stack>
  );
  const fields = (key: "claimData" | "paymentData", entries: readonly (readonly [string, string])[]) =>
    entries.map(([field, label]) => (
      <TextField key={field} label={label} value={data[key][field] ?? ""}
        editable={editable && !busy}
        onChangeText={(value) => update({ [key]: { ...data[key], [field]: value } })} />
    ));

  const pdfViewer = localPdf ? (
      <KeyboardAwareModal visible onRequestClose={() => { if (!busy) { closePdf(); setReview(null); } }}>
        <AppText variant="heading">{finalPreview ? `${finalPreview.companyName ?? "보험회사"} 청구서` : review?.kind === "claim" ? "청구서 확인" : review?.kind === "consent" ? "동의서 확인" : "첨부 PDF"}</AppText>
        <Pdf key={localPdf} source={{ uri: localPdf }} style={{ flex: 1 }} trustAllCerts={false}
          onError={() => setPdfError(true)} />
        {pdfError ? <AppText>PDF를 표시하지 못했습니다.</AppText> : null}
        {openLocalPdf.isError ? <AppText>다음 문서를 열지 못했습니다. 다시 시도해 주세요.</AppText> : null}
        {finalPreview ? <Inline wrap justify="center" style={{ alignSelf: "stretch" }}>
          <Button label="저장" variant="secondary" disabled={busy}
            onPress={() => transfer.mutate({ request: finalPreview, share: false })} />
          <Button label="공유" variant="secondary" disabled={busy}
            onPress={() => transfer.mutate({ request: finalPreview, share: true })} />
          {fileNotice ? <AppText>{fileNotice}</AppText> : null}
        </Inline> : null}
        <Button label="닫기" variant="secondary" disabled={busy} onPress={() => { closePdf(); setReview(null); }} />
      </KeyboardAwareModal>
  ) : null;

  return (
    <>
    <KeyboardAwareModal visible animationType="slide" onRequestClose={() => closeEditor()}>
      {imageUri ? <NewsDetailImageViewerModal visible imageUrl={imageUri} onClose={closeImage} /> : null}
      {renderHeader?.(open => closeEditor(() => {
        onClose();
        requestAnimationFrame(open);
      }))}
      <Screen scroll scrollEnabled={!drawing}>
        <Stack gap="sm">
          <ClaimSection>
            <AppText variant="caption">선택 고객</AppText>
            <AppText variant="heading">{customer.name || "고객"}</AppText>
            {customer.birthDate || customer.phone ? <AppText variant="caption">
              {[customer.birthDate?.replace(/-/g, "."), customer.phone && formatCustomerPhone(customer.phone)].filter(Boolean).join(" · ")}
            </AppText> : null}
            <Button label="고객 통합 이력" variant="secondary" disabled={busy} onPress={() => closeEditor(() => onHistory(persistedInsured.current))} />
          </ClaimSection>
          <ClaimSection>
            <AppText variant="label">보험회사 선택</AppText>
            {selected.length ? <AppText variant="caption" color="primary">
              선택 {selected.length}개{selectedNames.length ? ` · ${selectedNames.join(", ")}` : ""}
            </AppText> : null}
            {companies.isPending ? <AppText>보험회사를 불러오는 중…</AppText> : null}
            {companies.isError ? <Button label="보험회사 다시 불러오기" onPress={() => void companies.refetch()} /> : null}
            <Inline gap="none">
              {(["life", "non_life"] as const).map(type => {
                const active = type === activeCompanyType;
                return <Pressable key={type} accessibilityRole="tab" accessibilityState={{ selected: active }}
                  style={[styles.companyTab, { borderBottomColor: active ? theme.colors.primary : theme.colors.border }]}
                  onPress={() => setCompanyType(type)}>
                  <AppText variant="label" color={active ? "primary" : "textSecondary"}>{type === "life" ? "생명보험" : "손해보험"}</AppText>
                </Pressable>;
              })}
            </Inline>
            <View style={styles.companyGrid}>
              {visibleCompanies.map(company => {
                    const logo = insuranceNewsletterLogo(company.companyName, (activeCompanyType === "life" ? lifeLogos : generalLogos).data ?? []);
                    return <View key={company.id} style={styles.companyCell}>
                      <Button label={company.companyName} labelNumberOfLines={2}
                        style={[styles.companyButton, claimEditorChoiceSurface(theme, selected.includes(company.id))]}
                        accessibilityRole="checkbox" accessibilityState={{ checked: selected.includes(company.id), disabled: !company.ready || busy }}
                        leading={logo && !failedLogos.includes(logo) ? <Image source={{ uri: logo }} style={styles.companyLogo} resizeMode="contain"
                          onError={() => setFailedLogos(previous => [...previous, logo])} /> : undefined} variant="secondary"
                        disabled={!editable || !company.ready || busy}
                        onPress={() => {
                          setSaved(false);
                          setSelected((ids) => ids.includes(company.id) ? ids.filter((id) => id !== company.id) : [...ids, company.id]);
                        }} />
                      {!company.ready ? <AppText variant="caption">양식 준비 중</AppText> : null}
                    </View>
              })}
            </View>
            {visibleCompanies.length < scopedCompanies.length ? <Button label="나머지 보험회사 보기"
              size="sm" variant="ghost" onPress={() => setExpandedTypes(previous => new Set([...previous, activeCompanyType]))} /> : null}
            {visibleCompanies.some(company => !company.ready) ? <AppText variant="caption">양식 미설정 회사는 선택할 수 없습니다.</AppText> : null}
          </ClaimSection>
          <ClaimSection>{person("insured", "피보험자")}</ClaimSection>
          <ClaimSection>
            <AppText variant="label">계약자</AppText>
            <ChoiceRows columns={2}>
            {([["same", "피보험자와 동일"], ["different", "직접 입력"]] as const).map(([mode, label]) => (
            <ClaimChoice key={mode} label={label} checked={data.contractorMode === mode}
              disabled={!editable || busy} onPress={() => update({ contractorMode: mode })} />
            ))}
            </ChoiceRows>
            {data.contractorMode === "different" ? person("contractor", "계약자", { customerSearch: true }) : null}
            {minorInsured ? (
            <Stack gap="xs">
              <AppText variant="label">법정대리인 확인</AppText>
              {data.contractorMode === "different" && data.contractor.name.trim()
              && !isSameClaimPerson(data.contractor, data.insured) ? (
                <ClaimChoice
                  label={`계약자(${data.contractor.name.trim()})가 법정대리인임을 확인하며, 계약자·법정대리인 서명을 한 번의 서명으로 진행하는 데 동의합니다.`}
                  checked={Boolean(data.guardianConfirmedAsContractor)}
                  disabled={!editable || busy}
                  onPress={() => update({
                    guardianMode: "contractor",
                    guardianConfirmedAsContractor: !data.guardianConfirmedAsContractor,
                    guardian: null,
                  })}
                />
              ) : (
                <AppText variant="caption" color="textSecondary">
                  미성년 피보험자입니다. 계약자를 &apos;직접 입력&apos;으로 변경해 법정대리인(부모 등)을 선택하거나, 아래에서 법정대리인을 별도 입력해 주세요.
                </AppText>
              )}
              <Button label="법정대리인이 계약자와 다른 경우 별도 입력" size="sm" variant="secondary"
                disabled={!editable || busy}
                onPress={() => update({
                  guardianMode: data.guardianMode === "custom" ? "contractor" : "custom",
                  guardianConfirmedAsContractor: false,
                  guardian: data.guardianMode === "custom" ? null : (data.guardian ?? {
                    name: "", ssn: "", phone: "", relationToInsured: "", customerId: null,
                  }),
                })} />
              {data.guardianMode === "custom" ? (
                <Stack gap="sm">
                  <Inline>
                    <View style={{ flex: 1 }}>
                      <Button label="고객 검색" variant="secondary" size="sm" disabled={!editable || busy}
                        onPress={() => setPersonSearch({ kind: "person", key: "guardian" })} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button label="연계고객" variant="secondary" size="sm" disabled={!editable || busy || !insuredId}
                        onPress={() => setPersonSearch({ kind: "person", key: "guardian", related: true })} />
                    </View>
                  </Inline>
                  <TextField label="이름" value={guardianPerson.name ?? ""} editable={editable && !busy}
                    onChangeText={(value) => update({ guardian: { ...guardianPerson, name: value, customerId: null } })} />
                  <TextField label="주민등록번호" value={formatKoreanResidentNumber(guardianPerson.ssn ?? "")}
                    editable={editable && !busy} keyboardType="number-pad"
                    onChangeText={(value) => update({ guardian: { ...guardianPerson, ssn: value, customerId: null } })} />
                  <TextField label="연락처" value={formatCustomerPhone(guardianPerson.phone ?? "")}
                    editable={editable && !busy} keyboardType="number-pad"
                    onChangeText={(value) => update({ guardian: { ...guardianPerson, phone: value } })} />
                  <TextField label="피보험자와의 관계" value={guardianPerson.relationToInsured ?? ""}
                    editable={editable && !busy}
                    onChangeText={(value) => update({ guardian: { ...guardianPerson, relationToInsured: value } })} />
                </Stack>
              ) : null}
            </Stack>
            ) : null}
            <AppText variant="label">수익자</AppText>
            <ChoiceRows columns={3}>
            {([["insured", "피보험자"], ["contractor", "계약자"], ["custom", "직접 입력"]] as const).map(([mode, label]) => (
            <ClaimChoice key={mode} label={label} checked={data.beneficiaryMode === mode}
              disabled={!editable || busy} onPress={() => update({ beneficiaryMode: mode })} />
            ))}
            </ChoiceRows>
            {data.beneficiaryMode === "custom" ? person("beneficiary", "수익자 직접 입력", { customerSearch: true }) : null}
            <AppText variant="label">보상안내</AppText>
            <ChoiceRows columns={2}>
            {([["insured", "피보험자"], ["contractor", "계약자"], ["planner", "설계사"], ["other", "별도 지정"]] as const).map(([target, label]) => (
            <ClaimChoice key={target} label={label}
              checked={(data.claimData.notifyTarget ?? data.claimData.notify_target ?? "insured") === target}
              disabled={!editable || busy} onPress={() => update({ claimData: { ...data.claimData, notifyTarget: target, notify_target: target } })} />
            ))}
            </ChoiceRows>
            {(data.claimData.notifyTarget ?? data.claimData.notify_target) === "other" ? (
            <Stack gap="sm">
              <Button label="고객 검색" variant="secondary" size="sm" disabled={!editable || busy}
                onPress={() => setPersonSearch({ kind: "notify" })} />
              {fields("claimData", [["notifyName", "안내 대상 이름"], ["notifyPhone", "안내 대상 연락처"]])}
            </Stack>
            ) : null}
          </ClaimSection>
          <ClaimSection>
            <AppText variant="label">사고정보</AppText>
            <ChoiceRows columns={3}>
            {([["disease", "질병"], ["injury", "상해"], ["traffic", "교통사고"]] as const).map(([value, label]) => (
            <ClaimChoice key={value} label={label} checked={data.claimData.claimType === value}
              disabled={!editable || busy} onPress={() => update({ claimData: { ...data.claimData, claimType: value } })} />
            ))}
            </ChoiceRows>
            {fields("claimData", data.claimData.claimType === "injury" || data.claimData.claimType === "traffic"
            ? ACCIDENT_FIELDS : ACCIDENT_FIELDS.slice(2))}
          </ClaimSection>
          <ClaimSection>
            <AppText variant="label">보험금 수령계좌</AppText>
            <ChoiceRows columns={1}>
            {([["auto_debit", "보험료 자동이체 계좌"], ["normal", "계좌 직접 입력"]] as const).map(([mode, label]) => (
            <ClaimChoice key={mode} label={label}
              checked={(data.paymentData.accountType === "manual" ? "normal" : data.paymentData.accountType ?? "auto_debit") === mode}
              disabled={!editable || busy} onPress={() => update({ paymentData: {
                ...data.paymentData, accountType: mode, ...(mode === "normal" ? { holderMode: "custom" } : {}),
              } })} />
            ))}
            </ChoiceRows>
            {["normal", "manual"].includes(data.paymentData.accountType) ? fields("paymentData", BANK_FIELDS) : null}
          </ClaimSection>
          <ClaimSection>
            {signers.map(person => {
            const signed = person.targets.length > 0 && person.targets.every(target => target.state === "signed");
            const targets = person.targets.filter(target => rewriting.includes(person.personKey) || target.state !== "signed");
            const unavailable = !editable || busy || drawing || !selected.length || !person.personName.trim();
            const isRemote = remoteRoles[person.role] ?? false;
            const visual = savedVisuals[person.personKey];
            const savedPng = signed && !rewriting.includes(person.personKey) &&
              person.targets.some(target => target.revision === visual?.revision) ? visual?.png : undefined;
            const signedPdf = signed ? requests.find(request => finalPdf(request) &&
              person.targets.some(target => target.requestId === request.id)) : undefined;
            const canvasDisabled = !editable || busy || !selected.length || !person.personName.trim() ||
              (signed && !rewriting.includes(person.personKey));
            const unifiedContractorNote = person.role === "contractor" && hideGuardianSignaturePad;
            return (
              <Stack key={person.personKey} gap="xs">
                <AppText variant="heading">{person.label} 서명 · {person.personName || "이름 미입력"}</AppText>
                {unifiedContractorNote ? (
                  <AppText variant="caption" color="textSecondary">
                    확인된 동일인 서명으로 계약자·법정대리인 서명이 함께 적용됩니다.
                  </AppText>
                ) : null}
                <ChoiceRows columns={2}>{[
                  <ClaimChoice key="face" label="대면서명" checked={!isRemote} disabled={busy || drawing}
                    onPress={() => {
                      setRemoteRoles(previous => ({ ...previous, [person.role]: false }));
                    }} />,
                  <ClaimChoice key="remote" label="비대면서명" checked={isRemote} disabled={busy || drawing}
                    onPress={() => setRemoteRoles(previous => ({ ...previous, [person.role]: true }))} />
                ]}</ChoiceRows>
                {isRemote ? <Button label="비대면 서명 링크 공유"
                  disabled={unavailable || (saved && signed && !contractorRemoteSignatureIncomplete(person, signatures.data?.requests))}
                  onPress={() => prepareSignature.mutate(person)} /> : savedPng ? (
                  <Image accessibilityLabel="저장된 서명" source={{ uri: `data:image/png;base64,${savedPng}` }}
                    style={[styles.savedSignature, { backgroundColor: lightTheme.colors.surfaceSubtle, borderRadius: theme.radius.md }]} resizeMode="contain" />
                ) : signed && !rewriting.includes(person.personKey) ? (
                  <Stack gap="xs">
                    <AppText color="success">저장된 서명이 있습니다.</AppText>
                    {signedPdf && saved ? <Button label="서명 포함 PDF 확인" size="sm" variant="secondary" disabled={busy}
                      onPress={() => openLocalPdf.mutate({
                        finalRequest: signedPdf,
                        url: `${path}/requests/${signedPdf.id}/documents/full?disposition=inline`,
                      })} /> : null}
                  </Stack>
                ) : (
                  <ClaimSignaturePad key={JSON.stringify([person.personKey, person.targets.map(target => target.revision), canvasVersions[person.personKey]])}
                    busy={busy} disabled={canvasDisabled} onDrawingChange={setDrawing}
                    onChange={png => { setSaveNotice(null); setStrokes(previous => ({ ...previous, [person.personKey]: { png, person, targets: saved ? targets : [], data, companies: selected } })); }} />
                )}
                {!isRemote ? <Button label="재작성" size="sm" variant="secondary" disabled={unavailable || isRemote || (!signed && !strokes[person.personKey])} onPress={() => {
                    setSaveNotice(null);
                    setStrokes(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== person.personKey)));
                    setRewriting(previous => previous.includes(person.personKey) ? previous : [...previous, person.personKey]);
                    setCanvasVersions(previous => ({ ...previous, [person.personKey]: (previous[person.personKey] ?? 0) + 1 }));
                  }} /> : null}
              </Stack>
            );
            })}
            {caseId && Object.values(remoteRoles).some(Boolean) ? <Button label="서명 상태 새로고침" variant="secondary" disabled={busy || signatures.isFetching}
            onPress={() => void signatures.refetch()} /> : null}
            {!selected.length ? <AppText variant="caption">서명과 PDF 생성을 하려면 사용 가능한 보험회사를 선택해 주세요.</AppText> : null}
            {prepareSignature.isError || signatures.isError ? (
            <AppText color="textSecondary">{prepareSignature.error?.message ?? "서명 상태를 불러오지 못했습니다."}</AppText>
            ) : null}
          </ClaimSection>
          <ClaimSection>
            <AppText variant="label">파일 추가</AppText>
            <Button label="카메라 촬영" variant="secondary" disabled={!editable || busy || drawing} onPress={() => pickFiles.mutate("camera")} />
            <Button label="갤러리 사진 선택" variant="secondary" disabled={!editable || busy || drawing} onPress={() => pickFiles.mutate("gallery")} />
            <Button label="PDF 파일 선택" variant="secondary" disabled={!editable || busy || drawing} onPress={() => pickFiles.mutate("files")} />
            <Button label="고객앱 청구 첨부파일 가져오기" variant="secondary" disabled={!editable || !insuredId || busy || drawing}
            onPress={() => setAppAttachmentPicker(open => !open)} />
            {appAttachmentPicker ? <Card variant="outlined" padding="sm"><Stack gap="sm">
            {appFiles.isPending ? <AppText>고객앱 청구 접수 내역을 불러오는 중…</AppText> : null}
            {appFiles.isError ? <Button label="첨부 목록 다시 불러오기" onPress={() => void appFiles.refetch()} /> : null}
            {appFiles.data && !appFiles.data.requests.some(item => item.files.length) ? <AppText>가져올 첨부파일이 없습니다.</AppText> : null}
            {appFiles.data?.requests.filter(item => item.files.length).map(item => <Stack key={item.id} gap="xs">
              <AppText variant="caption" color="textSecondary">
                {item.title || "고객앱 청구"} · {item.submittedAt?.slice(0, 10) ?? "접수일 없음"}
              </AppText>
              {item.files.map(file => {
                const checked = appAttachmentIds.includes(file.id);
                const alreadyAttached = attachments.some(existing => existing.customerFileId === file.id);
                const url = `/api/insurance-claim/customers/${insuredId}/app-files/${file.id}`;
                return (
                  <CustomerAppAttachmentFileRow key={file.id} file={file} checked={checked} alreadyAttached={alreadyAttached}
                    selectionDisabled={busy}
                    onToggle={() => setAppAttachmentIds(previous => checked ? previous.filter(id => id !== file.id) : [...previous, file.id])}
                    onPreview={() => {
                      if (file.contentType === "application/pdf") openLocalPdf.mutate({ url });
                      else if (file.contentType.startsWith("image/")) imagePreview.mutate({ ...file, url });
                    }} />
                );
              })}
            </Stack>)}
            <Button label={`선택 파일 ${appAttachmentIds.length}개 추가`} disabled={busy || !appAttachmentIds.length}
              loading={importFile.isPending} onPress={() => importFile.mutate(appAttachmentIds)} />
            </Stack></Card> : null}
          </ClaimSection>
          <ClaimSection>
            <Inline align="center" justify="space-between">
              <AppText variant="label">첨부 내역 {attachments.length}개</AppText>
              {attachments.length > 0 ? <Pressable accessibilityRole="button" accessibilityLabel={`첨부파일 전체 삭제 (${attachments.length}개)`} hitSlop={8} disabled={!editable || busy || drawing}
            onPress={() => Alert.alert("첨부파일 전체 삭제", `이 청구에서 첨부파일 ${attachments.length}개를 모두 삭제할까요? 고객앱과 기기의 원본은 유지됩니다.`, [
              { text: "취소", style: "cancel" },
              { text: "전체 삭제", style: "destructive", onPress: () => {
                setAttachmentViewerIndex(null);
                setAppAttachmentIds([]);
                setFileNotice("");
                changeAttachments([]);
              } },
            ], { cancelable: false })}>
                <AppText variant="caption" color="danger">전체 삭제</AppText>
              </Pressable> : null}
            </Inline>
            {pickFiles.isError ? <AppText color="textSecondary">{pickFiles.error.message || "첨부자료를 올리지 못했습니다."}</AppText> : null}
            {attachmentChanges ? <AppText variant="caption">첨부 변경 사항은 다음 저장·첨부 또는 청구서 보기·팩스 발송 시 반영됩니다.</AppText> : null}
            {importFile.isError ? <AppText color="textSecondary">고객 파일을 불러오지 못했습니다.</AppText> : null}
            {attachments.map((file, index) => (
            <View key={file.id} style={[styles.attachmentRow, { borderColor: theme.colors.border }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={file.fileName}
                disabled={busy}
                style={styles.attachmentMain}
                onPress={() => setAttachmentViewerIndex(index)}>
                <AppText numberOfLines={2} style={styles.attachmentName}>{file.fileName}</AppText>
              </Pressable>
              <Button label="제외" size="sm" variant="ghost" disabled={!editable || busy}
                onPress={() => changeAttachments(attachments.filter((item) => item.id !== file.id))} />
            </View>
            ))}
            {attachmentViewerIndex !== null && attachments[attachmentViewerIndex] ? (
              <ClaimAttachmentViewerModal
                visible
                busy={busy}
                file={attachments[attachmentViewerIndex]}
                token={token}
                url={resolveApiUrl(`${path}/attachments/${encodeURIComponent(attachments[attachmentViewerIndex].id)}/file`)}
                actions={{
                  canRotate: editable && !busy,
                  canMoveUp: editable && !busy && attachmentViewerIndex > 0,
                  onRotate: () => {
                    const current = attachments[attachmentViewerIndex];
                    if (!current) return;
                    changeAttachments(attachments.map((item) =>
                      item.id === current.id ? { ...item, rotation: ((item.rotation ?? 0) + 90) % 360 } : item));
                  },
                  onMoveUp: () => {
                    const index = attachmentViewerIndex;
                    if (index <= 0) return;
                    const next = [...attachments];
                    [next[index - 1], next[index]] = [next[index], next[index - 1]];
                    changeAttachments(next);
                    setAttachmentViewerIndex(index - 1);
                  },
                }}
                onClose={() => setAttachmentViewerIndex(null)}
              />
            ) : null}
            {!attachments.length ? <AppText variant="caption">첨부한 파일이 없습니다.</AppText> : null}
          </ClaimSection>
          <ClaimSection>
            <AppText variant="label">최종 PDF</AppText>
            <AppText variant="caption">청구서·동의서·첨부자료를 하나로</AppText>
            <Inline gap="sm" style={styles.finalPdfActions}>
              <Button label="청구서 보기" style={styles.bottomAction} variant="actionEmphasis"
                loading={viewClaimPdf.isPending || generate.isPending}
                disabled={!canViewClaimPdf || busy || drawing}
                onPress={() => viewClaimPdf.mutate()} />
              <Button label="팩스 발송" style={styles.bottomAction} variant="secondary"
                loading={openFaxFlow.isPending || generate.isPending}
                disabled={!canOpenFax || busy || drawing}
                onPress={() => openFaxFlow.mutate()} />
            </Inline>
            {showFaxPanel ? <FaxPanel key={`${caseId}-${faxDataVersion}`} id={caseId} token={token} summary
              dataVersion={faxDataVersion}
              requestIds={faxRequestIds}
              openFlowNonce={faxOpenTick}
              consumedOpenFlowNonce={consumedFaxOpenTick}
              onOpenFlowConsumed={(tick) => {
                setConsumedFaxOpenTick((previous) => Math.max(previous, tick));
              }}
              onFlowBlocked={(message) => setSaveNotice({ error: true, message })} /> : null}
            {needsPdfRegeneration() && selected.length
            ? <AppText variant="caption">변경된 서류는 청구서 보기·팩스 발송 시 최신 PDF가 자동 생성됩니다.</AppText> : null}
            {imagePreview.isError ? <AppText color="textSecondary">미리보기를 열지 못했습니다.</AppText> : null}
            {fileNotice ? <AppText>{fileNotice}</AppText> : null}
            {saveNotice ? <AppText color={saveNotice.error ? "danger" : "success"}>{saveNotice.message}</AppText> : null}
          </ClaimSection>
          <Inline gap="sm">
            <Button label="나가기" style={styles.bottomAction} variant="secondary"
              disabled={busy || drawing} onPress={() => closeEditor()} />
            <Button label="저장" variant="actionEmphasis" style={styles.bottomAction} disabled={!editable || busy || drawing}
              loading={save.isPending} onPress={() => saveFromEditor()} />
          </Inline>
        </Stack>
      </Screen>
    </KeyboardAwareModal>
    {claimPdfChooser ? <KeyboardAwareModal visible onRequestClose={() => setClaimPdfChooser(false)}>
      <Screen scroll>
        <Stack gap="sm">
          <AppText variant="heading">청구서 선택</AppText>
          <AppText variant="caption">보험회사별 최종 청구 PDF를 선택해 주세요.</AppText>
          {selectedClaimRequests(requests).map((item) => (
            <Button key={item.id} label={item.companyName ?? "보험회사"} variant="secondary" disabled={busy}
              onPress={() => {
                setClaimPdfChooser(false);
                openLocalPdf.mutate({
                  finalRequest: item,
                  url: `/api/insurance-claim/cases/${caseIdRef.current}/requests/${item.id}/documents/full?disposition=inline`,
                });
              }} />
          ))}
          <Button label="닫기" variant="secondary" onPress={() => setClaimPdfChooser(false)} />
        </Stack>
      </Screen>
    </KeyboardAwareModal> : null}
    <ClaimPersonCustomerSearchModal
      key={personSearch?.kind === "person" && personSearch.related ? String(insuredId) : "search"}
      relatedTo={personSearch?.kind === "person" && personSearch.related ? insuredId : null}
      visible={personSearch !== null}
      token={token}
      disabled={!editable || busy}
      onClose={() => setPersonSearch(null)}
      onSelect={(fill) => {
        if (!personSearch) return;
        if (personSearch.kind === "notify") {
          update({
            claimData: {
              ...data.claimData,
              notifyName: fill.name,
              notifyPhone: fill.phone,
            },
          });
          return;
        }
        if (personSearch.key === "contractor") setContractorId(fill.customerId);
        if (personSearch.key === "guardian") {
          update({
            guardian: {
              customerId: fill.customerId, name: fill.name, ssn: fill.ssn, phone: fill.phone,
              relationToInsured: guardianPerson.relationToInsured,
            },
          });
          return;
        }
        update({
          [personSearch.key]: { customerId: fill.customerId, name: fill.name, ssn: fill.ssn, phone: fill.phone, birthDate: fill.birthDate },
        });
      }}
    />
    {pdfViewer}
    </>
  );
}

function ClaimSection({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  return <Card variant="filled" style={{ backgroundColor: colors.surface }}>
    <Stack gap="sm">{children}</Stack>
  </Card>;
}

function ChoiceRows({ columns, children }: { columns: number; children: ReactNode[] }) {
  const rows = Array.from({ length: Math.ceil(children.length / columns) }, (_, index) =>
    children.slice(index * columns, (index + 1) * columns));
  return <Stack gap="xs">{rows.map((row, index) => (
    <Inline key={index} gap="xs">
      {row.map((item, column) => <View key={column} style={styles.choiceCell}>{item}</View>)}
    </Inline>
  ))}</Stack>;
}

function ClaimChoice({ label, checked, disabled, onPress }: {
  label: string; checked: boolean; disabled: boolean; onPress: () => void;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.choiceButton, claimEditorChoiceSurface(theme, checked)]}
    >
      <Inline gap="sm" style={styles.choiceInner}>
        <View
          accessible={false}
          style={[styles.choiceDot, {
            borderColor: checked ? theme.colors.primary : theme.colors.textSecondary,
            backgroundColor: checked ? theme.colors.primary : theme.colors.surface,
          }]}
        />
        <AppText
          variant="label"
          style={[claimEditorChoiceLabelStyle(checked), styles.choiceLabel]}
          color={checked ? "text" : "textSecondary"}
        >
          {label}
        </AppText>
      </Inline>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bottomAction: { flex: 1, minHeight: controlSize.md },
  choiceCell: { flex: 1, minWidth: 0 },
  choiceButton: {
    minHeight: controlSize.md,
    paddingHorizontal: spacing.xs,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: spacing.sm,
    borderWidth: 1,
    borderColor: "transparent",
  },
  choiceDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, flexShrink: 0 },
  choiceLabel: { flexShrink: 1, textAlign: "center" },
  choiceInner: { maxWidth: "100%", alignItems: "center", justifyContent: "center" },
  companyTab: { flex: 1, minHeight: controlSize.md, alignItems: "center", justifyContent: "center", borderBottomWidth: spacing.xxs },
  savedSignature: { width: "100%", height: spacing.xxxl * 4 },
  companyGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: spacing.sm },
  companyCell: { width: "49%" },
  companyLogo: { width: 28, height: 25 },
  companyButton: { minHeight: controlSize.lg, paddingHorizontal: spacing.xs },
  finalPdfActions: { alignSelf: "stretch" },
  attachmentRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: spacing.sm,
    paddingLeft: spacing.sm,
    minHeight: controlSize.md,
    gap: spacing.xs,
  },
  attachmentMain: { flex: 1, minWidth: 0, justifyContent: "center", minHeight: controlSize.md },
  attachmentName: { textAlign: "left" },
});


async function uploadSignature(
  path: string,
  token: string,
  person: Signer,
  target: PersonTarget,
  base64: string,
  unifiedGuardianConsent = false,
) {
  const result = await apiRequest<{ ok: boolean }>(`${path}/requests/${target.requestId}/signatures`, {
    token,
    method: "POST",
    timeoutMs: 60_000,
    body: JSON.stringify({
      signaturePngBase64: base64,
      role: person.role,
      method: "in_person",
      documentRevision: target.revision,
      personKey: person.personKey,
      consentConfirmed: "true",
      ...(unifiedGuardianConsent ? { unifiedGuardianConsent: true } : {}),
    }),
  });
  if (!result.ok) throw new Error("서명 저장에 실패했습니다.");
}
