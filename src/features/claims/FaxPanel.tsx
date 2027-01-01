import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Alert, Switch, View } from "react-native";
import { AppText, Button, TextField, Card, Screen, Stack } from "../../design-system";
import { KeyboardAwareModal } from "../../design-system/components/KeyboardAwareModal";
import { useFax, labels, status, locked, SEND_BLOCKED_NOTICE, type FaxDoc } from "./useFax";

function defaultSelection(request: number, docs: FaxDoc[]): FaxDoc[] {
  if (request) return docs.filter((d) => d.request === request && !locked(d));
  const eligible = docs.filter((d) => !locked(d));
  if (eligible.length === 1) return eligible;
  return eligible.filter((d) => !d.last || d.last.status === "FAILED");
}

export function FaxPanel({
  token,
  id,
  summary = false,
  dataVersion = "",
  openFlowNonce = 0,
  consumedOpenFlowNonce = 0,
  requestIds,
  onOpenFlowConsumed,
  onFlowBlocked,
}: {
  token: string;
  id: number;
  summary?: boolean;
  dataVersion?: string;
  openFlowNonce?: number;
  consumedOpenFlowNonce?: number;
  requestIds?: number[];
  onOpenFlowConsumed?: (nonce: number) => void;
  onFlowBlocked?: (message: string) => void;
}) {
  const f = useFax(token, id, dataVersion, openFlowNonce);
  const [mode, open] = useState<number | null>(null);
  const [history, show] = useState(false);
  const consumedOpenFlow = useRef(consumedOpenFlowNonce);
  const awaitingMetaForNonce = useRef(0);
  const metaFetchStarted = useRef(false);
  useEffect(() => {
    consumedOpenFlow.current = Math.max(consumedOpenFlow.current, consumedOpenFlowNonce);
  }, [consumedOpenFlowNonce]);
  useLayoutEffect(() => {
    if (openFlowNonce > consumedOpenFlow.current) {
      awaitingMetaForNonce.current = openFlowNonce;
      metaFetchStarted.current = false;
    }
  }, [openFlowNonce, consumedOpenFlowNonce]);
  const scopedDocs = useMemo(() => {
    const ids = requestIds?.length ? new Set(requestIds) : null;
    return ids ? f.docs.filter((d) => ids.has(d.request)) : f.docs;
  }, [f.docs, requestIds]);

  const start = useCallback((request: number, docs: FaxDoc[] = scopedDocs) => {
    const picked = defaultSelection(request, docs);
    const eligible = docs.filter((d) => !locked(d));
    if (!eligible.length) {
      const notice = docs.every((d) => locked(d))
        ? "발송 중인 팩스가 있어 지금은 발송할 수 없습니다."
        : "선택한 보험회사에 발송 가능한 팩스 문서가 없습니다.";
      onFlowBlocked?.(notice);
      return;
    }
    if (!picked.length) {
      open(request);
      f.begin([]);
      return;
    }
    open(request);
    f.begin(picked);
  }, [f, onFlowBlocked, scopedDocs]);

  const consumeOpenFlow = useCallback((nonce: number) => {
    consumedOpenFlow.current = Math.max(consumedOpenFlow.current, nonce);
    onOpenFlowConsumed?.(nonce);
  }, [onOpenFlowConsumed]);

  useEffect(() => {
    if (!openFlowNonce || openFlowNonce <= consumedOpenFlow.current) return;
    if (awaitingMetaForNonce.current === openFlowNonce) {
      if (f.loading) {
        metaFetchStarted.current = true;
        return;
      }
      if (!metaFetchStarted.current) return;
      awaitingMetaForNonce.current = 0;
    }
    if (f.enabled === undefined && !f.error) return;

    const finish = (message?: string) => {
      consumeOpenFlow(openFlowNonce);
      if (message) onFlowBlocked?.(message);
    };

    if (f.error) {
      finish(f.error);
      return;
    }
    if (f.enabled === false) {
      finish("팩스 발송 기능이 현재 비활성화되어 있습니다.");
      return;
    }
    if (f.enabled !== true) return;
    if (!scopedDocs.length) {
      finish("팩스로 보낼 최종 PDF가 없습니다. 청구서를 먼저 생성해 주세요.");
      return;
    }
    const eligible = scopedDocs.filter((d) => !locked(d));
    if (!eligible.length) {
      finish("모든 보험회사 팩스가 처리 중입니다. 완료 후 다시 시도해 주세요.");
      return;
    }
    consumeOpenFlow(openFlowNonce);
    start(0);
  }, [
    openFlowNonce,
    f.loading,
    f.enabled,
    f.error,
    scopedDocs,
    start,
    consumeOpenFlow,
    onFlowBlocked,
  ]);

  if (summary) {
    if (f.loading && !f.history.length && !scopedDocs.length) return null;
    if (f.enabled === false && !f.history.length) return null;
    if (f.enabled === undefined && f.error && !f.history.length) {
      return <AppText variant="caption" color="textSecondary">{f.error}</AppText>;
    }
    if (f.enabled === undefined && !f.error && !scopedDocs.length && !f.history.length) return null;
    return (
      <Stack gap="xs">
        {f.history.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            label={(f.mockMode ? "모의 발송내역 " : "발송내역 ") + f.history.length + "건"}
            onPress={() => show(!history)}
          />
        ) : null}
        {history &&
          f.history.map((j) => (
            <AppText key={j.id} variant="caption" color="textSecondary">
              {j.company} ·{" "}
              {scopedDocs.some((d) => d.revision === j.revision) ? "" : "이전 PDF · "}
              {labels[j.status]} {j.reason} · {j.sent}/{j.pages}쪽 · {j.recipient}{" "}
              · {new Date(j.created_at).toLocaleString("ko-KR")}
            </AppText>
          ))}
        {mode !== null ? flowModal(f, mode, scopedDocs, () => !f.busy && open(null)) : null}
      </Stack>
    );
  }

  if (f.enabled === undefined && !f.error) return null;
  if (f.enabled === false) {
    return f.error ? (
      <AppText>{f.error}</AppText>
    ) : (
      <AppText>팩스 발송 기능이 현재 비활성화되어 있습니다.</AppText>
    );
  }
  if (f.enabled !== true) {
    return f.error ? <AppText>{f.error}</AppText> : null;
  }
  return (
    <Stack>
      {f.sendBlocked ? <AppText>{SEND_BLOCKED_NOTICE}</AppText> : null}
      {scopedDocs.map((d) => (
        <View key={d.request}>
          <AppText variant="caption">
            {d.company} · {f.mockMode ? "모의 " : ""}
            {status(d)}
          </AppText>
          {!locked(d) && (
            <Button
              variant="secondary"
              onPress={() => start(d.request)}
              label={d.last ? "재발송" : "팩스 발송"}
            />
          )}
        </View>
      ))}
      {scopedDocs.length > 1 && (
        <Button variant="secondary" onPress={() => start(0)} label="팩스 일괄 발송" />
      )}
      {f.history.length > 0 && (
        <Button
          variant="secondary"
          label={(f.mockMode ? "모의 발송내역 " : "발송내역 ") + f.history.length + "건"}
          onPress={() => show(!history)}
        />
      )}
      {history &&
        f.history.map((j) => (
          <AppText key={j.id}>
            {j.company} ·{" "}
            {scopedDocs.some((d) => d.revision === j.revision) ? "" : "이전 PDF · "}
            {labels[j.status]} {j.reason} · {j.sent}/{j.pages}쪽 · {j.recipient}{" "}
            · {new Date(j.created_at).toLocaleString("ko-KR")}{" "}
            {j.completed_at && " → " + new Date(j.completed_at).toLocaleString("ko-KR")}
          </AppText>
        ))}
      {mode !== null ? flowModal(f, mode, scopedDocs, () => !f.busy && open(null)) : null}
    </Stack>
  );
}

