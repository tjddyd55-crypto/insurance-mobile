import { useMemo, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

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
  const displayName =
    summary?.userDisplayName?.trim() || user?.displayName?.trim() || user?.username?.trim() || 'FC';

  const todos = readSectionData<{ todayCount: number; incompleteCount: number; overdueCount: number }>(
    sections,
    'todosToday',
  );
  const scheduleMeta = readSectionData<{ todayCount: number; nextScheduleLabel: string | null }>(
    sections,
    'scheduleToday',
  );
  const claimNew = readSectionData<{ count: number }>(sections, 'claimRequestsNew');
  const unreadNews = readSectionData<{ count: number }>(sections, 'unreadNewsletters');
  const customerStats = readSectionData<{
    total: number;
    contracted: number;
    uncontracted: number;
    appLinked: number;
  }>(sections, 'customerStats');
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
          <AppText variant="caption" color="textMuted">
            {summary?.greetingDateLabel ?? '—'}
          </AppText>
          <AppText variant="title">오늘의 보험 업무</AppText>
          {layout !== 'embedded' && (
            <AppText variant="body">
              안녕하세요, {displayName}님. 오늘 처리할 업무를 확인하세요.
            </AppText>
          )}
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

        {flags.statusCards ? (
          <View style={styles.grid}>
            <StatusCard
              title="오늘 할 일"
              count={todos?.todayCount}
              unit="건"
              foot={
                sectionFailed('todosToday')
                  ? SECTION_LOAD_ERROR_LABEL
                  : todos
                    ? `미완료 ${todos.incompleteCount}건 · 기한 초과 ${todos.overdueCount}건`
                    : undefined
              }
              footWarn={!sectionFailed('todosToday')}
              accent
              unavailable={sectionFailed('todosToday')}
              loading={loading}
              onPress={
                nav(workDashboardNativeLinks.todosToday)
                  ? () => onNavigate(workDashboardNativeLinks.todosToday)
                  : undefined
              }
              styles={styles}
            />
            <StatusCard
              title="오늘 일정"
              count={scheduleMeta?.todayCount}
              unit="건"
              foot={
                sectionFailed('scheduleToday')
                  ? SECTION_LOAD_ERROR_LABEL
                  : scheduleMeta?.nextScheduleLabel
                    ? `다음 일정 ${scheduleMeta.nextScheduleLabel}`
                    : '다음 일정 없음'
              }
              unavailable={sectionFailed('scheduleToday')}
              loading={loading}
              onPress={
                todayYmd && nav(workDashboardNativeLinks.scheduleToday(todayYmd))
                  ? () => onNavigate(workDashboardNativeLinks.scheduleToday(todayYmd))
                  : undefined
              }
              styles={styles}
            />
            <StatusCard
              title="신규 청구 요청"
              count={claimNew?.count}
              unit="건"
              foot={sectionFailed('claimRequestsNew') ? SECTION_LOAD_ERROR_LABEL : '확인 대기 중'}
              footWarn={!sectionFailed('claimRequestsNew')}
              accent
              unavailable={sectionFailed('claimRequestsNew')}
              loading={loading}
              onPress={
                nav(workDashboardNativeLinks.claimRequestsNew)
                  ? () => onNavigate(workDashboardNativeLinks.claimRequestsNew)
                  : undefined
              }
              styles={styles}
            />
            <StatusCard
              title="읽지 않은 소식지"
              count={unreadNews?.count}
              unit="건"
              foot={sectionFailed('unreadNewsletters') ? SECTION_LOAD_ERROR_LABEL : '새 소식 확인'}
              unavailable={sectionFailed('unreadNewsletters')}
              loading={loading}
              onPress={
                nav(workDashboardNativeLinks.unreadNewsletters)
                  ? () => onNavigate(workDashboardNativeLinks.unreadNewsletters)
                  : undefined
              }
              styles={styles}
            />
          </View>
        ) : null}

        {flags.quickActions ? (
          <Stack gap="sm">
            <AppText variant="heading">빠른 업무</AppText>
            <View style={styles.quickGrid}>
              <QuickButton
                label="고객 등록"
                enabled={nav(workDashboardNativeLinks.quickCustomerRegister)}
                onPress={() => onNavigate(workDashboardNativeLinks.quickCustomerRegister)}
                styles={styles}
              />
              <QuickButton
                label="신규 청구"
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
              <QuickButton
                label="일정 등록"
                enabled={nav('/schedule')}
                onPress={() =>
                  onNavigate(
                    todayYmd
                      ? workDashboardNativeLinks.quickScheduleNew(todayYmd)
                      : { pathname: '/schedule', params: { create: '1' } },
                  )
                }
                styles={styles}
              />
            </View>
          </Stack>
        ) : null}

        {flags.customerStats ? (
          <Stack gap="sm">
            <BlockHeader
              title="고객 현황"
              linkLabel="고객관리 ›"
              onLinkPress={
                nav(workDashboardNativeLinks.customersAll)
                  ? () => onNavigate(workDashboardNativeLinks.customersAll)
                  : undefined
              }
            />
            <View style={styles.grid}>
              <MetricCard
                title="전체 고객"
                count={customerStats?.total}
                unit="명"
                sub="내 등록 고객"
                unavailable={sectionFailed('customerStats')}
                loading={loading}
                enabled={nav(workDashboardNativeLinks.customersAll)}
                onPress={() => onNavigate(workDashboardNativeLinks.customersAll)}
                styles={styles}
              />
              <MetricCard
                title="계약 고객"
                count={customerStats?.contracted}
                unit="명"
                sub="계약 고객 목록"
                unavailable={sectionFailed('customerStats')}
                loading={loading}
                enabled={nav(workDashboardNativeLinks.customersContracted)}
                onPress={() => onNavigate(workDashboardNativeLinks.customersContracted)}
                styles={styles}
              />
              <MetricCard
                title="미계약 고객"
                count={customerStats?.uncontracted}
                unit="명"
                sub="미계약 고객 목록"
                unavailable={sectionFailed('customerStats')}
                loading={loading}
                enabled={nav(workDashboardNativeLinks.customersUncontracted)}
                onPress={() => onNavigate(workDashboardNativeLinks.customersUncontracted)}
                styles={styles}
              />
              <MetricCard
                title="고객앱 연결"
                count={customerStats?.appLinked}
                unit="명"
                sub="연결 고객 목록"
                unavailable={sectionFailed('customerStats')}
                loading={loading}
                enabled={nav(workDashboardNativeLinks.customersAppLinked)}
                onPress={() => onNavigate(workDashboardNativeLinks.customersAppLinked)}
                styles={styles}
              />
            </View>
          </Stack>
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
              title="오늘의 할 일"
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
              label="작성 중인 청구서"
              count={claims?.drafts}
              unit="건"
              unavailable={sectionFailed('insuranceClaims')}
              enabled={nav(workDashboardNativeLinks.insuranceClaimDrafts)}
              onPress={() => onNavigate(workDashboardNativeLinks.insuranceClaimDrafts)}
              styles={styles}
            />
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
                          {item.consultationDate}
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

function BlockHeader({
  title,
  linkLabel,
  onLinkPress,
}: {
  title: string;
  linkLabel: string;
  onLinkPress?: () => void;
}) {
  return (
    <Inline justify="space-between" align="center">
      <AppText variant="heading">{title}</AppText>
      {onLinkPress ? (
        <Pressable accessibilityRole="button" onPress={onLinkPress}>
          <AppText variant="caption" color="brandStrong">
            {linkLabel}
          </AppText>
        </Pressable>
      ) : null}
    </Inline>
  );
}

function StatusCard({
  title,
  count,
  unit,
  foot,
  footWarn,
  accent,
  unavailable,
  loading,
  onPress,
  styles,
}: {
  title: string;
  count?: number;
  unit: string;
  foot?: string;
  footWarn?: boolean;
  accent?: boolean;
  unavailable?: boolean;
  loading: boolean;
  onPress?: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const valueText =
    loading && count == null && !unavailable
      ? '—'
      : unavailable
        ? '-'
        : formatCount(count ?? 0, '').replace(/ $/, '');
  const body = (
    <Card variant="outlined" style={styles.metricCard}>
      <Stack gap="xxs">
        <AppText variant="caption" color="textMuted">
          {title}
        </AppText>
        <AppText variant="title" color={accent ? 'brandStrong' : undefined}>
          {valueText}
          <AppText variant="bodyStrong"> {unit}</AppText>
        </AppText>
        {foot ? (
          <AppText variant="caption" color={footWarn ? 'warning' : 'textMuted'}>
            {foot}
          </AppText>
        ) : null}
      </Stack>
    </Card>
  );
  if (onPress) {
    return (
      <Pressable style={styles.gridItem} onPress={onPress} accessibilityRole="button">
        {body}
      </Pressable>
    );
  }
  return <View style={styles.gridItem}>{body}</View>;
}

function MetricCard({
  title,
  count,
  unit,
  sub,
  unavailable,
  loading,
  enabled,
  onPress,
  styles,
}: {
  title: string;
  count?: number;
  unit: string;
  sub: string;
  unavailable?: boolean;
  loading: boolean;
  enabled: boolean;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const valueText =
    loading && count == null && !unavailable
      ? '—'
      : unavailable
        ? '-'
        : formatCount(count ?? 0, '').replace(/ $/, '');
  const inner = (
    <Card variant="outlined" style={styles.metricCard}>
      <Stack gap="xxs">
        <AppText variant="caption" color="textMuted">
          {title}
        </AppText>
        <AppText variant="title">
          {valueText}
          <AppText variant="bodyStrong"> {unit}</AppText>
        </AppText>
        <AppText variant="caption" color="textMuted">
          {unavailable ? SECTION_LOAD_ERROR_LABEL : sub}
        </AppText>
      </Stack>
    </Card>
  );
  if (enabled) {
    return (
      <Pressable style={styles.gridItem} onPress={onPress} accessibilityRole="button">
        {inner}
      </Pressable>
    );
  }
  return <View style={styles.gridItem}>{inner}</View>;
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
  if (!enabled) {
    return (
      <View style={[styles.quickBtn, styles.quickBtnDisabled]}>
        <AppText variant="caption" color="textMuted">
          {label}
        </AppText>
      </View>
    );
  }
  return (
    <Pressable style={styles.quickBtn} onPress={onPress} accessibilityRole="button">
      <AppText variant="bodyStrong">{label}</AppText>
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
    <Card variant="outlined" style={styles.panel}>
      <Stack gap="sm">
        <Inline justify="space-between" align="center">
          <AppText variant="heading">{title}</AppText>
          {onViewAll ? (
            <Pressable accessibilityRole="button" onPress={onViewAll}>
              <AppText variant="caption" color="brandStrong">
                전체 보기 ›
              </AppText>
            </Pressable>
          ) : null}
        </Inline>
        {children}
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
    quickBtn: {
      width: '48.5%',
      minHeight: 44,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: theme.spacing.sm,
    },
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