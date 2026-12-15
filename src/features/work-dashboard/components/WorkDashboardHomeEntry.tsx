import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { AppText, Card, Inline, useAppTheme, type AppTheme } from '../../../design-system';

type Props = {
  onPress: () => void;
};

export function WorkDashboardHomeEntry({ onPress }: Props) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="업무 대시보드 열기"
      onPress={onPress}
      style={({ pressed }) => [styles.root, pressed && styles.pressed]}
    >
      <Card variant="elevated" style={styles.card}>
        <Inline justify="space-between" align="center" gap="sm">
          <View style={styles.copy}>
            <AppText variant="heading">업무 대시보드</AppText>
            <AppText variant="caption" color="textMuted">
              오늘의 보험 업무를 한눈에 확인하세요
            </AppText>
          </View>
          <View style={styles.iconPlate}>
            <SymbolView
              name={{ ios: 'square.grid.2x2.fill', android: 'dashboard' }}
              size={20}
              tintColor={theme.colors.primary}
            />
          </View>
        </Inline>
      </Card>
    </Pressable>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    root: { width: '100%' },
    card: { borderColor: theme.colors.primaryBorder },
    copy: { flex: 1, gap: theme.spacing.xxs },
    iconPlate: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: { opacity: theme.opacity.pressed },
  });
}