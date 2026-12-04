import React, { useCallback, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getEnv } from '@ridefood/config';
import {
  BrandHeader,
  DriverLoginForm,
  ServiceStrip,
  TrustFooter,
} from '../../src/features/auth/components';
import { authErrorMessage, signInDriver } from '../../src/features/auth/signInDriver';
import { useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';

export default function DriverLoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const env = getEnv({ appVariant: 'driver' });
  const { setSession, isAuthenticated, isReady } = useAuth();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contentMax = Math.min(width, 480);

  const onLogin = useCallback(
    async (payload: { phone: string; password: string }) => {
      if (loading) return;
      setLoading(true);
      setError(null);
      try {
        const session = await signInDriver(payload);
        await setSession(session.user, session.tokens);
        router.replace('/(tabs)');
      } catch (e) {
        setError(authErrorMessage(e));
      } finally {
        setLoading(false);
      }
    },
    [loading, router, setSession],
  );

  const onForgotPassword = useCallback(() => {
    Alert.alert(
      'Quên mật khẩu',
      `Vui lòng gọi hotline ${BRAND.hotline} để được hỗ trợ đặt lại mật khẩu tài xế.`,
      [
        { text: 'Đóng', style: 'cancel' },
        {
          text: 'Gọi ngay',
          onPress: () => void Linking.openURL(`tel:${BRAND.hotline}`),
        },
      ],
    );
  }, []);

  if (isReady && isAuthenticated) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <LinearGradient
      colors={[BRAND.gradientTop, BRAND.gradientMid, BRAND.gradientBottom]}
      style={styles.gradient}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: insets.top + 12,
              paddingBottom: Math.max(insets.bottom, 16) + 12,
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.column, { maxWidth: contentMax }]}>
            <BrandHeader brandName={env.brandName || 'Hỏa Tiễn'} />
            <ServiceStrip />

            <View style={styles.card}>
              <DriverLoginForm
                loading={loading}
                error={error}
                onSubmit={onLogin}
                onForgotPassword={onForgotPassword}
              />
            </View>

            <TrustFooter />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  column: {
    width: '100%',
    gap: 14,
  },
  card: {
    marginTop: 4,
    backgroundColor: BRAND.surface,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 20,
    ...Platform.select({
      ios: {
        shadowColor: '#081E22',
        shadowOpacity: 0.1,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 4 },
      web: { boxShadow: '0 10px 28px rgba(8,30,34,0.1)' } as object,
      default: {},
    }),
  },
});