function flowModal(
  f: ReturnType<typeof useFax>,
  mode: number,
  scopedDocs: FaxDoc[],
  onClose: () => void,
) {
  return (
    <KeyboardAwareModal visible onRequestClose={onClose}>
      <Screen scroll>
        <Card>
          <Stack>
            <AppText variant="heading">{f.mockMode ? "팩스 발송 · 모의 테스트" : "팩스 발송"}</AppText>
            {f.sendBlocked ? <AppText>{SEND_BLOCKED_NOTICE}</AppText> : null}
            {scopedDocs
              .filter((d) => !mode || mode === d.request)
              .map((d) => {
                const value = f.selected.find((x) => x.request === d.request);
                return (
                  <View key={d.request}>
                    <AppText>
                      {d.company} · {d.pages}페이지 · {status(d)}
                    </AppText>
                    <Switch
                      accessibilityLabel={d.company + " 선택"}
                      value={!!value}
                      disabled={locked(d) || f.busy}
                      onValueChange={() =>
                        f.set(
                          value
                            ? f.selected.filter((x) => x !== value)
                            : [...f.selected, d],
                        )
                      }
                    />
                    {value ? (
                      <TextField
                        keyboardType="phone-pad"
                        label="수신 팩스번호"
                        value={value.recipient}
                        onChangeText={(recipient) =>
                          f.set(
                            f.selected.map((x) => (x === value ? { ...x, recipient } : x)),
                          )
                        }
                      />
                    ) : null}
                  </View>
                );
              })}
            <AppText>{f.invalid ? "팩스번호를 확인해 주세요." : f.message}</AppText>
            {f.error ? <AppText>{f.error}</AppText> : null}
            <Button
              disabled={!f.ready.length || f.invalid || f.busy || f.sendBlocked}
              label="발송 확인"
              onPress={() => {
                if (f.sendBlocked) return;
                Alert.alert(
                  f.message,
                  f.ready.map((d) => d.company + " " + d.recipient).join("\n"),
                  [
                    { text: "취소" },
                    {
                      text: f.mockMode ? "모의 발송" : "팩스 발송",
                      onPress: async () => {
                        if (await f.send()) onClose();
                      },
                    },
                  ],
                );
              }}
            />
            <Button variant="secondary" disabled={f.busy} onPress={onClose} label="취소" />
          </Stack>
        </Card>
      </Screen>
    </KeyboardAwareModal>
  );
}