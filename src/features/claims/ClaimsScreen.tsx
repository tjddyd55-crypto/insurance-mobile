import { AgentClaimHistory } from "./AgentClaimHistory";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Linking,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from "react-native";
import * as Clipboard from "../clipboard/copyFeedback";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../auth/AuthProvider";
import { resolveApiUrl } from "../../api/client";
import { ClaimCaseEditor } from "./ClaimCaseEditor";
import { openClaimEntry, type ClaimEntry } from "./claimCaseApi";
import { CustomerClaimCaseHistory } from "./CustomerClaimCaseHistory";
import { AppHeader } from "../../components/AppHeader";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { LoadingState } from "../../components/LoadingState";
import {
  AppText,
  Badge,
  Button,
  Card,
  Inline,
  Screen,
  Stack,
  TextField,
  useAppTheme,
  type AppTheme,
} from "../../design-system";
import { resolveCustomerAppAlimtalkFeedback } from "../customers/customerAppShareModel";
import { getCustomer } from "../customers/customersApi";
import { searchCustomers } from "../customers/customerSearchApi";
import { formatCustomerPhone } from "../customers/customerModel";
import { useCustomerDetailBack } from "../customers/customerWorkspaceNavigation";
import {
  claimBundlePdfDownloadSuccessMessage,
  downloadRemoteFile,
  shareRemoteFile,
} from "../files/remoteFileSharing";
import {
  createCustomerAppLink,
  claimBundleRequest,
  getClaim,
  getCustomerAppLink,
  listClaims,
  sendCustomerAppAlimtalk,
  updateClaimStatus,
} from "./claimsApi";
import {
  CLAIM_STATUSES,
  extractClaimFileUrl,
  summarizeClaimRows,
} from "./claimsModel";
import type { ClaimDetail, ClaimStatus } from "./types";
import { ClaimCustomerPickerModal } from "./ClaimCustomerPickerModal";
import { ClaimDetailModal } from "./ClaimDetailModal";
import { ClaimListCard } from "./ClaimListCard";
import { ClaimSummaryCards } from "./ClaimSummaryCards";
import { CustomerClaimConnectionCard } from "./CustomerClaimConnectionCard";

