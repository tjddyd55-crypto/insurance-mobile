import { useCallback, useMemo, useState } from 'react';
import { useRouter, type Href } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { describeApiError } from '../../../api/apiErrorCopy';
import { useAuth } from '../../../auth/AuthProvider';
import { billingCheckoutSummaryQueryKey, getCheckoutSummary } from '../../billing/billingApi';
import { isIosCouponUiHidden } from '../../billing/iosBillingUiPolicy';
import { resolveEntitlementMenuNavigationPath } from '../../entitlements/featureEntitlementGuard';
import { findMenuLinkByNativePath } from '../../../navigation/menuConfig';
import { normalizeWorkDashboardPath, type WorkDashboardNativePath } from '../config/workDashboardNativeLinks';
import { useWorkDashboardSummary } from './useWorkDashboardSummary';

type Options = {
  enabled?: boolean;
};

export function useWorkDashboardController(options: Options = {}) {
  const enabled = options.enabled ?? true;
  const { token, user } = useAuth();
  const router = useRouter();
  const query = useWorkDashboardSummary({ enabled });
  const billingQuery = useQuery({
    queryKey: billingCheckoutSummaryQueryKey,
    queryFn: () => getCheckoutSummary(token),
    enabled: enabled && Boolean(token),
  });
  const billingSummary = billingQuery.data;
  const [refreshing, setRefreshing] = useState(false);

  const errorMessage = useMemo(() => {
    if (!enabled || !query.isError || query.data) {
      return '';
    }
    return describeApiError(query.error, '업무 대시보드를 불러오지 못했습니다.');
  }, [enabled, query.data, query.error, query.isError]);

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
    if (!enabled) {
      return;
    }
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
  }, [enabled, query]);

  const onSmsBalancePress = useCallback(() => {
    if (isIosCouponUiHidden()) {
      navigateTarget('/profile');
      return;
    }
    navigateTarget('/sms/settings');
  }, [navigateTarget]);

  const showFullScreenError =
    enabled && query.isError && !query.data && !query.isLoading;

  return {
    user,
    query,
    billingSummary: billingSummary ?? null,
    errorMessage,
    navigateTarget,
    refreshing,
    onRefresh,
    onSmsBalancePress,
    showFullScreenError,
    loading: query.isLoading || query.isFetching,
    summary: query.data ?? null,
    onRetry: () => void query.refetch(),
  };
}