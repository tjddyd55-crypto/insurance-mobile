import { useCallback } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import type { AuthUser } from '../../api/authApi';
import { getInsuranceCompanyDirectory } from './insuranceContactsApi';

type Viewer = Pick<AuthUser, 'id' | 'gaId' | 'gaCode' | 'role' | 'companyId'>;

export function directoryScope(user: Viewer | null) {
  return [user?.id, user?.gaId, user?.gaCode, user?.role, user?.companyId];
}

export function useCompanyDirectory(token: string | null, user: Viewer | null) {
  const scope = directoryScope(user);
  const viewerKey = user?.id ? JSON.stringify(scope) : null;
  const query = useQuery({
    queryKey: ['insurance-company-directory', ...scope],
    queryFn: () => getInsuranceCompanyDirectory(token),
    enabled: false, // Only fetch while the screen is focused.
    gcTime: 0,
    staleTime: 0,
    retry: 1,
  });
  const { refetch } = query;
  useFocusEffect(useCallback(() => {
    if (!token || !viewerKey) return;
    const refresh = () => { void refetch({ cancelRefetch: false }); };
    refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, 30_000);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [refetch, token, viewerKey]));
  return query;
}
