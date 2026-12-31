import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import {
  AppText,
  Inline,
  Stack,
  resolveButtonContentColor,
  resolveButtonSurfaceStyle,
  useAppTheme,
} from "../../design-system";
import type { AppTheme } from "../../design-system/themes";

import { claimFileTypeLabel, formatClaimFileSize } from "./claimsModel";

export type CustomerAppAttachmentFile = {
  id: number;
  fileName: string;
  contentType: string;
  fileSize?: number;
};

export function customerAppAttachmentCheckboxLabel(fileName: string, alreadyAttached: boolean) {
  return alreadyAttached ? `${fileName}, 추가됨` : fileName;
}

export function canPreviewCustomerAppAttachment(contentType: string) {
  return contentType === "application/pdf" || contentType.startsWith("image/");
}

export function CustomerAppAttachmentFileRow({
  file,
  checked,
  alreadyAttached,
  selectionDisabled,
  onToggle,
  onPreview,
}: {
  file: CustomerAppAttachmentFile;
  checked: boolean;
  alreadyAttached: boolean;
  selectionDisabled: boolean;
  onToggle: () => void;
  onPreview: () => void;
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const isChecked = checked || alreadyAttached;
  const toggleDisabled = selectionDisabled || alreadyAttached;
  const showPreview = canPreviewCustomerAppAttachment(file.contentType);
  const typeLabel = claimFileTypeLabel(file.contentType);
  const sizeLabel = typeof file.fileSize === "number" ? formatClaimFileSize(file.fileSize) : null;
  const checkboxLabel = customerAppAttachmentCheckboxLabel(file.fileName, alreadyAttached);
  const previewSurface = resolveButtonSurfaceStyle(theme, "secondary");
  const previewLabelColor = resolveButtonContentColor(theme, "secondary");

  const toggle = () => {
    if (toggleDisabled) return;
    onToggle();
  };

  return (
    <Inline align="center" gap="xs" style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={checkboxLabel}
        accessibilityState={{ checked: isChecked, disabled: toggleDisabled }}
        disabled={toggleDisabled}
        onPress={toggle}
        style={styles.selectArea}
      >
        <View style={[styles.checkbox, isChecked && styles.checkboxChecked, toggleDisabled && styles.checkboxDisabled]}>
          {isChecked ? <AppText variant="caption" style={styles.checkMark}>✓</AppText> : null}
        </View>
        <Stack gap="xxs" style={styles.labelStack}>
          <AppText variant="bodyStrong" numberOfLines={3} ellipsizeMode="middle" style={styles.fileName}>
            {file.fileName}
          </AppText>
          <Inline gap="xxs" align="center" style={styles.metaRow}>
            <AppText variant="caption" color="textSecondary" numberOfLines={1} style={styles.metaText}>
              {typeLabel}
              {sizeLabel ? ` · ${sizeLabel}` : ""}
            </AppText>
            {alreadyAttached ? (
              <AppText variant="caption" color="success">
                추가됨
              </AppText>
            ) : null}
          </Inline>
        </Stack>
      </Pressable>
      {showPreview ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${file.fileName} 보기`}
          accessibilityState={{ disabled: selectionDisabled }}
          disabled={selectionDisabled}
          hitSlop={theme.interaction.compactHitSlop}
          onPress={onPreview}
          style={({ pressed }) => [
            styles.previewButton,
            {
              backgroundColor: previewSurface.backgroundColor,
              borderColor: previewSurface.borderColor,
            },
            pressed && !selectionDisabled ? styles.previewPressed : null,
            selectionDisabled ? styles.previewDisabled : null,
          ]}
        >
          <AppText variant="caption" style={[styles.previewLabel, { color: previewLabelColor }]}>
            보기
          </AppText>
        </Pressable>
      ) : null}
    </Inline>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    row: { minWidth: 0, width: "100%" },
    selectArea: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing.xs,
      minWidth: 0,
    },
    checkbox: {
      width: 20,
      height: 20,
      borderRadius: theme.radius.xs,
      borderWidth: 1,
      borderColor: theme.colors.borderStrong,
      backgroundColor: theme.colors.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    checkboxChecked: {
      backgroundColor: theme.colors.primary,
      borderColor: theme.colors.primary,
    },
    checkboxDisabled: {
      opacity: theme.opacity.disabled,
    },
    checkMark: { color: theme.colors.onPrimary, lineHeight: 14 },
    labelStack: { flex: 1, minWidth: 0 },
    fileName: { textAlign: "left" },
    metaRow: { flexShrink: 1, minWidth: 0, flexWrap: "wrap" },
    metaText: { flexShrink: 1, minWidth: 0 },
    previewButton: {
      flexShrink: 0,
      alignSelf: "center",
      borderRadius: theme.radius.md,
      borderWidth: 1,
      paddingHorizontal: theme.spacing.xs,
      paddingVertical: theme.spacing.xxs,
      minWidth: 0,
      justifyContent: "center",
      alignItems: "center",
    },
    previewLabel: { fontWeight: "600", textAlign: "center" },
    previewPressed: { opacity: theme.opacity.pressed },
    previewDisabled: { opacity: theme.opacity.disabled },
  });
}