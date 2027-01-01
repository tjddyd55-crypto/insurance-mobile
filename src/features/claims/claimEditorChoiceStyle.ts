import type { TextStyle, ViewStyle } from "react-native";

import type { AppTheme } from "../../design-system";

/** Claim editor only — subtle selected state for radio/checkbox-style choices. */
export function claimEditorChoiceSurface(
  theme: AppTheme,
  checked: boolean,
): ViewStyle {
  return {
    backgroundColor: theme.colors.surface,
    borderColor: checked ? theme.colors.text : theme.colors.border,
    borderWidth: 1,
  };
}

/** Claim editor only — selected choice label emphasis without global typography changes. */
export function claimEditorChoiceLabelStyle(_checked: boolean): TextStyle {
  return { fontWeight: "600" };
}