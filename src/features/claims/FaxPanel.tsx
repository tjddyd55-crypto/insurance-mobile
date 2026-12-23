import { useState } from "react";
import { Alert, Switch, View } from "react-native";
import { AppText, Button, TextField, Card, Screen, Stack } from "../../design-system";
import { KeyboardAwareModal } from "../../design-system/components/KeyboardAwareModal";
import { useFax, labels, status, locked, SEND_BLOCKED_NOTICE } from "./useFax";
export function FaxPanel({
  token,
  id,
  summary = false,
}: {
  token: string;
  id: number;
  summary?: boolean;
}) {
  const f = useFax(token, id, "");
  const [mode, open] = useState<number | null>(null);
  const [history, show] = useState(false);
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
  const start = (request: number) => {
    open(request);
    f.begin(
      f.docs.filter((d) =>
        request ? d.request === request : !d.last || d.last.status === "FAILED",
      ),
    );
  };
  return (
    <Stack>
      {f.sendBlocked ? <AppText>{SEND_BLOCKED_NOTICE}</AppText> : null}
      {f.docs.map((d) => (
        <View key={d.request}>
          <AppText variant="caption">
            {d.company} · {f.mockMode ? "모의 " : ""}
            {status(d)}
          </AppText>
          {!summary && !locked(d) && (
            <Button
              variant="secondary"
              onPress={() => start(d.request)}
              label={d.last ? "재발송" : "팩스 발송"}
            />
          )}
        </View>
      ))}
      {!summary && f.docs.length > 1 && (
        <Button
          variant="secondary"
          onPress={() => start(0)}
          label="팩스 일괄 발송"
        />
      )}
      {f.history.length > 0 && (
        <Button
          variant="secondary"
          label={
            (f.mockMode ? "모의 발송내역 " : "발송내역 ") + f.history.length + "건"
          }
          onPress={() => show(!history)}
        />
      )}
      {history &&
        f.history.map((j) => (
          <AppText key={j.id}>
            {j.company} ·{" "}
            {f.docs.some((d) => d.revision === j.revision) ? "" : "이전 PDF · "}
            {labels[j.status]} {j.reason} · {j.sent}/{j.pages}쪽 · {j.recipient}{" "}
            · {new Date(j.created_at).toLocaleString("ko-KR")}{" "}
            {j.completed_at &&
              " → " + new Date(j.completed_at).toLocaleString("ko-KR")}
          </AppText>
        ))}
      {mode !== null && (
        <KeyboardAwareModal
          visible
          onRequestClose={() => !f.busy && open(null)}
        >
          <Screen scroll>
            <Card>
              <Stack>
                <AppText variant="heading">
                  {f.mockMode ? "팩스 발송 · 모의 테스트" : "팩스 발송"}
                </AppText>
                {f.sendBlocked ? <AppText>{SEND_BLOCKED_NOTICE}</AppText> : null}
                {f.docs
                  .filter((d) => !mode || mode === d.request)
                  .map((d) => {
                    const value = f.selected.find(
                      (x) => x.request === d.request,
                    );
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
                        {value && (
                          <TextField
                            keyboardType="phone-pad"
                            label="수신 팩스번호"
                            value={value.recipient}
                            onChangeText={(recipient) =>
                              f.set(
                                f.selected.map((x) =>
                                  x === value ? { ...x, recipient } : x,
                                ),
                              )
                            }
                          />
                        )}
                      </View>
                    );
                  })}
                <AppText>
                  {f.invalid ? "팩스번호를 확인해 주세요." : f.message}
                </AppText>
                {f.error ? <AppText>{f.error}</AppText> : null}
                <Button
                  disabled={
                    !f.ready.length || f.invalid || f.busy || f.sendBlocked
                  }
                  label="발송 확인"
                  onPress={() => {
                    if (f.sendBlocked) return;
                    Alert.alert(
                      f.message,
                      f.ready
                        .map((d) => d.company + " " + d.recipient)
                        .join("\n"),
                      [
                        { text: "취소" },
                        {
                          text: f.mockMode ? "모의 발송" : "팩스 발송",
                          onPress: async () => {
                            if (await f.send()) open(null);
                          },
                        },
                      ],
                    );
                  }}
                />
                <Button
                  variant="secondary"
                  disabled={f.busy}
                  onPress={() => open(null)}
                  label="취소"
                />
              </Stack>
            </Card>
          </Screen>
        </KeyboardAwareModal>
      )}
    </Stack>
  );
}
