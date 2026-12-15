import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { describeApiError } from '../../api/apiErrorCopy';
import { useAuth } from '../../auth/AuthProvider';
import { AppHeader } from '../../components/AppHeader';
import { ErrorState } from '../../components/ErrorState';
import { Screen } from '../../design-system';
import { billingCheckoutSummaryQueryKey, getCheckoutSummary } from '../billing/billingApi';
import { isIosCouponUiHidden } from '../billing/iosBillingUiPolicy';
import { resolveEntitlementMenuNavigationPath } from '../entitlements/featureEntitlementGuard';
import { findMenuLinkByNativePath } from '../../navigation/menuConfig';
import { WorkDashboardView } from './components/WorkDashboardView';
import { normalizeWorkDashboardPath, type WorkDashboardNativePath } from './config/workDashboardNativeLinks';
import { useWorkDashboardSummary } from './hooks/useWorkDashboardSummary';

export function WorkDashboardScreen() {
  const { token, user } = useAuth();
  const router = useRouter();
  const query = useWorkDashboardSummary();
  const billingSummary = useQuery({
    queryKey: billingCheckoutSummaryQueryKey,
    queryFn: () => getCheckoutSummary(token),
    enabled: Boolean(token),
  }).data;
  const [refreshing, setRefreshing] = useState(false);

  const errorMessage = useMemo(() => {
    if (!query.isError || query.data) {
      return '';
    }
    return describeApiError(query.error, '업무 대시보드를 불러오지 못했습니다.');
  }, [query.data, query.error, query.isError]);

  const navigateTarget = useCallback(
    (target: WorkDashboardNativePath) => {
      const pathname = normalizeWorkDashboardPath(target);
      const menuLink = findMenuLinkByNativePath(pathname);
      if (menuLink?.entitlementBlocked) {
        const resolved = resolveEntitlementMenuNavigationPath(menuLink, billingSummary ?? null);
        router.push(resolved as Href);
        return;
      }
      if (typeof target === 'string') {
        router.push(target as Href);
        return;
      }
      router.push(target as Href);
    },
    [billingSummary, router],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
  }, [query]);

  if (query.isError && !query.data && !query.isLoading) {
    return (
      <View style={{ flex: 1 }}>
        <AppHeader title="업무 대시보드" showMenu />
        <Screen>
          <ErrorState
            title="업무 대시보드를 불러오지 못했습니다"
            message={errorMessage}
            onRetry={() => void query.refetch()}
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
          loading={query.isLoading || query.isFetching}
          error={errorMessage}
          summary={query.data ?? null}
          user={user}
          billingSummary={billingSummary ?? null}
          onRetry={() => void query.refetch()}
          onNavigate={navigateTarget}
          onSmsBalancePress={() => {
            if (isIosCouponUiHidden()) {
              navigateTarget('/profile');
              return;
            }
            navigateTarget('/sms/settings');
          }}
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
        />
      </Screen>
    </View>
  );
}