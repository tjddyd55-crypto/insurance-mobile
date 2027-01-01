import { useMemo, type ReactNode } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import type { AuthUser } from '../../../api/authApi';
import {
  AppText,
  Badge,
  Button,
  Card,
  Inline,
  Stack,
  useAppTheme,
  useBottomSafeInset,
  type AppTheme,
} from '../../../design-system';
import type { CheckoutSummary } from '../../billing/types';
import type { WorkDashboardSummary } from '../api/workDashboardApi';
import {
  reminderWithin30NativePath,
  workDashboardNativeLinks,
  type WorkDashboardNativePath,
} from '../config/workDashboardNativeLinks';
import { canNavigateWorkDashboardTarget } from '../config/workDashboardVisibility';
import {
  SECTION_LOAD_ERROR_LABEL,
  formatCount,
  joinBulletLabelParts,
  readSectionData,
  scheduleItemTimeLabel,
  todoStatusBadge,
} from '../utils/workDashboardFormat';

export type WorkDashboardViewProps = {
  loading: boolean;
  error: string;
  summary: WorkDashboardSummary | null;
  user: AuthUser | null | undefined;
  billingSummary?: CheckoutSummary | null;
  onRetry: () => void;
  onNavigate: (target: WorkDashboardNativePath) => void;
  onSmsBalancePress?: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** 홈 스크롤 안에 넣을 때 중첩 ScrollView·패딩을 줄인다. */
  layout?: 'screen' | 'embedded';
};

