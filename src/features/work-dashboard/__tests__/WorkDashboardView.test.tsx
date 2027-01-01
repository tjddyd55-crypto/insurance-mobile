import type { ComponentProps } from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { AuthUser } from '../../../api/authApi';
import { DesignSystemProvider } from '../../../design-system';
import type { WorkDashboardSummary } from '../api/workDashboardApi';
import { WorkDashboardView } from '../components/WorkDashboardView';
import { SECTION_LOAD_ERROR_LABEL } from '../utils/workDashboardFormat';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const user = {
  id: 'u1',
  username: 'fc01',
  role: 'USER',
  displayName: '테스트FC',
} as AuthUser;

function baseSummary(over: Partial<WorkDashboardSummary> = {}): WorkDashboardSummary {
  return {
    generatedAt: '2026-12-15T00:00:00.000Z',
    todayYmd: '2026-12-15',
    greetingDateLabel: '12월 15일 월요일',
    userDisplayName: '테스트FC',
    role: 'USER',
    sectionFlags: {
      statusCards: true,
      quickActions: false,
      customerStats: false,
      schedulePanels: true,
      claimPanels: false,
      customerAlerts: false,
      insurerNews: true,
      gaNotices: false,
      customerAppSms: false,
      consultations: false,
    },
    sections: {
      todosToday: { status: 'ok', data: { todayCount: 2, incompleteCount: 1, overdueCount: 0 } },
      scheduleToday: { status: 'ok', data: { todayCount: 1, nextScheduleLabel: null } },
      claimRequestsNew: { status: 'ok', data: { count: 0 } },
      latestInsurerNews: { status: 'error', message: 'fail' },
    },
    ...over,
  };
}

function renderView(summary: WorkDashboardSummary | null, props: Partial<ComponentProps<typeof WorkDashboardView>> = {}) {
  const onNavigate = jest.fn();
  const ui = render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemProvider>
        <WorkDashboardView
          loading={false}
          error=""
          summary={summary}
          user={user}
          onRetry={jest.fn()}
          onNavigate={onNavigate}
          {...props}
        />
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );
  return { ui, onNavigate };
}

describe('WorkDashboardView', () => {
  it('renders hero for USER', () => {
    const { ui } = renderView(baseSummary());
    expect(ui.getByText('오늘의 보험 업무')).toBeTruthy();
    expect(ui.queryByText(/안녕하세요, 테스트FC님/)).toBeNull();
    expect(ui.getByText('오늘 할 일')).toBeTruthy();
  });

  it('shows per-section failure for latest insurer news', () => {
    const { ui } = renderView(baseSummary());
    expect(ui.getByText(SECTION_LOAD_ERROR_LABEL)).toBeTruthy();
    expect(ui.getByText('최신 원수사 소식지')).toBeTruthy();
  });

  it('GA_ADMIN hides status cards', () => {
    const { ui } = renderView(
      baseSummary({
        role: 'GA_ADMIN',
        sectionFlags: {
          statusCards: false,
          quickActions: false,
          customerStats: false,
          schedulePanels: false,
          claimPanels: false,
          customerAlerts: false,
          insurerNews: true,
          gaNotices: true,
          customerAppSms: false,
          consultations: false,
        },
      }),
    );
    expect(ui.queryByText('오늘 할 일')).toBeNull();
    expect(ui.getByText('최신 원수사 소식지')).toBeTruthy();
  });

  it('invokes onNavigate for today task panel action', () => {
    const { ui, onNavigate } = renderView(baseSummary());
    fireEvent.press(ui.getByLabelText('오늘 할 일 전체 보기'));
    expect(onNavigate).toHaveBeenCalledWith('/todos');
  });
});