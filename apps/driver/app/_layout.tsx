import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  VerificationProvider,
  useDriverVerification,
} from '../src/features/onboarding/VerificationContext';
import { ActiveDriverRideSessionProvider } from '../src/features/trip/context/ActiveDriverRideSessionContext';
import { AppProviders, useAuth, useTheme } from '../src/providers/AppProviders';

/**
 * Auth Gate trước → Onboarding/Document Gate sau.
 * Hết phiên / refresh fail → Đăng nhập, không bao giờ ép Giấy tờ hồ sơ.
 */
function RootNavigator() {
  const theme = useTheme();
  const { isReady, isAuthenticated } = useAuth();
  const {
    onboardingRoute,
    loading: verificationLoading,
    status,
    authExpired,
  } = useDriverVerification();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isReady) return;
    const root = String(segments[0] ?? '');
    const inAuth = root === 'auth';
    const inOnboarding = root === 'onboarding';
    const inRide = root === 'ride';

    // —— 1) Auth Gate ——
    if (!isAuthenticated || authExpired) {
      if (!inAuth) {
        router.replace('/auth/login');
      }
      return;
    }

    // —— 2) Đã auth: chờ onboarding status lần đầu ——
    if (verificationLoading && !status) return;

    // Vừa đăng nhập từ auth stack
    if (inAuth) {
      if (onboardingRoute) {
        router.replace(onboardingRoute as Href);
      } else {
        router.replace('/(tabs)');
      }
      return;
    }

    // Đang trong chuyến active — không đá về onboarding/home
    if (inRide) return;

    // —— 3) Document Gate (chỉ khi hồ sơ thật sự thiếu) ——
    if (onboardingRoute && !inOnboarding) {
      router.replace(onboardingRoute as Href);
      return;
    }

    // Đã duyệt → không kẹt onboarding
    if (
      inOnboarding &&
      !onboardingRoute &&
      (status?.verificationStatus === 'approved' || status?.canGoOnline)
    ) {
      router.replace('/(tabs)');
      return;
    }

    // Đã nộp đủ + chờ duyệt → Home (chỉ xem)
    if (
      inOnboarding &&
      !onboardingRoute &&
      status?.onboardingSubmitted &&
      status.verificationStatus === 'pending'
    ) {
      router.replace('/(tabs)');
    }
  }, [
    authExpired,
    isAuthenticated,
    isReady,
    onboardingRoute,
    router,
    segments,
    status,
    verificationLoading,
  ]);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.colors.surface },
          headerTintColor: theme.colors.text,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Screen name="auth/login" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="ride/[id]"
          options={{
            headerShown: false,
            title: 'Chuyến xe',
            presentation: 'card',
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen name="gamification" options={{ title: 'XP & Huy hiệu' }} />
        <Stack.Screen name="wallet" options={{ title: 'Ví tài xế' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProviders>
          <VerificationProvider>
            <ActiveDriverRideSessionProvider>
              <RootNavigator />
            </ActiveDriverRideSessionProvider>
          </VerificationProvider>
        </AppProviders>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
