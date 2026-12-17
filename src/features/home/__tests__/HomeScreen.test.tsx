import { render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DesignSystemProvider } from '../../../design-system';
import { HomeScreen } from '../HomeScreen';
import * as workDashboardApi from '../../work-dashboard/api/workDashboardApi';
import { getCheckoutSummary } from '../../billing/billingApi';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useFocusEffect: (cb: () => void) => cb(),
}));

jest.mock('../../../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../../../navigation/useRootBackExit', () => ({
  useRootBackExit: jest.fn(),
}));

jest.mock('../../../navigation/useNativeMenu', () => ({
  useNativeMenu: () => [
    {
      id: 'main',
      label: '업무',
      children: [{ id: 'customers', label: '고객 관리', nativePath: '/customers', mode: 'NATIVE' }],
    },
  ],
}));

jest.mock('../../../components/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

jest.mock('../../../config/environment', () => ({
  getEnvironmentConfig: () => ({
    appDisplayName: 'ONE FC',
    isDevApp: false,
  }),
}));

jest.mock('../../billing/billingApi', () => ({
  ...jest.requireActual('../../billing/billingApi'),
  getCheckoutSummary: jest.fn(),
}));

jest.mock('../../work-dashboard/api/workDashboardApi', () => ({
  ...jest.requireActual('../../work-dashboard/api/workDashboardApi'),
  fetchWorkDashboardSummary: jest.fn(),
}));

const { useAuth } = jest.requireMock('../../../auth/AuthProvider') as {
  useAuth: jest.Mock;
};

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function baseSummary(): workDashboardApi.WorkDashboardSummary {
  return {
    generatedAt: '2026-12-15T00:00:00Z',
    todayYmd: '2026-12-15',
    greetingDateLabel: '2026년 12월 15일',
    userDisplayName: '테스트 FC',
    role: 'USER',
    sectionFlags: { statusCards: true, quickActions: true },
    sections: {},
  };
}

function renderHome() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemProvider>
          <HomeScreen />
        </DesignSystemProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(workDashboardApi.fetchWorkDashboardSummary).mockResolvedValue(baseSummary());
  jest.mocked(getCheckoutSummary).mockResolvedValue(null as never);
});

describe('HomeScreen work dashboard landing', () => {
  it('USER sees embedded dashboard and no home entry card', async () => {
    useAuth.mockReturnValue({
      user: { id: '1', role: 'USER', username: 'fc1', displayName: 'FC' },
      token: 't',
    });
    const ui = renderHome();
    expect(await ui.findByText('오늘의 보험 업무')).toBeTruthy();
    expect(ui.queryByText(/안녕하세요/)).toBeNull();
    expect(ui.queryByText('업무')).toBeNull();
    expect(ui.queryByLabelText('업무 대시보드 열기')).toBeNull();
    expect(workDashboardApi.fetchWorkDashboardSummary).toHaveBeenCalled();
  });

  it('GA_STAFF keeps home entry card without embedded dashboard headline', async () => {
    useAuth.mockReturnValue({
      user: { id: '2', role: 'GA_STAFF', username: 'staff', displayName: '직원' },
      token: 't',
    });
    const ui = renderHome();
    expect(await ui.findByLabelText('업무 대시보드 열기')).toBeTruthy();
    expect(ui.queryByText('오늘의 보험 업무')).toBeNull();
    await waitFor(() => {
      expect(workDashboardApi.fetchWorkDashboardSummary).not.toHaveBeenCalled();
    });
  });

  it('GA_ADMIN keeps classic home with entry card, not embedded dashboard', async () => {
    useAuth.mockReturnValue({
      user: { id: '3', role: 'GA_ADMIN', username: 'admin', displayName: '관리자' },
      token: 't',
    });
    const ui = renderHome();
    expect(await ui.findByLabelText('업무 대시보드 열기')).toBeTruthy();
    expect(ui.queryByText('오늘의 보험 업무')).toBeNull();
    await waitFor(() => {
      expect(workDashboardApi.fetchWorkDashboardSummary).not.toHaveBeenCalled();
    });
  });

  it('still mounts root back-exit hook on home', () => {
    const { useRootBackExit } = jest.requireMock('../../../navigation/useRootBackExit') as {
      useRootBackExit: jest.Mock;
    };
    useAuth.mockReturnValue({
      user: { id: '4', role: 'LOSS_ADJUSTER', username: 'la' },
      token: 't',
    });
    renderHome();
    expect(useRootBackExit).toHaveBeenCalled();
  });
});