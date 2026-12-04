import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ensureSupabaseSession,
  refreshSupabaseSession,
} from '@ridefood/supabase';
import type { DriverOnboardingDocConfig } from '@ridefood/types';
import { DocumentSlotCard } from '../../src/features/onboarding/components/DocumentSlotCard';
import { OnboardingHeader } from '../../src/features/onboarding/components/OnboardingHeader';
import { DEFAULT_ONBOARDING_DOCS } from '../../src/features/onboarding/constants';
import { pickImage } from '../../src/features/onboarding/pickImage';
import { useDriverVerification } from '../../src/features/onboarding/VerificationContext';
import { isAuthFailure } from '../../src/lib/authErrors';
import { confirmAction, notify } from '../../src/lib/notify';
import { useApi, useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';

export default function DocumentsOnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { api } = useApi();
  const { signOut, tokens } = useAuth();
  const { refresh, status, authExpired } = useDriverVerification();
  const [slots, setSlots] = useState<DriverOnboardingDocConfig[]>(DEFAULT_ONBOARDING_DOCS);
  const [uris, setUris] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const readOnly = Boolean(
    status?.verificationStatus === 'pending' && status.documentsSubmittedAt,
  );
  const canEdit =
    !sessionExpired && !readOnly && status?.verificationStatus !== 'approved';

  const doSignOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      router.replace('/auth/login');
    } catch (e) {
      notify(
        'Đăng xuất',
        e instanceof Error ? e.message : 'Không đăng xuất được. Thử tải lại trang.',
      );
      setSigningOut(false);
    }
  }, [router, signOut, signingOut]);

  /** Hết phiên → thẳng Đăng nhập, không kẹt Giấy tờ hồ sơ. */
  useEffect(() => {
    if (authExpired || sessionExpired) {
      void doSignOut();
    }
  }, [authExpired, doSignOut, sessionExpired]);

  const askSignOut = useCallback(async () => {
    const ok = await confirmAction(
      'Đăng xuất?',
      'Bạn sẽ cần đăng nhập lại để tiếp tục hoàn tất hồ sơ.',
      'Đăng xuất',
    );
    if (ok) await doSignOut();
  }, [doSignOut]);

  const applyDocsPayload = useCallback(
    (
      cfg: Awaited<ReturnType<typeof api.driver.onboardingConfig>> | null,
      docs: Awaited<ReturnType<typeof api.driver.documents>> | null,
    ) => {
      const fromAdmin = cfg?.data?.documents ?? [];
      setSlots(fromAdmin.length ? fromAdmin : DEFAULT_ONBOARDING_DOCS);
      const next: Record<string, string> = {};
      for (const doc of docs?.data ?? []) {
        next[doc.type] = doc.fileUrl;
      }
      setUris(next);
    },
    [],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setSessionExpired(false);
    try {
      // Hydrate / refresh JWT trước khi gọi Giấy tờ — tránh banner hết hạn giả.
      await ensureSupabaseSession(tokens);

      const fetchBoth = () =>
        Promise.allSettled([
          api.driver.onboardingConfig(),
          api.driver.documents(),
        ]);

      let [cfgResult, docsResult] = await fetchBoth();

      const hadAuthFail = [cfgResult, docsResult].some(
        (r) => r.status === 'rejected' && isAuthFailure(r.reason),
      );

      if (hadAuthFail) {
        // API client đã retry 1 lần; vẫn thử refresh tường minh rồi gọi lại một lần.
        const rotated = await refreshSupabaseSession(tokens?.refreshToken);
        if (rotated) {
          await ensureSupabaseSession(rotated);
          [cfgResult, docsResult] = await fetchBoth();
        }
      }

      const stillAuthFail = [cfgResult, docsResult].some(
        (r) => r.status === 'rejected' && isAuthFailure(r.reason),
      );
      if (stillAuthFail) {
        // Refresh chết → Auth Gate / doSignOut → Đăng nhập (không coi là chưa nộp giấy tờ)
        setSessionExpired(true);
        setSlots(DEFAULT_ONBOARDING_DOCS);
        setUris({});
        return;
      }

      const cfg = cfgResult.status === 'fulfilled' ? cfgResult.value : null;
      const docs = docsResult.status === 'fulfilled' ? docsResult.value : null;
      applyDocsPayload(cfg, docs);
    } catch (e) {
      if (isAuthFailure(e)) {
        const rotated = await refreshSupabaseSession(tokens?.refreshToken);
        if (rotated) {
          try {
            await ensureSupabaseSession(rotated);
            const [cfgResult, docsResult] = await Promise.allSettled([
              api.driver.onboardingConfig(),
              api.driver.documents(),
            ]);
            const stillAuthFail = [cfgResult, docsResult].some(
              (r) => r.status === 'rejected' && isAuthFailure(r.reason),
            );
            if (!stillAuthFail) {
              applyDocsPayload(
                cfgResult.status === 'fulfilled' ? cfgResult.value : null,
                docsResult.status === 'fulfilled' ? docsResult.value : null,
              );
              return;
            }
          } catch {
            /* fall through */
          }
        }
        setSessionExpired(true);
        return;
      }
      setSlots(DEFAULT_ONBOARDING_DOCS);
    } finally {
      setLoading(false);
    }
  }, [api.driver, applyDocsPayload, tokens]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (status?.verificationStatus === 'approved' || status?.canGoOnline) {
      router.replace('/(tabs)');
    }
  }, [router, status?.canGoOnline, status?.verificationStatus]);

  const allUploaded = useMemo(
    () => slots.length > 0 && slots.every((slot) => Boolean(uris[slot.key])),
    [slots, uris],
  );

  const onPick = async (key: string) => {
    if (!canEdit) return;
    const uri = await pickImage();
    if (!uri) return;
    setBusyKey(key);
    try {
      await api.driver.uploadDocumentJson({ type: key, fileUrl: uri });
      setUris((prev) => ({ ...prev, [key]: uri }));
    } catch (e) {
      if (isAuthFailure(e)) {
        const rotated = await refreshSupabaseSession(tokens?.refreshToken);
        if (rotated) {
          try {
            await ensureSupabaseSession(rotated);
            await api.driver.uploadDocumentJson({ type: key, fileUrl: uri });
            setUris((prev) => ({ ...prev, [key]: uri }));
            return;
          } catch (retryErr) {
            if (!isAuthFailure(retryErr)) {
              notify(
                'Tải lên thất bại',
                retryErr instanceof Error
                  ? retryErr.message
                  : 'Không thể tải giấy tờ. Vui lòng thử lại.',
              );
              return;
            }
          }
        }
        setSessionExpired(true);
        return;
      }
      notify(
        'Tải lên thất bại',
        e instanceof Error ? e.message : 'Không thể tải giấy tờ. Vui lòng thử lại.',
      );
    } finally {
      setBusyKey(null);
    }
  };

  const onContinue = async () => {
    if (!allUploaded || submitting || !canEdit) return;
    setSubmitting(true);
    try {
      await api.driver.markDocumentsSubmitted();
      await refresh();
      router.replace('/onboarding/vehicle' as Href);
    } catch (e) {
      if (isAuthFailure(e)) {
        const rotated = await refreshSupabaseSession(tokens?.refreshToken);
        if (rotated) {
          try {
            await ensureSupabaseSession(rotated);
            await api.driver.markDocumentsSubmitted();
            await refresh();
            router.replace('/onboarding/vehicle' as Href);
            return;
          } catch (retryErr) {
            if (!isAuthFailure(retryErr)) {
              notify(
                'Chưa gửi được hồ sơ',
                retryErr instanceof Error
                  ? retryErr.message
                  : 'Vui lòng kiểm tra lại giấy tờ.',
              );
              return;
            }
          }
        }
        setSessionExpired(true);
        return;
      }
      notify(
        'Chưa gửi được hồ sơ',
        e instanceof Error ? e.message : 'Vui lòng kiểm tra lại giấy tờ.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.root}>
      <OnboardingHeader
        title="Giấy tờ hồ sơ"
        rightLabel="Đăng xuất"
        onRightPress={() => void askSignOut()}
        onBack={() => {
          if (status?.onboardingSubmitted || status?.canGoOnline) {
            router.replace('/(tabs)');
            return;
          }
          void askSignOut();
        }}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
        keyboardShouldPersistTaps="handled"
      >
        {sessionExpired ? (
          <View style={styles.banner}>
            <Text style={styles.bannerTitle}>Phiên đăng nhập đã hết hạn</Text>
            <Text style={styles.bannerBody}>
              Không tải được giấy tờ vì JWT hết hạn. Đăng xuất rồi đăng nhập lại để tiếp tục.
            </Text>
          </View>
        ) : (
          <Text style={styles.helper}>
            {readOnly
              ? 'Hồ sơ của bạn đang chờ duyệt. Bạn chỉ có thể xem các giấy tờ đã gửi.'
              : 'Tải lên đầy đủ các giấy tờ bên dưới để xác minh tài khoản. Tất cả đều bắt buộc.'}
          </Text>
        )}

        {loading ? (
          <ActivityIndicator color={BRAND.tealDark} style={{ marginTop: 32 }} />
        ) : sessionExpired ? null : (
          <View style={styles.list}>
            {slots.map((slot) => (
              <DocumentSlotCard
                key={slot.key}
                title={`${slot.name} *`}
                subtitle={slot.description || 'Bắt buộc tải lên'}
                uri={uris[slot.key] ?? null}
                busy={busyKey === slot.key}
                onPress={() => void onPick(slot.key)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {sessionExpired ? (
          <Pressable
            style={styles.cta}
            disabled={signingOut}
            onPress={() => void doSignOut()}
            accessibilityRole="button"
            accessibilityLabel="Đăng xuất"
          >
            {signingOut ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.ctaLabel}>Đăng xuất để đăng nhập lại</Text>
            )}
          </Pressable>
        ) : canEdit ? (
          <>
            <Pressable
              style={[styles.cta, !allUploaded || submitting ? styles.ctaDisabled : null]}
              disabled={!allUploaded || submitting}
              onPress={() => void onContinue()}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.ctaLabel}>{allUploaded ? 'Tiếp tục' : 'Gửi hồ sơ'}</Text>
              )}
            </Pressable>
            <Pressable
              style={styles.signOutLink}
              onPress={() => void askSignOut()}
              accessibilityRole="button"
              accessibilityLabel="Đăng xuất"
            >
              <Text style={styles.signOutLinkLabel}>Đăng xuất</Text>
            </Pressable>
          </>
        ) : (
          <Pressable style={styles.cta} onPress={() => router.replace('/(tabs)')}>
            <Text style={styles.ctaLabel}>Về trang chủ</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BRAND.bg },
  content: { paddingHorizontal: 16, paddingTop: 16 },
  helper: {
    fontSize: 14,
    lineHeight: 20,
    color: BRAND.textMuted,
    marginBottom: 16,
  },
  banner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  bannerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#B91C1C',
  },
  bannerBody: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    color: '#7F1D1D',
  },
  list: { gap: 12 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: BRAND.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BRAND.border,
    gap: 8,
  },
  cta: {
    height: 50,
    borderRadius: 12,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaDisabled: { opacity: 0.45 },
  ctaLabel: { color: '#fff', fontWeight: '700', fontSize: 16 },
  signOutLink: {
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutLinkLabel: {
    color: BRAND.textMuted,
    fontWeight: '700',
    fontSize: 14,
    textDecorationLine: 'underline',
  },
});
