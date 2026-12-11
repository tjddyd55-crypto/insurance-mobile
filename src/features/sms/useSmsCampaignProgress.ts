import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../api/client';
import type { SmsProgress } from './SmsProgressSummary';

export const finishedCampaignStatuses = ['completed', 'failed', 'cancelled', 'canceled'];

export function useSmsCampaignProgress(token: string, id: number | null, initialStatus = '') {
  const query = useQuery({
    queryKey: ['sms', 'campaign-progress', id],
    queryFn: () => apiRequest<SmsProgress>(`/api/sms/campaigns/${id}/progress`, { token }),
    enabled: id != null,
    refetchInterval: (state) => finishedCampaignStatuses.includes(state.state.data?.status ?? initialStatus) ? false : 2000,
  });
  const { refetch } = query;
  useFocusEffect(useCallback(() => { if (id != null) void refetch(); }, [id, refetch]));
  useEffect(() => {
    if (id == null) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refetch();
    });
    return () => subscription.remove();
  }, [id, refetch]);
  return query;
}
