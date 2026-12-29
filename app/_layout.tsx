import { useFonts } from 'expo-font';
import { FontReady } from '../src/design-system/fontFaces';
import { ClipboardFeedback } from '../src/features/clipboard/ClipboardFeedback';
import { Stack, useGlobalSearchParams, usePathname, useRouter, useSegments } from 'expo-router';
import { QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';

import { createAppQueryClient } from '../src/api/queryClient';
import { AuthProvider, useAuth } from '../src/auth/AuthProvider';
import { LoadingState } from '../src/components/LoadingState';
import { AppErrorBoundary } from '../src/components/AppErrorBoundary';
import { getEnvironmentConfig } from '../src/config/environment';
import { DesignSystemProvider, useDesignSystem } from '../src/design-system';
import { AppUpdateHost } from '../src/features/app-update';
import { HomeWidgetSyncLifecycle } from '../src/features/home-widgets/useHomeWidgetSync';
import { consumePendingWidgetHref, stashPendingWidgetHref, widgetReturnHref } from '../src/features/home-widgets/engine/widgetDeepLink';
import { resumeWidgetQuickEntry } from '../src/features/home-widgets/widgetQuickEntryReturn';
import { beginStashedWidgetOpen, observeAppPath } from '../src/features/home-widgets/widgetReturn';
import { usePushNotificationListeners } from '../src/features/push/usePushNotificationListeners';

void SplashScreen.preventAutoHideAsync();

const queryClient = createAppQueryClient();

function ThemedStatusBar() {
  const { resolvedScheme } = useDesignSystem();
  return <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />;
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const segments = useSegments();
  const pathname = usePathname();
  const searchParams = useGlobalSearchParams();
  const widgetHrefRef = useRef<string | null>(null);
  usePushNotificationListeners();

  useEffect(() => {
    widgetHrefRef.current = widgetReturnHref(pathname, searchParams);
    observeAppPath(pathname, searchParams);
  }, [pathname, searchParams]);

  useEffect(() => {
    if (status === 'booting') {
      return;
    }
    const inAuthGroup = segments[0] === '(auth)';
    const isDevDesignSystem =
      getEnvironmentConfig().isDevApp && segments[0] === 'design-system';

    if (status === 'anonymous' && !inAuthGroup && !isDevDesignSystem) {
      stashPendingWidgetHref(widgetHrefRef.current);
      router.replace('/(auth)/login');
      return;
    } else if (status === 'authenticated' && inAuthGroup) {
      const widgetHref = consumePendingWidgetHref();
      router.replace('/(app)');
      // 위젯 Native 모달에서 시작한 로그인: 같은 모달(mode·date)을 다시 열고 앱은 홈 뒤로. 실패하면 기존처럼 앱 화면.
      if (widgetHref) {
        void resumeWidgetQuickEntry(widgetHref).then((resumed) => {
          if (resumed) return;
          beginStashedWidgetOpen();
          router.push(widgetHref as Parameters<typeof router.push>[0]);
        });
      }
      return;
    }
    // 세션 복원과 첫 라우팅이 끝나면 즉시 숨김(고정 최소 노출 시간 없음).
    void SplashScreen.hideAsync();
  }, [status, segments, router]);

  if (status === 'booting') {
    return <LoadingState message="ONE FC 시작 중…" />;
  }

  return <>{children}</>;
}

export default function RootLayout() {
  const [loaded] = useFonts({
    'Pretendard-Regular': require('../assets/fonts/pretendard/Pretendard-Regular.otf'),
    'Pretendard-Medium': require('../assets/fonts/pretendard/Pretendard-Medium.otf'),
    'Pretendard-SemiBold': require('../assets/fonts/pretendard/Pretendard-SemiBold.otf'),
    'Pretendard-Bold': require('../assets/fonts/pretendard/Pretendard-Bold.otf'),
  });
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <FontReady.Provider value={loaded}>
        <DesignSystemProvider>
          <AppUpdateHost />
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <AppErrorBoundary>
                <ThemedStatusBar />
                <HomeWidgetSyncLifecycle />
                <AuthGate>
                  <Stack screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="(auth)" />
                    <Stack.Screen name="(app)" />
                    <Stack.Screen name="index" />
                    <Stack.Screen name="design-system" />
                  </Stack>
                </AuthGate>
              </AppErrorBoundary>
            </AuthProvider>
          </QueryClientProvider>
          <ClipboardFeedback />
        </DesignSystemProvider>
        </FontReady.Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
