import React, { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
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
  getSupabase,
  isSupabaseMockMode,
  normalizeVnPhone,
  toSupabaseAuthPhone,
} from '@ridefood/supabase';
import type { AuthTokens, User } from '@ridefood/types';
import {
  BrandHeader,
  PartnerRegisterForm,
  ServiceStrip,
  TrustFooter,
} from '../../src/features/auth/components';
import { authErrorMessage } from '../../src/features/auth/signInPartner';
import { useOnboarding } from '../../src/features/onboarding/OnboardingContext';
import { useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';

export default function PartnerRegisterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const env = getEnv({ appVariant: 'partner' });
  const { setSession, isAuthenticated, isReady } = useAuth();
  const { patchDraft, resetDraft } = useOnboarding();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contentMax = Math.min(width, 480);

  const onRegister = useCallback(
    async (payload: { fullName: string; phone: string; password: string }) => {
      if (loading) return;
      setLoading(true);
      setError(null);
      try {
        const phone = normalizeVnPhone(payload.phone);
        const parts = payload.fullName.trim().split(/\s+/).filter(Boolean);
        const firstName = parts.length > 1 ? parts[parts.length - 1]! : payload.fullName.trim();
        const lastName = parts.length > 1 ? parts.slice(0, -1).join(' ') : '';

        if (isSupabaseMockMode()) {
          const now = new Date().toISOString();
          const mockUser: User = {
            id: `partner-${Date.now()}`,
            role: 'partner',
            email: null,
            phone,
            phoneVerified: true,
            firstName,
            lastName,
            avatarUrl: null,
            locale: 'vi',
            marketId: null,
            walletBalanceMinor: 0,
            createdAt: now,
            updatedAt: now,
          };
          const mockToks: AuthTokens = {
            accessToken: `mock-access-${mockUser.id}`,
            refreshToken: `mock-refresh-${mockUser.id}`,
            tokenType: 'Bearer',
            expiresIn: 86_400,
          };
          await setSession(mockUser, mockToks);
        } else {
          const sb = getSupabase();
          const { data, error: signUpErr } = await sb.auth.signUp({
            phone: toSupabaseAuthPhone(phone),
            password: payload.password,
            options: {
              data: {
                role: 'partner',
                first_name: firstName,
                last_name: lastName,
                full_name: payload.fullName.trim(),
                phone,
                locale: 'vi',
              },
            },
          });
          if (signUpErr) throw new Error(signUpErr.message);
          if (
            data.user &&
            Array.isArray(data.user.identities) &&
            data.user.identities.length === 0
          ) {
            throw new Error(
              'Số điện thoại này đã được đăng ký tài khoản. Vui lòng đăng nhập hoặc dùng số khác.',
            );
          }
          let activeSession = data.session;
          let activeUser = data.user;
          if (!activeSession && activeUser) {
            const signInRes = await sb.auth.signInWithPassword({
              phone: toSupabaseAuthPhone(phone),
              password: payload.password,
            });
            if (!signInRes.error && signInRes.data.session && signInRes.data.user) {
              activeSession = signInRes.data.session;
              activeUser = signInRes.data.user;
            }
          }
          if (!activeUser || !activeSession) {
            throw new Error(
              'Tài khoản đã được tạo nhưng cần xác minh số điện thoại trước khi đăng nhập. Vui lòng kiểm tra cài đặt Phone Auth trên Supabase.',
            );
          }
          const now = new Date().toISOString();
          await (sb as any).from('profiles').upsert(
            {
              id: activeUser.id,
              role: 'partner',
              first_name: firstName,
              last_name: lastName,
              phone,
              locale: 'vi',
              is_active: true,
              updated_at: now,
            },
            { onConflict: 'id' },
          );
          const nextUser: User = {
            id: activeUser.id,
            role: 'partner',
            email: activeUser.email ?? null,
            phone,
            phoneVerified: true,
            firstName,
            lastName,
            avatarUrl: null,
            locale: 'vi',
            marketId: null,
            walletBalanceMinor: 0,
            createdAt: activeUser.created_at ?? now,
            updatedAt: now,
          };
          const nextTokens: AuthTokens = {
            accessToken: activeSession.access_token,
            refreshToken: activeSession.refresh_token ?? '',
            tokenType: 'Bearer',
            expiresIn: activeSession.expires_in ?? 3600,
          };
          await setSession(nextUser, nextTokens);
        }

        resetDraft();
        patchDraft({ ownerName: payload.fullName });
        router.replace('/onboarding/step1');
      } catch (e) {
        setError(authErrorMessage(e, 'Đăng ký thất bại'));
      } finally {
        setLoading(false);
      }
    },
    [loading, patchDraft, resetDraft, router, setSession],
  );

  if (isReady && isAuthenticated) {
    return <Redirect href="/onboarding/step1" />;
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
            <BrandHeader
              brandName={`${env.brandName || 'Hỏa Tiễn'} Đối Tác`}
              tagline={BRAND.tagline}
            />
            <ServiceStrip />

            <View style={styles.card}>
              <PartnerRegisterForm
                brandName={env.brandName || 'Hỏa Tiễn'}
                loading={loading}
                error={error}
                onSubmit={onRegister}
                onBackToLogin={() => router.replace('/auth/login')}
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