export function WorkDashboardView({
  loading,
  error,
  summary,
  user,
  billingSummary,
  onRetry,
  onNavigate,
  onSmsBalancePress,
  refreshing = false,
  onRefresh,
  layout = 'screen',
}: WorkDashboardViewProps) {
  const theme = useAppTheme();
  const bottomInset = useBottomSafeInset();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const flags = summary?.sectionFlags ?? {};
  const todayYmd = summary?.todayYmd ?? '';
  const sections = summary?.sections;
  const scheduleList = readSectionData<{
    items: {
      id: string;
      title: string;
      startAt: string;
      allDay: boolean;
      customerName: string | null;
      status: string;
    }[];
  }>(sections, 'todayScheduleList');
  const todosList = readSectionData<{
    items: {
      id: string;
      title: string;
      dueTime: string | null;
      status: string;
      customerName: string | null;
    }[];
  }>(sections, 'todayTodosList');
  const claims = readSectionData<{ newIntake: number; processing: number; drafts: number }>(
    sections,
    'insuranceClaims',
  );
  const alerts = readSectionData<{ birthdayToday: number; ageWithin30: number; expiryWithin30: number }>(
    sections,
    'customerAlerts',
  );
  const insurerNews = readSectionData<{
    items: { id: string; title: string; companyLabel: string; dateLabel: string; isNew: boolean }[];
  }>(sections, 'latestInsurerNews');
  const gaNotices = readSectionData<{
    items: { id: number; title: string; dateLabel: string; isNew: boolean }[];
  }>(sections, 'gaNotices');
  const appSms = readSectionData<{ unreadCustomerMessages: number; scheduledSms: number }>(
    sections,
    'customerAppSms',
  );
  const consultations = readSectionData<{
    items: {
      id: number;
      customerId: number;
      customerName: string;
      summary: string;
      consultationDate: string | null;
    }[];
  }>(sections, 'recentConsultations');

  const nav = (target: WorkDashboardNativePath) => canNavigateWorkDashboardTarget(target, user, billingSummary);
  const ageWithin30Href = todayYmd ? reminderWithin30NativePath() : undefined;
  const expiryWithin30Href = todayYmd ? reminderWithin30NativePath() : undefined;
  const sectionFailed = (key: string) => sections?.[key]?.status === 'error';

  const body = (
      <Stack gap="md">
        <Stack gap="xs">
          <AppText variant="title">오늘의 보험 업무</AppText>
        </Stack>

        {error ? (
          <Card variant="outlined" style={styles.errorBanner}>
            <Stack gap="sm">
              <AppText color="danger">{error}</AppText>
              <Button label="다시 시도" size="sm" variant="secondary" onPress={onRetry} />
            </Stack>
          </Card>
        ) : null}

        {loading && !summary ? (
          <AppText variant="caption" color="textMuted">
            업무 현황을 불러오는 중…
          </AppText>
        ) : null}

        {flags.quickActions ? (
          <Card variant="outlined" style={{ gap: theme.spacing.sm }}>
            <AppText variant="heading">빠른 업무</AppText>
            <View style={styles.quickGrid}>
              <QuickButton
                label="고객 등록"
                enabled={nav(workDashboardNativeLinks.quickCustomerRegister)}
                onPress={() => onNavigate(workDashboardNativeLinks.quickCustomerRegister)}
                styles={styles}
              />
              <QuickButton label="상담 기록" enabled={nav(workDashboardNativeLinks.recentConsultations)}
                onPress={() => onNavigate(workDashboardNativeLinks.recentConsultations)} styles={styles} />
              <QuickButton
                label="청구하기"
                enabled={nav(workDashboardNativeLinks.quickClaimNew)}
                onPress={() => onNavigate(workDashboardNativeLinks.quickClaimNew)}
                styles={styles}
              />
              <QuickButton
                label="문자 발송"
                enabled={nav(workDashboardNativeLinks.quickSms)}
                onPress={() => onNavigate(workDashboardNativeLinks.quickSms)}
                styles={styles}
              />
              
            </View>
          </Card>
        ) : null}

        {flags.schedulePanels ? (
          <>
            <Panel
              title="오늘의 일정"
              onViewAll={
                todayYmd && nav(workDashboardNativeLinks.scheduleTodayAll(todayYmd))
                  ? () => onNavigate(workDashboardNativeLinks.scheduleTodayAll(todayYmd))
                  : undefined
              }
              styles={styles}
            >
              {!scheduleList?.items?.length ? (
                <AppText variant="caption" color="textMuted">
                  {sectionFailed('todayScheduleList') ? SECTION_LOAD_ERROR_LABEL : '오늘 예정된 일정이 없습니다.'}
                </AppText>
              ) : (
                scheduleList.items.map((item) => (
                  <ListRow
                    key={item.id}
                    left={scheduleItemTimeLabel(item.startAt, item.allDay)}
                    title={item.title}
                    meta={item.customerName}
                    badge={item.status || '예정'}
                    badgeTone="muted"
                    styles={styles}
                  />
                ))
              )}
            </Panel>
            <Panel
              title="오늘 할 일"
              onViewAll={
                nav(workDashboardNativeLinks.todosTodayAll)
                  ? () => onNavigate(workDashboardNativeLinks.todosTodayAll)
                  : undefined
              }
              styles={styles}
            >
              {!todosList?.items?.length ? (
                <AppText variant="caption" color="textMuted">
                  {sectionFailed('todayTodosList') ? SECTION_LOAD_ERROR_LABEL : '오늘 마감 할 일이 없습니다.'}
                </AppText>
              ) : (
                todosList.items.map((item) => {
                  const badge = todoStatusBadge(item.status, todayYmd, todayYmd);
                  return (
                    <ListRow
                      key={item.id}
                      title={item.title}
                      meta={item.customerName}
                      badge={badge.label}
                      badgeTone={badge.tone}
                      styles={styles}
                    />
                  );
                })
              )}
            </Panel>
          </>
        ) : null}

        {flags.claimPanels ? (
          <Panel
            title="보험금 청구"
            onViewAll={
              nav(workDashboardNativeLinks.insuranceClaimDrafts)
                ? () => onNavigate(workDashboardNativeLinks.insuranceClaimDrafts)
                : undefined
            }
            styles={styles}
          >
            <SummaryRow
              label="신규 접수"
              count={claims?.newIntake}
              unit="건"
              unavailable={sectionFailed('insuranceClaims')}
              enabled={nav(workDashboardNativeLinks.insuranceClaimNewIntake)}
              onPress={() => onNavigate(workDashboardNativeLinks.insuranceClaimNewIntake)}
              styles={styles}
            />
            <SummaryRow
              label="처리 중"
              count={claims?.processing}
              unit="건"
              unavailable={sectionFailed('insuranceClaims')}
              enabled={nav(workDashboardNativeLinks.insuranceClaimProcessing)}
              onPress={() => onNavigate(workDashboardNativeLinks.insuranceClaimProcessing)}
              styles={styles}
            />
            <SummaryRow
              label="작성 중"
              count={claims?.drafts}
              unit="건"
              unavailable={sectionFailed('insuranceClaims')}
              enabled={nav(workDashboardNativeLinks.insuranceClaimDrafts)}
              onPress={() => onNavigate(workDashboardNativeLinks.insuranceClaimDrafts)}
              styles={styles}
            />
          </Panel>
        ) : null}

        {flags.consultations ? (
          <Panel
            title="최근 고객 상담"
            onViewAll={
              nav(workDashboardNativeLinks.recentConsultations)
                ? () => onNavigate(workDashboardNativeLinks.recentConsultations)
                : undefined
            }
            styles={styles}
          >
            {!consultations?.items?.length ? (
              <AppText variant="caption" color="textMuted">
                {sectionFailed('recentConsultations') ? SECTION_LOAD_ERROR_LABEL : '최근 상담 기록이 없습니다.'}
              </AppText>
            ) : (
              consultations.items.map((item) => {
                const path = workDashboardNativeLinks.consultationDetail(item.customerId);
                const enabled = nav(path);
                return (
                  <Inline key={item.id} justify="space-between" align="flex-start" gap="sm" style={styles.listRow}>
                    <View style={styles.listBody}>
                      <AppText variant="bodyStrong" numberOfLines={2}>
                        {joinBulletLabelParts(item.customerName, item.summary || '상담')}
                      </AppText>
                      {item.consultationDate ? (
                        <AppText variant="caption" color="textMuted">
                          {shortDate(item.consultationDate)}
                        </AppText>
                      ) : null}
                    </View>
                    <Button
                      label="보기"
                      size="sm"
                      variant="ghost"
                      disabled={!enabled}
                      onPress={() => onNavigate(path)}
                    />
                  </Inline>
                );
              })
            )}
          </Panel>
        ) : null}
        {flags.customerAlerts ? (
          <Panel
            title="고객 관리 알림"
            onViewAll={
              nav(workDashboardNativeLinks.customersAll)
                ? () => onNavigate(workDashboardNativeLinks.customersAll)
                : undefined
            }
            styles={styles}
          >
            <SummaryRow
              label="오늘 생일"
              count={alerts?.birthdayToday}
              unit="명"
              unavailable={sectionFailed('customerAlerts')}
              enabled={nav(workDashboardNativeLinks.birthdayToday)}
              onPress={() => onNavigate(workDashboardNativeLinks.birthdayToday)}
              styles={styles}
            />
            <SummaryRow
              label="30일 내 상령일"
              count={alerts?.ageWithin30}
              unit="명"
              unavailable={sectionFailed('customerAlerts')}
              enabled={Boolean(ageWithin30Href && nav(ageWithin30Href))}
              onPress={() => ageWithin30Href && onNavigate(ageWithin30Href)}
              styles={styles}
            />
            <SummaryRow
              label="30일 내 보험 만기"
              count={alerts?.expiryWithin30}
              unit="명"
              unavailable={sectionFailed('customerAlerts')}
              enabled={Boolean(expiryWithin30Href && nav(expiryWithin30Href))}
              onPress={() => expiryWithin30Href && onNavigate(expiryWithin30Href)}
              styles={styles}
            />
          </Panel>
        ) : null}

        {flags.insurerNews ? (
          <Panel
            title="최신 원수사 소식지"
            onViewAll={
              nav(workDashboardNativeLinks.insurerNewsAll)
                ? () => onNavigate(workDashboardNativeLinks.insurerNewsAll)
                : undefined
            }
            styles={styles}
          >
            {!insurerNews?.items?.length ? (
              <AppText variant="caption" color="textMuted">
                {sectionFailed('latestInsurerNews') ? SECTION_LOAD_ERROR_LABEL : '표시할 소식지가 없습니다.'}
              </AppText>
            ) : (
              insurerNews.items.map((item) => (
                <NewsRow
                  key={item.id}
                  title={joinBulletLabelParts(item.companyLabel, item.title)}
                  dateLabel={item.dateLabel}
                  isNew={item.isNew}
                  styles={styles}
                />
              ))
            )}
          </Panel>
        ) : null}

        {flags.gaNotices ? (
          <Panel title="GA·지점 공지" onViewAll={undefined} styles={styles}>
            {!gaNotices?.items?.length ? (
              <AppText variant="caption" color="textMuted">
                {sectionFailed('gaNotices') ? SECTION_LOAD_ERROR_LABEL : '게시된 공지가 없습니다.'}
              </AppText>
            ) : (
              gaNotices.items.map((item) => (
                <NewsRow
                  key={item.id}
                  title={item.title}
                  dateLabel={item.dateLabel}
                  isNew={item.isNew}
                  styles={styles}
                />
              ))
            )}
          </Panel>
        ) : null}

        {flags.customerAppSms ? (
          <Panel
            title="고객앱·문자"
            onViewAll={
              nav(workDashboardNativeLinks.quickSms) ? () => onNavigate(workDashboardNativeLinks.quickSms) : undefined
            }
            styles={styles}
          >
            <SummaryRow
              label="읽지 않은 고객 메시지"
              count={appSms?.unreadCustomerMessages}
              unit="건"
              unavailable={sectionFailed('customerAppSms')}
              enabled={nav(workDashboardNativeLinks.unreadCustomerMessages)}
              onPress={() => onNavigate(workDashboardNativeLinks.unreadCustomerMessages)}
              styles={styles}
            />
            <SummaryRow
              label="예약 문자"
              count={appSms?.scheduledSms}
              unit="건"
              unavailable={sectionFailed('customerAppSms')}
              enabled={nav(workDashboardNativeLinks.scheduledSms)}
              onPress={() => onNavigate(workDashboardNativeLinks.scheduledSms)}
              styles={styles}
            />
            <Inline justify="space-between" align="center" style={styles.summaryRow}>
              <AppText variant="body">문자 잔액</AppText>
              <Button
                label="조회하기"
                size="sm"
                variant="secondary"
                disabled={!nav(workDashboardNativeLinks.smsBalance)}
                onPress={onSmsBalancePress ?? (() => onNavigate(workDashboardNativeLinks.smsBalance))}
              />
            </Inline>
          </Panel>
        ) : null}

        
      </Stack>
  );

  if (layout === 'embedded') {
    return <View style={styles.embeddedRoot}>{body}</View>;
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: theme.spacing.xxl + bottomInset }]}
      refreshControl={
        onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined
      }
    >
      {body}
    </ScrollView>
  );
}

