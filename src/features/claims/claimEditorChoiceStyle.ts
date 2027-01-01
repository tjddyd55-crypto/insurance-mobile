import type { TextStyle, ViewStyle } from "react-native";

import type { AppTheme } from "../../design-system";

/** Claim editor only — subtle selected state for radio/checkbox-style choices. */
export function claimEditorChoiceSurface(
  theme: AppTheme,
  checked: boolean,
): ViewStyle {
  if (!checked) return {};
  return {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.text,
    borderWidth: 1,
  };
}

/** Claim editor only — selected choice label emphasis without global typography changes. */
export function claimEditorChoiceLabelStyle(checked: boolean): TextStyle {
  return checked ? { fontWeight: "700" } : { fontWeight: "500" };
}