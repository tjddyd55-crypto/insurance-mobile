import { View } from 'react-native';

import { AppHeader } from '../../components/AppHeader';
import { ErrorState } from '../../components/ErrorState';
import { Screen } from '../../design-system';
import { WorkDashboardView } from './components/WorkDashboardView';
import { useWorkDashboardController } from './hooks/useWorkDashboardController';

export function WorkDashboardScreen() {
  const {
    user,
    errorMessage,
    navigateTarget,
    refreshing,
    onRefresh,
    onSmsBalancePress,
    showFullScreenError,
    loading,
    summary,
    onRetry,
    billingSummary,
  } = useWorkDashboardController();

  if (showFullScreenError) {
    return (
      <View style={{ flex: 1 }}>
        <AppHeader title="업무 대시보드" showMenu />
        <Screen>
          <ErrorState
            title="업무 대시보드를 불러오지 못했습니다"
            message={errorMessage}
            onRetry={onRetry}
          />
        </Screen>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <AppHeader title="업무 대시보드" showMenu />
      <Screen padded={false} scroll={false}>
        <WorkDashboardView
          loading={loading}
          error={errorMessage}
          summary={summary}
          user={user}
          billingSummary={billingSummary}
          onRetry={onRetry}
          onNavigate={navigateTarget}
          onSmsBalancePress={onSmsBalancePress}
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
        />
      </Screen>
    </View>
  );
}