function QuickButton({
  label,
  enabled,
  onPress,
  styles,
}: {
  label: string;
  enabled: boolean;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <Pressable style={[styles.quickBtn, !enabled && styles.quickBtnDisabled]} disabled={!enabled}
      onPress={onPress} accessibilityRole="button">
      <DashboardIcon title={label} large />
      <AppText variant="caption" color="text" style={{ textAlign: 'center', fontWeight: '600' }}>{label}</AppText>
    </Pressable>
  );
}

function Panel({
  title,
  onViewAll,
  children,
  styles,
}: {
  title: string;
  onViewAll?: () => void;
  children: ReactNode;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <Card variant="outlined" style={[styles.panel, { borderColor: accent(title)[2] }]}>
      <Stack gap="sm">
        <Inline justify="space-between" align="center">
          <Inline align="center" gap="xs" style={{ flex: 1, minWidth: 0 }}><DashboardIcon title={title} /><AppText variant="heading" style={{ flexShrink: 1 }}>{title}</AppText></Inline>
          {onViewAll ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`${title} 전체 보기`} onPress={onViewAll}>
              <AppText variant="caption" color="brandStrong">
                전체 보기 ›
              </AppText>
            </Pressable>
          ) : null}
        </Inline>
        {title === '보험금 청구' ? <View style={{ flexDirection: 'row' }}>{children}</View> : children}
      </Stack>
    </Card>
  );
}

