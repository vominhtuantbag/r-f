import React, { useCallback, useEffect, useState } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getEnv } from '@ridefood/config';
import {
  signInWithPhonePassword,
  signUpRider,
} from '@ridefood/supabase';
import { AuthTabs } from '../../src/features/auth/components/AuthTabs';
import { BrandHeader } from '../../src/features/auth/components/BrandHeader';
import { LoginForm } from '../../src/features/auth/components/LoginForm';
import { RegisterForm } from '../../src/features/auth/components/RegisterForm';
import { ServiceStrip } from '../../src/features/auth/components/ServiceStrip';
import { TrustFooter } from '../../src/features/auth/components/TrustFooter';
import { signInWithGoogle } from '../../src/features/auth/signInWithGoogle';
import type { AuthTab } from '../../src/features/auth/types';
import { useApi, useAuth } from '../../src/providers/AppProviders';
import { GOXE } from '../../src/theme/goxe';

function authErrorMessage(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

function parseTab(raw: string | string[] | undefined): AuthTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === 'register' || value === 'signup' ? 'register' : 'login';
}

export default function AuthScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ tab?: string }>();
  const env = getEnv({ appVariant: 'rider' });
  const { api } = useApi();
  const { setSession, setMarket, market } = useAuth();

  const [tab, setTab] = useState<AuthTab>(() => parseTab(params.tab));
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contentMax = Math.min(width, 480);

  useEffect(() => {
    setTab(parseTab(params.tab));
  }, [params.tab]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api.markets.list();
        if (!alive || !res.data.length || market) return;
        setMarket(res.data[0]!);
      } catch {
        // market optional on auth screen
      }
    })();
    return () => {
      alive = false;
    };
  }, [api.markets, market, setMarket]);

  const switchTab = useCallback(
    (next: AuthTab) => {
      setError(null);
      setTab(next);
      router.setParams({ tab: next === 'register' ? 'register' : 'login' });
    },
    [router],
  );

  const onLogin = useCallback(
    async (payload: { phone: string; password: string }) => {
      setLoading(true);
      setError(null);
      try {
        const session = await signInWithPhonePassword({
          phone: payload.phone,
          password: payload.password,
          role: 'rider',
        });
        await setSession(session.user, session.tokens);
        router.replace('/(tabs)');
      } catch (e) {
        setError(authErrorMessage(e, 'Đăng nhập thất bại'));
      } finally {
        setLoading(false);
      }
    },
    [router, setSession],
  );

  const onRegister = useCallback(
    async (payload: {
      fullName: string;
      phone: string;
      password: string;
      referralCode?: string;
    }) => {
      setLoading(true);
      setError(null);
      try {
        const parts = payload.fullName.trim().split(/\s+/);
        const firstName = parts.length > 1 ? parts.slice(1).join(' ') : parts[0]!;
        const lastName = parts.length > 1 ? parts[0]! : '';
        // Không chọn khu vực trên form — backend dùng market mặc định / đã hydrate
        const result = await signUpRider({
          phone: payload.phone,
          firstName,
          lastName,
          fullName: payload.fullName,
          password: payload.password,
          marketId: market?.id,
          locale: 'vi',
          referralCode: payload.referralCode,
        });

        if (result.status === 'confirmation_required') {
          setError(result.message);
          Alert.alert('Xác minh tài khoản', result.message);
          switchTab('login');
          return;
        }

        await setSession(result.session.user, result.session.tokens);
        router.replace('/(tabs)');
      } catch (e) {
        setError(authErrorMessage(e, 'Đăng ký thất bại'));
      } finally {
        setLoading(false);
      }
    },
    [market?.id, router, setSession, switchTab],
  );

  const onGoogle = useCallback(async () => {
    if (googleLoading || loading) return;
    setGoogleLoading(true);
    setError(null);
    try {
      const result = await signInWithGoogle({
        role: 'rider',
        marketId: market?.id,
      });
      await setSession(result.session.user, result.session.tokens);
      router.replace('/(tabs)');
    } catch (e) {
      const message = authErrorMessage(e, 'Đăng nhập Google thất bại');
      if (!/hủy|cancel/i.test(message)) {
        setError(message);
      }
    } finally {
      setGoogleLoading(false);
    }
  }, [googleLoading, loading, market?.id, router, setSession]);

  return (
    <LinearGradient
      colors={['#E8F7F8', '#F7FBFC', '#FFFFFF']}
      style={styles.gradient}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          scrollEnabled={tab !== 'register'}
          contentContainerStyle={[
            styles.scroll,
            tab === 'register' ? styles.scrollRegister : null,
            {
              paddingTop: insets.top + (tab === 'register' ? 8 : 12),
              paddingBottom: Math.max(insets.bottom, 16) + (tab === 'register' ? 8 : 12),
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.column,
              { maxWidth: contentMax },
              tab === 'register' ? styles.columnRegister : null,
            ]}
          >
            {tab === 'login' ? (
              <>
                <BrandHeader brandName={env.brandName} />
                <ServiceStrip />
              </>
            ) : null}

            <View style={[styles.card, tab === 'register' ? styles.cardRegister : null]}>
              <AuthTabs value={tab} onChange={switchTab} />
              {tab === 'login' ? (
                <LoginForm
                  loading={loading}
                  googleLoading={googleLoading}
                  error={error}
                  onSubmit={onLogin}
                  onGoogle={() => void onGoogle()}
                  onForgotPassword={() =>
                    Alert.alert(
                      'Quên mật khẩu',
                      `Vui lòng gọi hotline ${GOXE.hotline} để được hỗ trợ đặt lại mật khẩu.`,
                      [
                        { text: 'Đóng', style: 'cancel' },
                        {
                          text: 'Gọi ngay',
                          onPress: () => void Linking.openURL(`tel:${GOXE.hotline}`),
                        },
                      ],
                    )
                  }
                />
              ) : (
                <RegisterForm
                  brandName={env.brandName}
                  loading={loading}
                  googleLoading={googleLoading}
                  error={error}
                  onSubmit={onRegister}
                  onGoogle={() => void onGoogle()}
                />
              )}
            </View>

            <TrustFooter tab={tab} onSwitchTab={switchTab} />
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
    paddingHorizontal: 16,
  },
  scrollRegister: {
    justifyContent: 'center',
  },
  column: {
    width: '100%',
    gap: 14,
  },
  columnRegister: {
    gap: 10,
  },
  card: {
    marginTop: 4,
    backgroundColor: GOXE.surface,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 18,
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
  cardRegister: {
    marginTop: 0,
    paddingTop: 12,
    paddingBottom: 14,
  },
});
