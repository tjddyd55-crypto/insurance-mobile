import { File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import Pdf from "react-native-pdf";
import * as DocumentPicker from "expo-document-picker";
import { useRef, useState } from "react";
import { Image, Share, StyleSheet, View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";

import { NewsDetailImageViewerModal } from "../../components/NewsDetailImageViewerModal";
import { apiRequest, resolveApiUrl } from "../../api/client";
import { AppText, Button, Card, Inline, Screen, Stack, TextField } from "../../design-system";
import { KeyboardAwareModal } from "../../design-system/components/KeyboardAwareModal";
import { downloadRemoteFile, shareRemoteFile } from "../files/remoteFileSharing";

import { ClaimSignaturePad } from "./ClaimSignaturePad";
import type { Attachment, ClaimCase, CommonData, Company, Request } from "./claimCaseApi";

type Review = {
  requestId: number;
  signer: SignatureStatus["requiredSigners"][number];
  kind: "claim" | "consent" | "sign";
};
type SignatureStatus = {
  requestId: number;
  requiredSigners: { role: string; label: string; personName: string; state: "missing" | "signed" | "stale" }[];
};
const PERSON_FIELDS = [["name", "이름"], ["ssn", "주민등록번호"], ["phone", "연락처"]] as const;
const ACCIDENT_FIELDS = [["accidentDatetime", "사고일시"], ["accidentPlace", "사고장소"], ["description", "사고경위"]] as const;
const BANK_FIELDS = [["bankName", "은행"], ["accountNumber", "계좌번호"], ["accountHolder", "예금주"]] as const;

export function ClaimCaseEditor({ record, token, onClose }: {
  record: ClaimCase; token: string; onClose: () => void;
}) {
  const [attachmentChanges, setAttachmentChanges] = useState(false);
  const [attachments, setAttachments] = useState(record.attachments);
  const [requests, setRequests] = useState(record.requests);
  const [fileNotice, setFileNotice] = useState("");
  const [caseId, setCaseId] = useState(record.id);
  const caseIdRef = useRef(record.id);
  const path = `/api/insurance-claim/cases/${caseId}`;
  const [data, setData] = useState(record.commonData);
  const [selected, setSelected] = useState(() => record.requests.map((item) => item.insuranceCompanyId));
  const [persistedCompanies, setPersistedCompanies] = useState(selected);
  const [saved, setSaved] = useState(false);
  const companies = useQuery({
    queryKey: ["claim-company-availability"],
    queryFn: () => apiRequest<{ companies: Company[] }>("/api/insurance-claim/companies/availability", { token }),
  });
  const save = useMutation({
    mutationFn: async () => {
      if (!caseIdRef.current) {
        const result = await apiRequest<{ case: ClaimCase }>("/api/insurance-claim/cases", {
          token, method: "POST", body: JSON.stringify({ customerId: record.customerId, entryType: "new" }),
        });
        caseIdRef.current = result.case.id;
        setCaseId(result.case.id);
      }
      const savePath = `/api/insurance-claim/cases/${caseIdRef.current}`;
      const original = persistedCompanies;
      if (original.length !== selected.length || original.some((id) => !selected.includes(id))) {
        await apiRequest(`${savePath}/companies`, { token, method: "PUT", body: JSON.stringify({ companyIds: selected }) });
        setPersistedCompanies(selected);
      }
      const result = await apiRequest<{ case: ClaimCase }>(savePath, { token, method: "PATCH", body: JSON.stringify({ commonData: data, attachments }) });
      setRequests(result.case.requests);
      if (caseId) await signatures.refetch();
    },
    onSuccess: () => { setSaved(true); setAttachmentChanges(false); },
  });
  const signatures = useQuery({
    queryKey: ["claim-signature-status", caseId],
    enabled: Boolean(caseId),
    queryFn: () => apiRequest<{ requests: SignatureStatus[] }>(`${path}/signature-status`, { token }),
  });
  const signLink = useMutation({
    mutationFn: async (role: string) => {
      const requestIds = signatures.data?.requests.filter((item) =>
        item.requiredSigners.some((signer) => signer.role === role && signer.state !== "signed"),
      ).map((item) => item.requestId);
      if (!requestIds?.length) throw new Error("서명이 필요한 보험회사가 없습니다.");
      const result = await apiRequest<{ url: string }>(`${path}/sign-links`, {
        token, method: "POST", body: JSON.stringify({ role, requestIds }),
      });
      const url = new URL(result.url, resolveApiUrl("/"));
      if (url.protocol !== "https:" || !/^\/claim-sign\/[\w-]+$/.test(url.pathname)) {
        throw new Error("유효한 서명 링크를 받지 못했습니다.");
      }
      await Share.share({ message: url.href });
    },
  });
  const unsignedRoles = new Map<string, string>();
  signatures.data?.requests.forEach((item) => item.requiredSigners.forEach((signer) => {
    if (signer.state !== "signed") unsignedRoles.set(signer.role, signer.label);
  }));
  const [review, setReview] = useState<Review | null>(null);
  const [localPdf, setLocalPdf] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState(false);
  const closePdf = () => {
    if (localPdf) {
      const file = new File(localPdf);
      if (file.exists) file.delete();
    }
    setLocalPdf(null);
  };
  const openLocalPdf = useMutation({
    mutationFn: ({ url, nextReview }: { url: string; nextReview?: Review }) =>
      downloadRemoteFile({
        url: resolveApiUrl(url), fileName: "claim-review.pdf", mimeType: "application/pdf",
        headers: { Authorization: `Bearer ${token}` },
      }).then((result) => ({ uri: result.uri, nextReview })),
    onSuccess: (result) => {
      closePdf();
      setPdfError(false);
        setReview(result.nextReview ?? null);
      setLocalPdf(result.uri);
    },
    onError: () => setFileNotice("PDF를 불러오지 못했습니다."),
  });
  const openReview = (nextReview: Review) => {
    openLocalPdf.mutate({
      url: `${path}/requests/${nextReview.requestId}/preview/${nextReview.kind}`,
      nextReview,
    });
  };
  const saveSignature = useMutation({
    mutationFn: async (base64: string) => {
      if (!review || review.kind !== "sign") throw new Error("서명 대상을 확인해 주세요.");
      await uploadSignature(path, token, review, base64);
    },
    onSuccess: async () => { setReview(null); await signatures.refetch(); },
  });
  const pickFiles = useMutation({
    mutationFn: async (source: "files" | "camera" | "gallery") => {
      if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        throw new Error("카메라 권한을 허용해 주세요.");
      }
      const body = new FormData();
      const append = (uri: string, name: string, type: string) =>
        body.append("files", { uri, name, type } as unknown as Blob);
      if (source === "files") {
        const picked = await DocumentPicker.getDocumentAsync({
          type: ["image/*", "application/pdf"], multiple: true, copyToCacheDirectory: true,
        });
        if (picked.canceled) return null;
        picked.assets.forEach((file) => append(file.uri, file.name, file.mimeType ?? "application/octet-stream"));
      } else {
        const picked = source === "camera"
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"] })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true });
        if (picked.canceled) return null;
        picked.assets.forEach((file, index) => append(file.uri, file.fileName ?? `photo-${index + 1}.jpg`, file.mimeType ?? "image/jpeg"));
      }
      return apiRequest<{ case: ClaimCase }>(`${path}/attachments`, { token, method: "POST", body });
    },
    onSuccess: (result) => { if (result) { setAttachments(result.case.attachments); setSaved(false); } },
  });
  const appFiles = useQuery({
    queryKey: ["insurance-claim-app-requests", record.customerId],
    enabled: Boolean(record.customerId),
    queryFn: () => apiRequest<{ requests: { id: number; title: string | null; files: { id: number; fileName: string }[] }[] }>(
      `/api/insurance-claim/customers/${record.customerId}/app-requests`, { token },
    ),
  });
  const importFile = useMutation({
    mutationFn: (fileId: number) => apiRequest<{ case: ClaimCase }>(`${path}/attachments/import-app`, {
      token, method: "POST", body: JSON.stringify({ fileIds: [fileId] }),
    }),
    onSuccess: (result) => { setAttachments(result.case.attachments); setSaved(false); },
  });
  const generate = useMutation({
    mutationFn: async () => {
      await save.mutateAsync();
      return apiRequest<{ case: ClaimCase }>(`${path}/generate`, { token, method: "POST", body: "{}" });
    },
    onSuccess: (result) => setRequests(result.case.requests),
  });
  const transfer = useMutation({
    mutationFn: async ({ request, kind, share }: { request: Request; kind: "claim" | "consent" | "full"; share: boolean }) => {
      const file = {
        url: resolveApiUrl(`${path}/requests/${request.id}/documents/${kind}?disposition=attachment`),
        fileName: `claim-${request.id}-${kind}.pdf`,
        mimeType: "application/pdf",
        headers: { Authorization: `Bearer ${token}` },
      };
      if (share) await shareRemoteFile(file);
      else await downloadRemoteFile(file, { saveToUserAccessibleLocation: true });
    },
    onMutate: () => setFileNotice(""),
    onSuccess: () => setFileNotice("PDF 파일을 준비했습니다."),
    onError: () => setFileNotice("PDF 파일을 가져오지 못했습니다."),
  });
  const [imageUri, setImageUri] = useState<string | null>(null);
  const imagePreview = useMutation({
    mutationFn: (file: Attachment) => downloadRemoteFile({
      url: resolveApiUrl(`${path}/attachments/${encodeURIComponent(file.id)}/file`),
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
  const busy = openLocalPdf.isPending || saveSignature.isPending || imagePreview.isPending || signLink.isPending || save.isPending || pickFiles.isPending || importFile.isPending || generate.isPending || transfer.isPending;
  const changeAttachments = (items: Attachment[]) => {
    setAttachments(items);
    setAttachmentChanges(true);
    setSaved(false);
  };
  const update = (patch: Partial<CommonData>) => {
    setSaved(false);
    setData((current) => ({ ...current, ...patch }));
  };
  const person = (key: "insured" | "contractor" | "beneficiary", title: string) => (
    <Stack gap="sm">
      <AppText variant="heading">{title}</AppText>
      {PERSON_FIELDS.map(([field, label]) => (
        <TextField key={field} label={label} value={data[key]?.[field] ?? ""}
          secureTextEntry={field === "ssn"} editable={!busy}
          onChangeText={(value) => update({ [key]: { ...data[key], [field]: value } })} />
      ))}
    </Stack>
  );
  const fields = (key: "claimData" | "paymentData", entries: readonly (readonly [string, string])[]) =>
    entries.map(([field, label]) => (
      <TextField key={field} label={label} value={data[key][field] ?? ""}
        editable={!busy}
        onChangeText={(value) => update({ [key]: { ...data[key], [field]: value } })} />
    ));

  if (localPdf) {
    return (
      <KeyboardAwareModal visible onRequestClose={() => { if (!busy) { closePdf(); setReview(null); } }}>
        <AppText variant="heading">{review?.kind === "claim" ? "청구서 확인" : review?.kind === "consent" ? "동의서 확인" : "첨부 PDF"}</AppText>
        <Pdf key={localPdf} source={{ uri: localPdf }} style={{ flex: 1 }} trustAllCerts={false}
          onError={() => setPdfError(true)} />
        {pdfError ? <AppText>PDF를 표시하지 못했습니다.</AppText> : null}
        {openLocalPdf.isError ? <AppText>다음 문서를 열지 못했습니다. 다시 시도해 주세요.</AppText> : null}
        <Button label="닫기" variant="secondary" disabled={busy} onPress={() => { closePdf(); setReview(null); }} />
      </KeyboardAwareModal>
    );
  }

  if (review?.kind === "sign") {
    return (
      <KeyboardAwareModal visible onRequestClose={() => { if (!busy) setReview(null); }}>
        <Screen>
          <ClaimSignaturePad label={`${requests.find((item) => item.id === review.requestId)?.companyName ?? "보험회사"} · ${review.signer.label} ${review.signer.personName}`} busy={busy} onSave={(data) => saveSignature.mutate(data)}
            onClose={() => setReview(null)} />
          {saveSignature.isError ? <AppText>서명을 저장하지 못했습니다. 다시 시도해 주세요.</AppText> : null}
        </Screen>
      </KeyboardAwareModal>
    );
  }

  return (
    <KeyboardAwareModal visible animationType="slide" onRequestClose={() => { if (!busy) onClose(); }}>
      {imageUri ? <NewsDetailImageViewerModal visible imageUrl={imageUri} onClose={closeImage} /> : null}
      <Screen scroll>
        <Stack gap="md">
          <Inline justify="space-between">
            <AppText variant="heading">보험금 청구</AppText>
            <Button label="닫기" variant="secondary" disabled={busy} onPress={onClose} />
          </Inline>
          <Card variant="outlined">
            <Stack gap="sm">
              <AppText variant="heading">보험회사 선택</AppText>
              {companies.isPending ? <AppText>보험회사를 불러오는 중…</AppText> : null}
              {companies.isError ? <Button label="보험회사 다시 불러오기" onPress={() => void companies.refetch()} /> : null}
              {(["life", "non_life"] as const).map((type) => (
                <Stack key={type} gap="xs">
                  <AppText variant="label">{type === "life" ? "생명보험" : "손해보험"}</AppText>
                  {companies.data?.companies.filter((company) => type === "life" ? company.companyType === "life" : company.companyType !== "life").map((company) => (
                    <View key={company.id}>
                      <Button label={company.companyName} variant={selected.includes(company.id) ? "selected" : "secondary"}
                        disabled={!company.ready || busy}
                        onPress={() => {
                          setSaved(false);
                          setSelected((ids) => ids.includes(company.id) ? ids.filter((id) => id !== company.id) : [...ids, company.id]);
                        }} />
                      {!company.ready ? <AppText variant="caption">{company.reason || "준비 중"}</AppText> : null}
                    </View>
                  ))}
                </Stack>
              ))}
            </Stack>
          </Card>
          {person("insured", "피보험자")}
          <Button label={data.contractorMode === "same" ? "계약자: 피보험자와 동일" : "계약자: 직접 입력"}
            variant="secondary" disabled={busy} onPress={() => update({ contractorMode: data.contractorMode === "same" ? "different" : "same" })} />
          {data.contractorMode === "different" ? person("contractor", "계약자") : null}
          <AppText variant="heading">수익자</AppText>
          {([["insured", "피보험자"], ["contractor", "계약자"], ["custom", "직접 입력"]] as const).map(([mode, label]) => (
            <Button key={mode} label={label} variant={data.beneficiaryMode === mode ? "selected" : "secondary"}
              disabled={busy} onPress={() => update({ beneficiaryMode: mode })} />
          ))}
          {data.beneficiaryMode === "custom" ? person("beneficiary", "수익자 직접 입력") : null}
          <AppText variant="heading">보상안내</AppText>
          {([["insured", "피보험자"], ["contractor", "계약자"], ["planner", "설계사"], ["other", "별도 지정"]] as const).map(([target, label]) => (
            <Button key={target} label={label}
              variant={(data.claimData.notifyTarget ?? data.claimData.notify_target ?? "insured") === target ? "selected" : "secondary"}
              disabled={busy} onPress={() => update({ claimData: { ...data.claimData, notifyTarget: target, notify_target: target } })} />
          ))}
          {(data.claimData.notifyTarget ?? data.claimData.notify_target) === "other"
            ? fields("claimData", [["notifyName", "안내 대상 이름"], ["notifyPhone", "안내 대상 연락처"]])
            : null}
          <AppText variant="heading">사고정보</AppText>
          {([["disease", "질병"], ["injury", "상해"], ["traffic", "교통사고"]] as const).map(([value, label]) => (
            <Button key={value} label={label} variant={data.claimData.claimType === value ? "selected" : "secondary"}
              disabled={busy} onPress={() => update({ claimData: { ...data.claimData, claimType: value } })} />
          ))}
          {fields("claimData", data.claimData.claimType === "injury" || data.claimData.claimType === "traffic"
            ? ACCIDENT_FIELDS : ACCIDENT_FIELDS.slice(2))}
          <AppText variant="heading">보험금 수령계좌</AppText>
          {([["auto_debit", "보험료 자동이체 계좌"], ["normal", "계좌 직접 입력"]] as const).map(([mode, label]) => (
            <Button key={mode} label={label}
              variant={(data.paymentData.accountType === "manual" ? "normal" : data.paymentData.accountType ?? "auto_debit") === mode ? "selected" : "secondary"}
              disabled={busy} onPress={() => update({ paymentData: {
                ...data.paymentData, accountType: mode, ...(mode === "normal" ? { holderMode: "custom" } : {}),
              } })} />
          ))}
          {["normal", "manual"].includes(data.paymentData.accountType) ? fields("paymentData", BANK_FIELDS) : null}
          <AppText variant="heading">서명 및 동의</AppText>
          <AppText variant="caption">비대면 서명 링크에서 청구서와 동의서를 확인하고 서명합니다.</AppText>
          {signatures.data?.requests.map((item) => (
            <Card key={item.requestId} variant="outlined">
              <Stack gap="xs">
                <AppText variant="label">{requests.find((request) => request.id === item.requestId)?.companyName ?? "보험회사 서명"}</AppText>
                {item.requiredSigners[0] ? (["claim", "consent"] as const).map((kind) => (
                  <Button key={kind} label={kind === "claim" ? "청구서 열람" : "동의서 열람"} variant="secondary"
                    disabled={!saved || busy}
                    onPress={() => openReview({ requestId: item.requestId, signer: item.requiredSigners[0], kind })} />
                )) : null}
                {item.requiredSigners.map((signer) => (
                  <Stack key={signer.role} gap="xs">
                    <AppText>{signer.label} {signer.personName} · {signer.state === "signed" ? "서명 완료" : signer.state === "stale" ? "재서명 필요" : "서명 대기"}</AppText>
                    <Button label={signer.state === "signed" ? "대면 재서명" : "대면 서명"} variant="secondary"
                      disabled={!saved || busy || signatures.isFetching}
                      onPress={() => setReview({ requestId: item.requestId, signer, kind: "sign" })} />
                  </Stack>
                ))}
              </Stack>
            </Card>
          ))}
          <Button label="서명 상태 새로고침" variant="secondary" disabled={!caseId || busy} onPress={() => void signatures.refetch()} />
          {!saved ? <AppText variant="caption">서명 링크를 공유하려면 청구 정보를 먼저 저장해 주세요.</AppText> : null}
          {[...unsignedRoles].map(([role, label]) => (
            <Button key={role} label={`${label} 서명 링크 공유`} variant="secondary"
              disabled={!saved || busy || signatures.isFetching}
              onPress={() => signLink.mutate(role)} />
          ))}
          {signatures.isError || signLink.isError ? <AppText color="textSecondary">서명 상태 또는 링크를 확인하지 못했습니다.</AppText> : null}
          <AppText variant="heading">첨부자료</AppText>
          <Button label="사진·PDF 선택" disabled={!caseId || busy || attachmentChanges} loading={pickFiles.isPending} onPress={() => pickFiles.mutate("files")} />
          <Button label="카메라 촬영" variant="secondary" disabled={!caseId || busy || attachmentChanges} onPress={() => pickFiles.mutate("camera")} />
          <Button label="갤러리 사진 선택" variant="secondary" disabled={!caseId || busy || attachmentChanges} onPress={() => pickFiles.mutate("gallery")} />
          {attachments.length > 0 ? <Button label="첨부 전체 제외" variant="secondary" disabled={busy}
            onPress={() => changeAttachments([])} /> : null}
          {pickFiles.isError ? <AppText color="textSecondary">첨부자료를 올리지 못했습니다.</AppText> : null}
          {attachmentChanges ? <AppText variant="caption">첨부 순서나 회전 변경을 먼저 저장해 주세요.</AppText> : null}
          {appFiles.data?.requests.flatMap((item) => item.files).map((file) => (
            <Button key={file.id} label={`고객 파일 불러오기 · ${file.fileName}`} variant="secondary"
              disabled={!caseId || busy || attachmentChanges} onPress={() => importFile.mutate(file.id)} />
          ))}
          {importFile.isError ? <AppText color="textSecondary">고객 파일을 불러오지 못했습니다.</AppText> : null}
          {attachments.map((file, index) => (
            <Card key={file.id} variant="outlined">
              <Stack gap="xs">
                <AppText>{file.fileName}</AppText>
                {file.contentType.startsWith("image/") ? (
                  <Image
                    accessibilityLabel={`${file.fileName} 미리보기`}
                    source={{
                      uri: resolveApiUrl(`${path}/attachments/${encodeURIComponent(file.id)}/file`),
                      headers: { Authorization: `Bearer ${token}` },
                      cache: "reload",
                    }}
                    resizeMode="contain"
                    style={[styles.thumbnail, { transform: [{ rotate: `${file.rotation ?? 0}deg` }] }]}
                  />
                ) : null}
                {file.contentType.startsWith("image/") ? (
                  <Button label="사진 확대" variant="secondary" disabled={busy}
                    onPress={() => imagePreview.mutate(file)} />
                ) : null}
                {file.contentType === "application/pdf" ? (
                  <Button label="첨부 PDF 확대" variant="secondary" disabled={busy}
                    onPress={() => openLocalPdf.mutate({ url: `${path}/attachments/${encodeURIComponent(file.id)}/file` })} />
                ) : null}
                <Inline>
                  <Button label="위로" size="sm" variant="secondary" disabled={busy || index === 0}
                    onPress={() => {
                      const next = [...attachments];
                      [next[index - 1], next[index]] = [next[index], next[index - 1]];
                      changeAttachments(next);
                    }} />
                  <Button label="회전" size="sm" variant="secondary" disabled={busy}
                    onPress={() => changeAttachments(attachments.map((item) =>
                      item.id === file.id ? { ...item, rotation: ((item.rotation ?? 0) + 90) % 360 } : item))} />
                  <Button label="목록에서 제외" size="sm" variant="secondary" disabled={busy}
                    onPress={() => changeAttachments(attachments.filter((item) => item.id !== file.id))} />
                </Inline>
              </Stack>
            </Card>
          ))}
          <AppText variant="heading">최종 PDF</AppText>
          <Button label="PDF 생성" loading={generate.isPending} disabled={!caseId || busy || !selected.length}
            onPress={() => generate.mutate()} />
          {generate.isError ? <AppText color="textSecondary">{generate.error.message}</AppText> : null}
          {requests.filter((item) => item.generated).map((item) => (
            <Card key={item.id} variant="outlined">
              <Stack gap="xs">
                <AppText variant="label">{item.companyName ?? "보험회사 PDF"}</AppText>
                {([["claim", "청구서"], ["consent", "동의서"], ["full", "첨부 포함 전체"]] as const).map(([kind, label]) => (
                  <Stack gap="xs" key={kind}>
                    <Button label={`${label} 미리보기`} size="sm" variant="secondary" disabled={busy}
                      onPress={() => openLocalPdf.mutate({ url: `${path}/requests/${item.id}/documents/${kind}?disposition=inline` })} />
                    <Inline>
                    <Button label={`${label} 저장`} size="sm" variant="secondary" disabled={busy}
                      onPress={() => transfer.mutate({ request: item, kind, share: false })} />
                    <Button label="공유" size="sm" variant="secondary" disabled={busy}
                      onPress={() => transfer.mutate({ request: item, kind, share: true })} />
                    </Inline>
                  </Stack>
                ))}
              </Stack>
            </Card>
          ))}
          {imagePreview.isError ? <AppText color="textSecondary">미리보기를 열지 못했습니다.</AppText> : null}
          {fileNotice ? <AppText>{fileNotice}</AppText> : null}
          {save.isError ? <AppText color="textSecondary">청구 정보를 모두 저장하지 못했습니다. 다시 시도해 주세요.</AppText> : null}
          {saved ? <AppText color="success">청구 정보를 저장했습니다.</AppText> : null}
          <Button label="임시 저장" disabled={busy} loading={save.isPending} onPress={() => save.mutate()} />
        </Stack>
      </Screen>
    </KeyboardAwareModal>
  );
}

const styles = StyleSheet.create({ thumbnail: { width: 72, height: 72 } });


async function uploadSignature(path: string, token: string, review: Review, base64: string) {
  const file = new File(Paths.cache, `claim-signature-${Date.now()}.png`);
  file.create();
  try {
    file.write(base64, { encoding: "base64" });
    const body = new FormData();
    body.append("file", { uri: file.uri, name: "signature.png", type: "image/png" } as unknown as Blob);
    body.append("role", review.signer.role);
    body.append("method", "in_person");
    body.append("signerName", review.signer.personName);
    const result = await apiRequest<{ ok: boolean }>(`${path}/requests/${review.requestId}/signatures`, { token, method: "POST", body });
    if (!result.ok) throw new Error("서명 저장에 실패했습니다.");
  } finally {
    if (file.exists) file.delete();
  }
}
