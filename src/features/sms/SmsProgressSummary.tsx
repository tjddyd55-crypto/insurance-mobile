import { View } from 'react-native';
import { AppText, Stack, useAppTheme } from '../../design-system';

export type SmsProgress = {
  status: string; totalCount: number; processedCount: number; acceptedCount: number; failedCount: number;
  excludedCount: number; pendingCount?: number;
};

export function SmsProgressSummary({ data }: { data: SmsProgress }) {
  const { colors } = useAppTheme();
  const percent = data.totalCount > 0
    ? Math.min(100, Math.max(0, Math.round(100 * data.processedCount / data.totalCount))) : 0;
  const status = ({ completed: '완료', failed: '실패', cancelled: '취소', canceled: '취소' } as Record<string, string>)[data.status] ?? '처리 중';
  return (
    <Stack gap="xs">
      <AppText accessibilityLiveRegion="polite">
        {status} · 처리 {data.processedCount}/{data.totalCount} · 접수 성공 {data.acceptedCount} · 실패 {data.failedCount} · 제외 {data.excludedCount} · 남음 {data.pendingCount ?? Math.max(0, data.totalCount - data.processedCount)}
      </AppText>
      <View accessibilityRole="progressbar" accessibilityLabel="문자 발송 진행률"
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' }}>
        <View style={{ width: `${percent}%`, height: 8, backgroundColor: colors.primary }} />
      </View>
    </Stack>
  );
}
