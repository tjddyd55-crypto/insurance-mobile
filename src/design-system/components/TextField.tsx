import { FontReady, faceFor } from '../fontFaces';
import { useContext, useMemo, useState } from 'react';
import {
  StyleSheet,
  TextInput as NativeTextInput,
  View,
  type TextInputProps as NativeTextInputProps,
  type ViewStyle,
} from 'react-native';

import {
  applyFormInputFormat,
  PHONE_INPUT_MAX_LENGTH,
  RESIDENT_NUMBER_INPUT_MAX_LENGTH,
  type FormInputFormat,
} from '../../utils/inputFormatters';
import { useAppTheme } from '../DesignSystemProvider';
import type { AppTheme } from '../themes';
import { AppText } from './AppText';

export type TextFieldProps = NativeTextInputProps & {
  label?: string;
  error?: string;
  helperText?: string;
  required?: boolean;
  containerStyle?: ViewStyle;
  /** Web SSOT FormInput format — as-you-type display formatting */
  format?: FormInputFormat;
};

export function TextField({
  label,
  error,
  helperText,
  required = false,
  containerStyle,
  style,
  onFocus,
  onBlur,
  onChangeText,
  format,
  maxLength,
  editable = true,
  ...rest
}: TextFieldProps) {
  const ready = useContext(FontReady);
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [focused, setFocused] = useState(false);
  const resolvedMaxLength =
    maxLength ??
    (format === 'phone'
      ? PHONE_INPUT_MAX_LENGTH
      : format === 'residentNumber'
        ? RESIDENT_NUMBER_INPUT_MAX_LENGTH
        : undefined);

  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? (
        <AppText variant="label" color="textSecondary">
          {label}
          {required ? <AppText color="danger"> *</AppText> : null}
        </AppText>
      ) : null}
      <NativeTextInput
        {...rest}
        accessibilityLabel={rest.accessibilityLabel ?? label}
        accessibilityState={{ disabled: !editable }}
        placeholderTextColor={theme.colors.textMuted}
        selectionColor={theme.colors.primary}
        editable={editable}
        maxLength={resolvedMaxLength}
        style={[
          styles.input,
          ready ? faceFor('500') : null,
          rest.multiline && styles.multiline,
          focused && styles.inputFocused,
          error && styles.inputError,
          !editable && styles.inputDisabled,
          style,
        ]}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        onChangeText={(value) => {
          if (!onChangeText) return;
          onChangeText(format ? applyFormInputFormat(format, value) : value);
        }}
      />
      {error ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : helperText ? (
        <AppText variant="caption">{helperText}</AppText>
      ) : null}
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    wrap: { gap: theme.spacing.sm },
    input: {
      minHeight: theme.controlSize.md,
      borderWidth: 1,
      borderColor: theme.colors.inputBorder,
      borderRadius: theme.radius.md,
      paddingHorizontal: theme.spacing.md,
      backgroundColor: theme.colors.inputBackground,
      color: theme.colors.text,
      fontSize: theme.typography.body.fontSize,
      textAlignVertical: 'center',
      paddingVertical: theme.spacing.xs,
    },
    inputFocused: { borderColor: theme.colors.inputFocusBorder },
    inputError: { borderColor: theme.colors.danger },
    inputDisabled: { backgroundColor: theme.colors.disabledBackground, color: theme.colors.textDisabled },
    multiline: {
      minHeight: 112,
      paddingVertical: theme.spacing.md,
      textAlignVertical: 'top',
    },
  });
}
