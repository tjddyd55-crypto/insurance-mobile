import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppText, Button, Inline, Stack, useAppTheme } from "../../design-system";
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

  const toggle = () => {
    if (toggleDisabled) return;
    onToggle();
  };

  return (
    <Inline align="center" gap="sm" style={styles.row}>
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
          <AppText variant="body" numberOfLines={2} style={styles.fileName}>
            {file.fileName}
          </AppText>
          <Inline gap="xs" align="center">
            <AppText variant="caption" color="textSecondary">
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
        <Button
          label="미리보기"
          size="sm"
          variant="secondary"
          accessibilityLabel={`${file.fileName} 미리보기`}
          disabled={selectionDisabled}
          onPress={onPreview}
          style={styles.previewButton}
        />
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
      gap: theme.spacing.sm,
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
    previewButton: { flexShrink: 0, paddingHorizontal: theme.spacing.sm },
  });
}