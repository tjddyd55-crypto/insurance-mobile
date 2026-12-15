import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '../../../auth/AuthProvider';
import { fetchWorkDashboardSummary } from '../api/workDashboardApi';
import { workDashboardQueryKeys } from '../queryKeys';

export function useWorkDashboardSummary() {
  const { token, user } = useAuth();
  const userId = user?.id ?? '';

  const query = useQuery({
    queryKey: workDashboardQueryKeys.summary(userId),
    queryFn: () => fetchWorkDashboardSummary(token),
    enabled: Boolean(token && userId),
  });

  useFocusEffect(
    useCallback(() => {
      if (token && userId) {
        void query.refetch();
      }
    }, [query.refetch, token, userId]),
  );

  return query;
}