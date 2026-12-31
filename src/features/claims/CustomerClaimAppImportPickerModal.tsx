import { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import {
  AppText,
  Button,
  Card,
  Inline,
  ModalShell,
  Stack,
  useAppTheme,
  type AppTheme,
} from "../../design-system";
import { formatClaimDate } from "./claimsModel";

export type CustomerClaimAppRequestRow = {
  id: number;
  title: string | null;
  submittedAt: string | null;
  files: { id: number }[];
};

export function CustomerClaimAppImportPickerModal({
  open,
  requests,
  busy,
  onClose,
  onSelect,
}: {
  open: boolean;
  requests: CustomerClaimAppRequestRow[];
  busy: boolean;
  onClose: () => void;
  onSelect: (requestId: number) => void;
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <ModalShell
      open={open}
      title="고객 청구 불러오기"
      subtitle={`${requests.length}건`}
      scroll
      busy={busy}
      onRequestClose={onClose}
      headerAction={
        <Button label="닫기" size="sm" variant="ghost" disabled={busy} onPress={onClose} />
      }
    >
      <Stack gap="sm">
        {requests.map((row) => (
          <Card key={row.id} variant="outlined">
            <Inline justify="space-between" align="center">
              <View style={styles.copy}>
                <AppText variant="bodyStrong" numberOfLines={2}>
                  {row.title ?? "청구 접수"}
                </AppText>
                <AppText variant="caption">
                  접수일 {formatClaimDate(row.submittedAt)} · 파일 {row.files.length}개
                </AppText>
              </View>
              <Button
                label="선택"
                size="sm"
                disabled={busy}
                onPress={() => onSelect(row.id)}
              />
            </Inline>
          </Card>
        ))}
      </Stack>
    </ModalShell>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    copy: { flex: 1, minWidth: 0, marginRight: theme.spacing.sm },
  });
}