export function ClaimsScreen({
  mode = "inbox",
  initialCustomerId = null,
  initialClaimId = null,
}: {
  mode?: "new" | "history" | "inbox";
  initialCustomerId?: number | null;
  initialClaimId?: number | null;
}) {
  const { token } = useAuth();
  const router = useRouter();
  const onCustomerBack = useCustomerDetailBack(initialCustomerId ?? 0);
  const client = useQueryClient();
  const theme = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [customerId, setCustomerId] = useState<number | null>(
    initialCustomerId,
  );
  const [editor, setEditor] = useState<Awaited<ReturnType<typeof openClaimEntry>>["case"] | null>(null);
  const newEntryGeneration = useRef(0);
  const openEditor = useMutation({
    mutationFn: async (entry: ClaimEntry) => {
      if (!token) throw new Error("로그인이 필요합니다.");
      const generation = newEntryGeneration.current;
      return { ...await openClaimEntry(token, entry), generation };
    },
    onSuccess: (result) => { if (result.generation === newEntryGeneration.current) setEditor(result.case); },
  });
  const [status, setStatus] = useState<ClaimStatus | "">("");
  const [picker, setPicker] = useState(false);
  const [newClaimPicker, setNewClaimPicker] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(initialClaimId);
  const [nextStatus, setNextStatus] = useState<ClaimStatus>("processing");
  const [statusMemo, setStatusMemo] = useState("");
  const [sendConfirm, setSendConfirm] = useState(false);
  const [notice, setNotice] = useState("");
  const [sharingFileId, setSharingFileId] = useState<number | null>(null);
  const [bundleKind, setBundleKind] = useState<"pdf" | "zip" | null>(null);
  const [detailActionError, setDetailActionError] = useState("");
  const [detailActionNotice, setDetailActionNotice] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const clearNewClaimEntry = useCallback(() => {
    newEntryGeneration.current++;
    setEditor(null);
    setCustomerId(initialCustomerId);
    setPicker(false);
    setNewClaimPicker(false);
    setSearch("");
    setSubmittedSearch("");
  }, [initialCustomerId]);
  useFocusEffect(useCallback(() => {
    if (mode !== "new") return;
    clearNewClaimEntry();
    return clearNewClaimEntry;
  }, [mode, clearNewClaimEntry]));
  useEffect(() => {
    if ((!picker && mode !== "new") || !search.trim()) return;
    const timer = setTimeout(() => setSubmittedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [mode, picker, search]);
  const customers = useQuery({
    queryKey: ["claim-customer-search", submittedSearch],
    queryFn: () => searchCustomers(token, submittedSearch, { limit: 30 }),
    enabled: Boolean(token && (picker || mode === "new") && submittedSearch),
  });
  const { data: customer } = useQuery({
    queryKey: ["claim-selected-customer", customerId],
    queryFn: () => getCustomer(token, customerId!),
    enabled: Boolean(token && customerId),
  });
  useEffect(() => {
    setCustomerId(initialCustomerId);
    setSelectedId(initialClaimId);
  }, [initialClaimId, initialCustomerId]);
  const listKey = ["claims", customerId, status] as const;
  const summaryKey = ["claims-summary", customerId] as const;
  const claims = useQuery({
    queryKey: listKey,
    queryFn: () => listClaims(token, { customerId, status }),
    enabled: Boolean(token && mode === "inbox"),
  });
  const summaryClaims = useQuery({
    queryKey: summaryKey,
    queryFn: () => listClaims(token, { customerId }),
    enabled: Boolean(token && mode === "inbox"),
  });
  const statusSummary = useMemo(
    () => summarizeClaimRows(summaryClaims.data?.rows ?? []),
    [summaryClaims.data?.rows],
  );
  const detail = useQuery({
    queryKey: ["claim", selectedId],
    queryFn: () => getClaim(token, selectedId!),
    enabled: Boolean(token && selectedId),
  });
  const link = useQuery({
    queryKey: ["customer-app-link", customerId],
    queryFn: () => getCustomerAppLink(token, customerId!),
    enabled: Boolean(token && customerId),
  });
  useEffect(() => {
    if (detail.data) {
      setNextStatus(detail.data.status);
      setStatusMemo("");
    }
  }, [detail.data]);
  const statusMutation = useMutation({
    mutationFn: () =>
      updateClaimStatus(token, selectedId!, nextStatus, statusMemo.trim()),
    onSuccess: async () => {
      setNotice("청구 상태를 저장했습니다.");
      await Promise.all([
        client.invalidateQueries({ queryKey: listKey }),
        client.invalidateQueries({ queryKey: summaryKey }),
        client.invalidateQueries({ queryKey: ["claim", selectedId] }),
      ]);
    },
  });
  const createLink = useMutation({
    mutationFn: () => createCustomerAppLink(token, customerId!),
    onSuccess: async () => {
      setNotice("고객 앱 연결 링크를 준비했습니다.");
      await client.invalidateQueries({
        queryKey: ["customer-app-link", customerId],
      });
    },
  });
  const sendLink = useMutation({
    mutationFn: () => sendCustomerAppAlimtalk(token, customerId!),
    onSuccess: (result) => {
      setSendConfirm(false);
      setNotice(resolveCustomerAppAlimtalkFeedback(result).message);
    },
  });
  const linkValue = link.data?.universalUrl || link.data?.connectUrl || "";
  const code = link.data?.agentCode || link.data?.linkCode || "";
  async function shareLink() {
    if (!linkValue) return;
    await Share.share({
      title: "ONE FC 고객 보험청구 연결",
      message: linkValue,
      url: linkValue,
    });
  }
  async function openFile(
    file: ClaimDetail["files"][number],
    download = false,
  ) {
    setDetailActionError("");
    setDetailActionNotice("");
    const raw = extractClaimFileUrl(file, download);
    if (!raw) {
      setDetailActionError("파일 URL을 확인할 수 없습니다.");
      return;
    }
    try {
      await Linking.openURL(resolveApiUrl(raw));
    } catch (error) {
      setDetailActionError(
        error instanceof Error ? error.message : "파일을 열지 못했습니다.",
      );
    }
  }
  async function shareFile(file: ClaimDetail["files"][number]) {
    setDetailActionError("");
    setDetailActionNotice("");
    const raw = extractClaimFileUrl(file, true);
    if (!raw) {
      setDetailActionError("공유할 파일 URL을 확인할 수 없습니다.");
      return;
    }
    setSharingFileId(file.id);
    try {
      await shareRemoteFile({
        url: resolveApiUrl(raw),
        fileName: file.fileName,
        mimeType: file.contentType,
      });
    } catch (error) {
      setDetailActionError(
        error instanceof Error ? error.message : "파일을 공유하지 못했습니다.",
      );
    } finally {
      setSharingFileId(null);
    }
  }
  async function shareBundle(kind: "pdf" | "zip") {
    if (!detail.data) return;
    setDetailActionError("");
    setDetailActionNotice("");
    setBundleKind(kind);
    try {
      const request = claimBundleRequest(
        token,
        detail.data.id,
        detail.data.customerId,
        kind,
      );
      const fileName = `${detail.data.customerName || "고객"}-보험청구-${detail.data.id}.${kind}`;
      const mimeType =
        kind === "pdf" ? "application/pdf" : "application/zip";
      if (kind === "pdf") {
        const downloadResult = await downloadRemoteFile(
          {
            url: request.url,
            headers: request.headers,
            fileName,
            mimeType,
          },
          { saveToUserAccessibleLocation: true },
        );
        setDetailActionNotice(
          claimBundlePdfDownloadSuccessMessage(
            downloadResult.savedToUserAccessibleLocation,
          ),
        );
      } else {
        await shareRemoteFile({
          url: request.url,
          headers: request.headers,
          fileName,
          mimeType,
        });
      }
    } catch (error) {
      setDetailActionError(
        error instanceof Error
          ? error.message
          : "첨부파일 묶음을 내려받지 못했습니다.",
      );
    } finally {
      setBundleKind(null);
    }
  }
  return (
    <View style={styles.root}>
      {editor && token ? (
        <ClaimCaseEditor key={editor.id} record={editor} token={token} onReclaim={(caseId) => openEditor.mutate({ kind: "reclaim", caseId })} customerSummary={customer?.id === editor.customerId ? customer : undefined} onClose={() => {
          if (mode === "new") clearNewClaimEntry();
          else setEditor(null);
          void client.invalidateQueries({ queryKey: ["insurance-claim-cases"] });
        }} onHistory={() => {
          if (mode === "new") clearNewClaimEntry();
          else { setEditor(null); setCustomerId(editor.customerId); }
          void client.invalidateQueries({ queryKey: ["insurance-claim-cases"] });
        }} />
      ) : null}
      <AppHeader
        title={mode === "new" ? "신규 청구" : mode === "history" ? "청구내역" : "고객앱 청구"}
        showMenu={!initialCustomerId}
        showBack={Boolean(initialCustomerId)}
        onBackPress={initialCustomerId ? onCustomerBack : undefined}
      />
      <Screen padded={false}>
        <FlatList
          data={mode === "inbox" ? claims.data?.rows ?? [] : []}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.content}
          refreshing={mode === "inbox" && claims.isRefetching}
          onRefresh={mode === "inbox" ? () => void claims.refetch() : undefined}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListHeaderComponent={mode !== "inbox" ? (
            <Stack gap="md" style={styles.listHeader}>
              {mode === "new" ? (
                <Stack gap="xs">
                  <TextField placeholder="고객명 또는 전화번호 검색" value={search}
                    onChangeText={(value) => { setSearch(value); setSubmittedSearch(""); }} />
                  <Button label="신규 고객 등록" size="sm" variant="secondary"
                    onPress={() => router.push("/customers/new")} />
                </Stack>
              ) : null}
              {mode === "new" && submittedSearch ? (
                customers.isFetching ? <LoadingState compact message="고객 검색 중…" />
                  : customers.isError ? <AppText color="danger">고객을 검색하지 못했습니다.</AppText>
                  : customers.data?.length ? customers.data.map((row) => (
                    <Button key={row.id} label={`${row.name} · ${formatCustomerPhone(row.phone)}`}
                      variant="secondary" disabled={openEditor.isPending} onPress={() => {
                        setCustomerId(row.id);
                        openEditor.mutate({ kind: "new", customerId: row.id });
                      }} />
                  )) : <AppText>검색 결과가 없습니다.</AppText>
              ) : null}
              {openEditor.isError ? <AppText color="textSecondary">청구를 열 수 없습니다.</AppText> : null}
              {mode === "history" && !customerId && token ? (
                <AgentClaimHistory token={token} onOpen={(entry) => openEditor.mutate(entry)} busy={openEditor.isPending} />
              ) : null}
              {mode === "history" && customerId && token ? (
                <CustomerClaimCaseHistory customerId={customerId} token={token}
                  onOpen={(entry) => openEditor.mutate(entry)} busy={openEditor.isPending} />
              ) : null}
            </Stack>
          ) : (
            <Stack gap="md" style={styles.listHeader}>
              <Inline justify="space-between" align="flex-start">
                <View style={styles.grow}>
                  <AppText variant="heading">
                    {initialCustomerId ? "청구 요청 목록" : "청구 확인"}
                  </AppText>
                  <AppText variant="caption">
                    {initialCustomerId
                      ? `총 ${claims.data?.total ?? 0}건`
                      : "고객 앱으로 접수된 청구와 첨부서류를 처리합니다."}
                  </AppText>
                </View>
                <Inline>
                  <Button
                    label="새로고침"
                    size="sm"
                    variant="secondary"
                    loading={claims.isRefetching || summaryClaims.isRefetching}
                    onPress={() => {
                      void claims.refetch();
                      void summaryClaims.refetch();
                    }}
                  />
                  {initialCustomerId ? (
                    <Button
                      label="고객 보기"
                      size="sm"
                      variant="ghost"
                      onPress={() =>
                        router.push(`/customers/${initialCustomerId}`)
                      }
                    />
                  ) : null}
                </Inline>
              </Inline>
              {!initialCustomerId ? (
                <ClaimSummaryCards
                  summary={statusSummary}
                  activeStatus={status}
                  onSelectStatus={setStatus}
                />
              ) : null}
              {!initialCustomerId ? (
                <Button
                  label={
                    customer
                      ? `${customer.name} · ${formatCustomerPhone(customer.phone)}`
                      : "전체 고객"
                  }
                  variant="secondary"
                  fullWidth
                  onPress={() => { setNewClaimPicker(false); setPicker(true); }}
                />
              ) : null}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filters}
              >
                <Button
                  label="전체"
                  size="sm"
                  variant={!status ? "selected" : "secondary"}
                  onPress={() => setStatus("")}
                />
                {CLAIM_STATUSES.map((item) => (
                  <Button
                    key={item.value}
                    label={item.label}
                    size="sm"
                    variant={status === item.value ? "selected" : "secondary"}
                    onPress={() => setStatus(item.value)}
                  />
                ))}
              </ScrollView>
              {notice ? (
                <Card variant="filled">
                  <AppText color="success">{notice}</AppText>
                </Card>
              ) : null}
              {!customerId && token ? <Button label="신규 청구" onPress={() => {
                setNewClaimPicker(true);
                setSearch("");
                setSubmittedSearch("");
                setPicker(true);
              }} /> : null}
              {customerId && token ? (
                <Stack gap="sm">
                  <Button label="신규 청구" loading={openEditor.isPending}
                    onPress={() => openEditor.mutate({ kind: "new", customerId })} />
                  {openEditor.isError ? <AppText color="textSecondary">청구를 열 수 없습니다.</AppText> : null}
                  <CustomerClaimCaseHistory customerId={customerId} token={token}
                    onOpen={(entry) => openEditor.mutate(entry)} busy={openEditor.isPending} />
                </Stack>
              ) : null}
              {customerId ? (
                <CustomerClaimConnectionCard
                  customerName={customer?.name ?? "선택 고객"}
                  linkValue={linkValue}
                  code={code}
                  loading={link.isLoading}
                  creating={createLink.isPending}
                  onCreate={() => createLink.mutate()}
                  onCopy={async (value, label) => {
                    await Clipboard.setStringAsync(value);
                    setNotice(`${label}를 복사했습니다.`);
                  }}
                  onShare={() => void shareLink()}
                  onSend={() => setSendConfirm(true)}
                />
              ) : null}
              {claims.isError ? (
                <ErrorState
                  title="청구 요청을 불러오지 못했습니다"
                  message={
                    claims.error instanceof Error
                      ? claims.error.message
                      : "잠시 후 다시 시도해 주세요."
                  }
                  onRetry={() => void claims.refetch()}
                />
              ) : null}
              <Inline justify="space-between" align="center">
                <AppText variant="label">
                  요청 목록 {claims.data?.rows.length ?? 0}건
                </AppText>
                {!initialCustomerId && customer ? (
                  <Badge label={customer.name} tone="success" />
                ) : null}
              </Inline>
            </Stack>
          )}
          ListEmptyComponent={
            mode !== "inbox" ? null : claims.isLoading ? (
              <LoadingState compact message="청구 요청을 불러오는 중…" />
            ) : !claims.isError ? (
              <EmptyState
                compact
                title={
                  status
                    ? `${CLAIM_STATUSES.find((item) => item.value === status)?.label} 청구가 없습니다`
                    : "청구 요청이 없습니다"
                }
                message={status ? "다른 상태 필터를 선택해 보세요." : undefined}
              />
            ) : null
          }
          renderItem={({ item }) => (
            <ClaimListCard
              claim={item}
              showCustomerName={!initialCustomerId}
              onPress={() => {
                setNotice("");
                setDetailActionError("");
                setSelectedId(item.id);
              }}
            />
          )}
        />
      </Screen>
      <ClaimCustomerPickerModal
        open={picker}
        customers={submittedSearch ? customers.data ?? [] : []}
        search={search}
        fixed={Boolean(initialCustomerId) || newClaimPicker}
        onSearchChange={(value) => { setSearch(value); setSubmittedSearch(""); }}
        onRegister={newClaimPicker ? () => { setPicker(false); router.push("/customers/new"); } : undefined}
        onClose={() => { setPicker(false); setSearch(""); setSubmittedSearch(""); }}
        onSelect={(id) => {
          setCustomerId(id);
          setPicker(false);
          if (newClaimPicker && id) openEditor.mutate({ kind: "new", customerId: id });
        }}
      />
      <ClaimDetailModal
        open={Boolean(selectedId)}
        detail={detail.data}
        loading={detail.isLoading}
        nextStatus={nextStatus}
        memo={statusMemo}
        saving={statusMutation.isPending}
        error={statusMutation.error}
        loadError={detail.error}
        onClose={() => {
          setSelectedId(null);
          setDetailActionError("");
          setDetailActionNotice("");
        }}
        onRetryLoad={() => void detail.refetch()}
        onStatusChange={setNextStatus}
        onMemoChange={setStatusMemo}
        onSave={() => statusMutation.mutate()}
        onOpenFile={(file, download) => void openFile(file, download)}
        onShareFile={(file) => void shareFile(file)}
        sharingFileId={sharingFileId}
        bundleKind={bundleKind}
        onShareBundle={(kind) => void shareBundle(kind)}
        onOpenCustomer={(id) => {
          setSelectedId(null);
          router.push(`/customers/${id}`);
        }}
        onOpenClaim={(record) => {
          if (openEditor.isPending) return;
          setSelectedId(null);
          setCustomerId(record.customerId);
          openEditor.mutate({ kind: "customer_app", customerId: record.customerId, requestId: record.id });
        }}
        actionError={detailActionError}
        actionNotice={detailActionNotice}
        statusNotice={notice}
      />
      <ConfirmDialog
        open={sendConfirm}
        title="고객 앱 링크 발송"
        message={`${customer?.name ?? "선택 고객"}에게 보험청구 연결 알림톡을 발송하시겠습니까? 실제 외부 메시지가 발송됩니다.`}
        confirmLabel="발송"
        busy={sendLink.isPending}
        onCancel={() => setSendConfirm(false)}
        onConfirm={() => sendLink.mutateAsync()}
      />
    </View>
  );
}

function makeStyles(theme: AppTheme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.colors.background },
    grow: { flex: 1 },
    content: {
      paddingHorizontal: theme.layout.screenPaddingHorizontal,
      paddingTop: theme.spacing.md,
      paddingBottom: theme.spacing.huge,
      gap: theme.spacing.sm,
    },
    listHeader: { paddingBottom: theme.spacing.md },
    filters: { gap: theme.spacing.sm },
    separator: { height: theme.spacing.sm },
  });
}
