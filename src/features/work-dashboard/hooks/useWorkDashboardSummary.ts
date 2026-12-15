import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '../../../auth/AuthProvider';
import { fetchWorkDashboardSummary } from '../api/workDashboardApi';
import { workDashboardQueryKeys } from '../queryKeys';

type Options = {
  enabled?: boolean;
};

export function useWorkDashboardSummary(options: Options = {}) {
  const fetchEnabled = options.enabled ?? true;
  const { token, user } = useAuth();
  const userId = user?.id ?? '';

  const query = useQuery({
    queryKey: workDashboardQueryKeys.summary(userId),
    queryFn: () => fetchWorkDashboardSummary(token),
    enabled: fetchEnabled && Boolean(token && userId),
  });
  const { refetch } = query;

  useFocusEffect(
    useCallback(() => {
      if (fetchEnabled && token && userId) {
        void refetch();
      }
    }, [fetchEnabled, refetch, token, userId]),
  );

  return query;
}