function SummaryRow({
  label,
  count,
  unit,
  unavailable,
  enabled,
  onPress,
  styles,
}: {
  label: string;
  count?: number;
  unit: string;
  unavailable?: boolean;
  enabled: boolean;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const countText = unavailable ? formatCount(null, unit) : formatCount(count, unit);
  if (['신규 접수', '처리 중', '작성 중'].includes(label)) {
    return <Pressable disabled={!enabled || unavailable} accessibilityRole="button" onPress={onPress}
      style={{ flex: 1, alignItems: 'center', gap: 5 }}>
      <AppText variant="caption">{label}</AppText>
      <AppText variant="heading" color={unavailable ? 'textMuted' : 'brandStrong'}>{countText}</AppText>
    </Pressable>;
  }
  const row = (
    <Inline justify="space-between" align="center" style={styles.summaryRow}>
      <AppText variant="body">{label}</AppText>
      <AppText variant="bodyStrong" color={unavailable ? 'textMuted' : 'brandStrong'}>
        {countText}
      </AppText>
    </Inline>
  );
  if (enabled && !unavailable) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button">
        {row}
      </Pressable>
    );
  }
  return row;
}

function ListRow({
  left,
  title,
  meta,
  badge,
  badgeTone,
  styles,
}: {
  left?: string;
  title: string;
  meta?: string | null;
  badge: string;
  badgeTone: 'done' | 'warn' | 'muted';
  styles: ReturnType<typeof createStyles>;
}) {
  const tone = badgeTone === 'done' ? 'success' : badgeTone === 'warn' ? 'warning' : 'default';
  return (
    <Inline justify="space-between" align="flex-start" gap="sm" style={styles.listRow}>
      {left ? (
        <AppText variant="caption" color="textMuted" style={styles.listTime}>
          {left}
        </AppText>
      ) : null}
      <View style={styles.listBody}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {title}
        </AppText>
        {meta ? (
          <AppText variant="caption" color="textMuted">
            {meta}
          </AppText>
        ) : null}
      </View>
      <Badge label={badge} tone={tone} />
    </Inline>
  );
}

