import { useMemo, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
} from 'react-native';

import { useAppTheme } from '../DesignSystemProvider';
import type { AppTheme } from '../themes';
import { AppText } from './AppText';
import {
  resolveButtonContentColor,
  resolveButtonSurfaceStyle,
} from './buttonPresentation';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'action'
  | 'actionEmphasis'
  | 'selected'
  | 'danger'
  | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export type ButtonProps = Omit<PressableProps, 'children'> & {
  label: string;
  /** Mutually exclusive options only. Tabs, switches and checkboxes keep their own semantics. */
  singleChoice?: boolean;
  labelNumberOfLines?: number;
  loading?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
};

export function Button({
  label,
  singleChoice = false,
  labelNumberOfLines = 1,
  loading = false,
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  leading,
  trailing,
  disabled,
  hitSlop,
  style,
  ...rest
}: ButtonProps) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const isDisabled = Boolean(disabled || loading);
  const checked = variant === 'selected';
  const surface = resolveButtonSurfaceStyle(theme, variant);
  const contentColor = singleChoice
    ? (checked ? theme.colors.text : theme.colors.textSecondary)
    : resolveButtonContentColor(theme, variant);

  return (
    <Pressable
      accessibilityRole="button"
      // 항상 label을 넘긴다: RN Android BaseViewManager.updateViewContentDescription은 결과가 비면
      // setContentDescription을 호출하지 않아, busy=true 때 붙은 '처리 중'이 busy=false 후에도 남는다.
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      hitSlop={hitSlop ?? (size === 'sm' ? theme.interaction.compactHitSlop : undefined)}
      style={(state) => [
        styles.base,
        styles[size],
        {
          backgroundColor: surface.backgroundColor,
          borderColor: surface.borderColor,
        },
        fullWidth && styles.fullWidth,
        state.pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        typeof style === 'function' ? style(state) : style,
        singleChoice && {
          backgroundColor: theme.colors.surface,
          borderColor: checked ? theme.colors.text : theme.colors.border,
          paddingHorizontal: theme.spacing.xs,
          paddingVertical: theme.spacing.xs,
        },
      ]}
      {...rest}
      {...(singleChoice ? {
        accessibilityRole: 'radio' as const,
        accessibilityState: { disabled: isDisabled, busy: loading, checked },
      } : {})}
    >
      {loading ? (
        <ActivityIndicator color={contentColor} />
      ) : (
        <View style={styles.content}>
          {singleChoice && (
            <View accessible={false} style={{
              width: 10, height: 10, borderRadius: 5, borderWidth: 1, flexShrink: 0,
              backgroundColor: checked ? theme.colors.primary : theme.colors.surface,
              borderColor: checked ? theme.colors.primary : theme.colors.textSecondary,
            }} />
          )}
          {leading}
          <AppText
            variant={singleChoice ? 'label' : 'button'}
            style={{
              color: contentColor,
              fontWeight: '600',
              textAlign: 'center',
              flexShrink: 1,
            }}
            numberOfLines={singleChoice ? undefined : labelNumberOfLines}
          >
            {label}
          </AppText>
          {trailing}
        </View>
      )}
    </Pressable>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    base: {
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: theme.spacing.lg,
      borderWidth: 1,
    },
    sm: { minHeight: theme.controlSize.sm, paddingHorizontal: theme.spacing.md },
    md: { minHeight: theme.controlSize.md },
    lg: { minHeight: theme.controlSize.lg, paddingHorizontal: theme.spacing.xl },
    fullWidth: { alignSelf: 'stretch' },
    pressed: { opacity: theme.opacity.pressed },
    disabled: { opacity: theme.opacity.disabled },
    content: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.sm,
    },
  });
}