function NewsRow({
  title,
  dateLabel,
  isNew,
  styles,
}: {
  title: string;
  dateLabel: string;
  isNew: boolean;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <Inline justify="space-between" align="flex-start" gap="sm" style={styles.listRow}>
      <View style={styles.listBody}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {title}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {dateLabel}
        </AppText>
      </View>
      {isNew ? <Badge label="NEW" tone="success" /> : null}
    </Inline>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    embeddedRoot: { width: '100%' },
    content: {
      padding: theme.spacing.lg,
    },
    errorBanner: { borderColor: theme.colors.dangerBorder },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.sm,
    },
    gridItem: { width: '48.5%' },
    metricCard: { flex: 1 },
    quickGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.sm,
    },
    quickBtn: { flex: 1, minWidth: 0, gap: 6, alignItems: 'center' },
    quickBtnDisabled: { opacity: theme.opacity.disabled },
    panel: { gap: theme.spacing.sm },
    summaryRow: {
      paddingVertical: theme.spacing.xs,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    listRow: {
      paddingVertical: theme.spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    listTime: { width: 44 },
    listBody: { flex: 1, minWidth: 0, gap: theme.spacing.xxs },
  });
}
function shortDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' })
}

const accents: Record<string, string[]> = {
  "고객 등록": [
    "#078452",
    "#dff7eb",
    "#91d8b8",
    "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"
  ],
  "상담 기록": [
    "#087fd3",
    "#e4f3ff",
    "#a6cff8",
    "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"
  ],
  "청구하기": [
    "#c96510",
    "#fff0de",
    "#f3c28e",
    "iVBORw0KGgoAAAANSUhEUgAAAFQAAABUCAMAAAArteDzAAAAolBMVEVMaXG/fwDHYxDMZhHIZBDJahXJZBDKYQ/JZA3OYQzQXBfHYw/JZBDJZBDEYhPKYxDJZBDIZRDKYBHJZBDIZBHIZA/MZgDJZRDIZRDIZQ/IZA/JZBDJZA/JZQ/IZQ7IZxDJZRDIZQ/IZA/HZRGqVQDJZA/IbRLJZQ/GZhHJZA/IZhHJZBDJZhHJZQ/JZhHKZRDJZg/KYw7HZRDJZhDIZBLJZRCzO/wqAAAANXRSTlMABC4euxj7IiYVC0Dprw1NTK0d31nnBfzdo+FboqZnL+ikQlgDZQ7gLTBLrFqwaT9DV04+HAS0go8AAAAJcEhZcwAACxMAAAsTAQCanBgAAAFySURBVFiF7ZjZcoMwDEVFMBQHEgIhadK02brvq/7/1zpFbx1sYwXPMInvq0YHJF3rQQBe/3QXnrVWOAaz5qvXDK2UjapAz9xfIEP3qY75ds5hIsZrNfODyUSMlf86Z9VOmqr6uuIzESsFdEThy6dBe0sNJkvKKhTQjJhgqV2dtm0OjumTE1toTnnDxmBIwQdb6IbyysZgQsHEFqrNSzwUfU/BW6qW1K0nyXpRkdAvUBExoMK0loU9VJqYiLIfUHBRPjgZFLiwVGt56FH2VBq81KX5RcSHCuP7hE4XiuwVFFyUD04GBS4s1VoeepQ9lQYvdWJ+ER0MFcb32dFCkX2EgovywcmgwIWlWstD/+R72qDktC0VUnBgC32kvJ9Oz3JfurMc0AFxaQu9qtNm+lPnLrc4dW5yYuKzAvqCB+haAQ2mfOZCeZZPYy4z/lb3fM2kxreaQULK6sDiXccECKpia0ecFZ83YNawbG+pUuF5OGH9Ar7Imxw3JM5FAAAAAElFTkSuQmCC"
  ],
  "문자 발송": [
    "#7743c3",
    "#f0e8ff",
    "#c8aff6",
    "iVBORw0KGgoAAAANSUhEUgAAAFQAAABUCAMAAAArteDzAAAA9lBMVEVMaXF3QsN3QsJmM8x/P793Q8J2Q8J4Q8N4Q8J2Q8N3Q8J3Q8NzRbl3QsJ3Q8N2Q8N3Q8N3Q8IAAP93P793QsN2Q8NzRcV1Q8J3Q8J4QsN3QsN4Q8V/P79xOMZ5QMJ2QsJ7RsF1QcR3Q8N2QsN0QsJ2Q8N2RMF1OsR3Q8N3RMN3QsJ3QsJ4QcJ3QcF2QsN5SMJ6R8F2Q8N2QsN2QsN3QsN3QsN2QsN3Q8N2QsF3QsJ3Q8J3QsJ1Q8R3QsJ2Q8N3Q8J1RMJ0RcR2QsJ3QcF3QcN/SMh2P792RMJVVap4Q8R3Q8J3RMJ3RMN1RMJ2QsN3RMF3QsJ3Q8PnSr1FAAAAUXRSTlMAkekFBLHoIib7/qILw17zyfYBIG+IFkzYd941DAk7+R1OQLAu30cNrx6t5Vk+txUZptlnTfzd5zbhmH5bpKNxQzBYQi8OHGUDV+BpWj+sS4f1KbT5AAAACXBIWXMAAAsTAAALEwEAmpwYAAACJElEQVRYhe3YV3uCMBQG4KOiBbV72F1rbavW7j3t3uv8/z/TRyNpAkkIgV413x08+AonhwQAsLGx+aM8NAcM01wXgrmLlSwmSLbRdoLm3SkmzmuNN98Ok5uI3j5rXqdiInrMueZSuHaS1d+6XqRlIrYp2iA7Sl9105aqV66I0aIo6aUSJMplDyn4m+vkT76ToZNEKfc3q/165KfMyal8H6n2d7h+lQsVU7NS8A03iGLxzD/7WCmfFVGOIu6dxDdP9hjAFaDoTebikc7MEkahiCP+fq2MD/K/dsUojk6MaZtDw6hEO3QEtZuLNhJioSNE3e0Vekh2Wcdc26A/2NpxxSiwF1OajyIXMkW2YFIUmLLPLqrNuWl+aOUoMA2ibK7wcQoUQmcgjOCKlCgEaiWKqPZqFPhRDZPiLolCQdlckr+MREHeXNLiaKAgaS75MOqgIGouVcNpoRA+K+WtoYlCoH7qm1gXBWbtwTwzI4nWMn0UmMktYmKMgUJoGpbdZbFQ4BcM6XwQDwXn3KONdB56XDZEgTaXao6NjQJpLuVqEB8F2MxkNpUHmKCRsWg3rrgahrE17ca1Ne3mn7dUk2zWk6E3RHnkX3iN3yFJlolS5l/Nr5Khuz3kOPgR4fLA+CPC/QEx8ZOi75habinqrKZlHjEreI0u7MnicWvjfiqq98SPXS2FChx9BDvCabd+HxsNctx6eRa2Wrlq2lJVo88kNjY2oJEf7ONl6navCYQAAAAASUVORK5CYII="
  ],
  "오늘의 일정": [
    "#087fd3",
    "#e4f3ff",
    "#a6cff8",
    "iVBORw0KGgoAAAANSUhEUgAAAFQAAABUCAMAAAArteDzAAAArlBMVEVMaXEIf9MAf9oAddcHftIIftMHf9IHftMHf9MHf9IIf9IAf78IftIIf9IGfdMGfdIIftMHftMIftIIf9MOf9QHftMIftIIf9IHf9MHf9MIf9IIftQIftIHftMAf88GfNEHf9QIftMHf9IGfNUIf9MHftIIftMIf9IIftIAZswPeNIHf9IIf9MHf9MGf9AIf9IIf9EIftIHftIIftIIf9IHftIHf9MIf9MIf9IIf9M9eEQHAAAAOXRSTlMAdA4N4XWipaoi1AT5lE1LmaOx9BLplbiA6vhZuYEQJySfqCWep/Wc8wURoFiGJlZaf+u3foOIuly9yvRiAAAACXBIWXMAAAsTAAALEwEAmpwYAAABgUlEQVRYhe2YaXODIBCGyQmNGqsxakxsmiZt7vQ++P9/rBNwJiNQR9i2M2l5vrHuvnIs6IKQxfIbNBuXjSbYpUyrRynttYAuAh16pAN0EeiyiC7QRQCzCAx0OTvRqJ/HmBDSZhFtUsHJBcd5P/pScrp1qSHu7KDWfLijAAZjleYHBaJQnYL6yfo6l0S3UE1KF9K6u/zBMCG6q0+SIY/NNoJon9tfHZM8dfY82hd8ct5Pxyz5nRFrPQo+MbM+IzNRNGEtT/AJmPXW9JS6Ya2g8sXa56l6aLhk1T7564gi3W9ULVFd/oZoeGFIWCEKxIqe9ZyGP5FSGP3rbYqtqBF2TqlNKVQnJ2xK1cPuKGp3FKqTE7WxKUXl2QtKFZ826oovZtbEVFRdm6alKlqXNa+iXwRzUe/vjVTXb+p6PypuJkYTos37E4/NrsS3zeA/0ktpCIcBVHN1LU/MGCp6r5ruHaivq516EecL47u+bKkYe8HGT73jraQW2Et9ad0tFvSNfALDjYO1ipyOCgAAAABJRU5ErkJggg=="
  ],
  "오늘 할 일": [
    "#c96510",
    "#fff0de",
    "#f3c28e",
    "iVBORw0KGgoAAAANSUhEUgAAAFQAAABUCAMAAAArteDzAAAAt1BMVEVMaXHJZQ/IZQ/IZRDIZRC/fwDJZA/JZBDIZA/IZQ/IZRDKYxDIZQ/GYw7JZg/IZQ/HZhHIZhHJZBDJZBDIZA/JZBDIZRDIZBDIZRDJZA/IZBDIZBHJZQ/HZRHMZgDJZA3IZRDIZBDHZw3IZA/JZRDDaQ/KYQ/IZRDJZA/JZg/JZA/GYw7IZA/JZRDIZA/JZA/PXw/KYg3KYxDIZA/IZBDIZQ/IZBDIZRDIZRDJZhHJZRDJZA7JZRD7uz7wAAAAPHRSTlMAlHH+eQRyqqV0+U2jEmT0PEvp7pW5uHrqgfhZgFgFJp89JfWeESKop3PzJJGcoIYQJ1y3f4PrfohaulYZMX7cAAAACXBIWXMAAAsTAAALEwEAmpwYAAAB20lEQVRYhe3YWVODMBAA4ACSkt4Hrb0vW7W1h/U+9v//LscAHQwp5OpDHfZxdT+XBHacRSiPPM4YlVLP9wqS4fm9UuUkedgVQTGK0wnf/LwBjagNeOYTaAZHPWj1SXudJ9CdrgmwSNx7MfhBsyN7+YVCpxnU9pcMWgryry5SCHcfVDeYfC/oU8lEyO3S8hcm7dPss5qJUJuWW0y2TLP3qugdLS8zWY9mPVWUX+7lKPzXM3VvXeNotQWtqmGU/P6+UzeKEvjzYRpBCZhHSWiafHwSzfoVMobiyLxCxlCcNLVRzDF1UcwzNVHMNfVQzDe1UHzCFETd2AhKvp8EqaDV+AjKNoXQusOpTTGFUItTnWbKoEAETYnHh5iQbopd1IoxMkzBV8qOlOvU91MORXE10xT+ouyjmm2Kf6YksjLOUwpFx16z+pQaKESwT7kpZYv1KTn6iFCfsvPUFulTekjbDoBjZ5jSk3+22cwu/J/eeOQo5GeKLvWVKp9jieDTbMfsumOotZgZB4uZdyYdrpD2Sur4g79CqoTLrm5bftn19RbU9h/ZvzYF7dgmHmFS0zXXD8mDGeii37zjHmn1uh7xL3G+UF4f97ecZw9j2Rha8otua9hI3HseeSCD8QMleXrfAmmhWAAAAABJRU5ErkJggg=="
  ],
  "보험금 청구": [
    "#7743c3",
    "#f0e8ff",
    "#c8aff6",
    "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"
  ],
  "최근 고객 상담": [
    "#078452",
    "#dff7eb",
    "#91d8b8",
    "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"
  ]
}
function accent(title: string) {
  return accents[title] ?? accents[({'고객 관리 알림':'고객 등록','고객앱·문자':'문자 발송','GA·지점 공지':'상담 기록'} as Record<string,string>)[title] ?? '청구하기']
}

function DashboardIcon({ title, large }: { title: string; large?: boolean }) {
  const [,backgroundColor,,png] = accent(title);
  const size = large ? 50 : 32;
  return <View style={{ backgroundColor, width: size, height: size, borderRadius: large ? 14 : 9, alignItems: 'center', justifyContent: 'center' }}>
    <Image source={{ uri: 'data:image/png;base64,' + png }} style={{ width: large ? 27 : 19, height: large ? 27 : 19 }} />
  </View>;
}
