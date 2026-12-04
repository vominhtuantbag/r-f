import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { DriverOnboardingVehicleFieldConfig } from '@ridefood/types';
import { OnboardingHeader } from '../../src/features/onboarding/components/OnboardingHeader';
import {
  DEFAULT_VEHICLE_FIELDS,
  SERVICE_KIND_OPTIONS,
  VEHICLE_COLOR_PRESETS,
} from '../../src/features/onboarding/constants';
import { pickImage } from '../../src/features/onboarding/pickImage';
import { useDriverVerification } from '../../src/features/onboarding/VerificationContext';
import { confirmAction } from '../../src/lib/notify';
import { useApi, useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';

export default function VehicleOnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { api } = useApi();
  const { signOut } = useAuth();
  const { refresh, status } = useDriverVerification();

  const [fields, setFields] =
    useState<DriverOnboardingVehicleFieldConfig[]>(DEFAULT_VEHICLE_FIELDS);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  /**
   * Chỉ xem khi ĐÃ GỬI phương tiện và đang chờ duyệt.
   * Lần đầu (chưa vehicleSubmittedAt) vẫn được nhập dù Admin để pending.
   */
  const readOnly = Boolean(
    status?.verificationStatus === 'pending' && status.vehicleSubmittedAt,
  );
  const canEdit = !readOnly && status?.verificationStatus !== 'approved';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const cfg = await api.driver.onboardingConfig().catch(() => null);
      const fromAdmin = cfg?.data?.vehicleFields ?? [];
      setFields(fromAdmin.length ? fromAdmin : DEFAULT_VEHICLE_FIELDS);
      const initial: Record<string, string> = {};
      const v = status?.vehicle;
      if (v) {
        initial.service_kind = v.serviceKind;
        initial.make_model = v.makeModel;
        initial.plate = v.plate;
        initial.color = v.color;
        if (v.photoUrl) initial.photo = v.photoUrl;
      }
      setAnswers((prev) => ({ ...initial, ...prev }));
    } catch {
      setFields(DEFAULT_VEHICLE_FIELDS);
    } finally {
      setLoading(false);
    }
  }, [api.driver, status?.vehicle]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (status?.verificationStatus === 'approved' || status?.canGoOnline) {
      router.replace('/(tabs)');
    }
  }, [router, status?.canGoOnline, status?.verificationStatus]);

  const valid = useMemo(
    () => fields.length > 0 && fields.every((f) => Boolean(answers[f.key]?.trim())),
    [fields, answers],
  );

  const setField = (key: string, value: string) => {
    if (!canEdit) return;
    setAnswers((prev) => ({
      ...prev,
      [key]: key === 'plate' ? value.toUpperCase() : value,
    }));
  };

  const onPickFile = async (key: string) => {
    if (!canEdit) return;
    const uri = await pickImage();
    if (uri) setField(key, uri);
  };

  const onSubmit = async () => {
    if (!valid || submitting || !canEdit) return;
    setSubmitting(true);
    try {
      await api.driver.submitVehicle({ answers });
      await refresh();
      router.replace('/(tabs)');
    } catch (e) {
      Alert.alert(
        'Gửi thông tin thất bại',
        e instanceof Error ? e.message : 'Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const serviceLabel =
    SERVICE_KIND_OPTIONS.find((o) => o.value === answers.service_kind)?.label ??
    answers.service_kind ??
    'Chọn loại dịch vụ';

  const askSignOut = async () => {
    const ok = await confirmAction(
      'Đăng xuất?',
      'Bạn sẽ cần đăng nhập lại để tiếp tục hoàn tất hồ sơ.',
      'Đăng xuất',
    );
    if (!ok) return;
    await signOut();
    router.replace('/auth/login');
  };

  return (
    <View style={styles.root}>
      <OnboardingHeader
        title="Yêu cầu phương tiện"
        rightLabel="Đăng xuất"
        onRightPress={() => void askSignOut()}
        onBack={() => {
          if (status?.onboardingSubmitted || status?.canGoOnline) {
            router.replace('/(tabs)');
          } else {
            router.replace('/onboarding/documents' as Href);
          }
        }}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 110 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.helper}>
          {readOnly
            ? 'Hồ sơ đang chờ duyệt. Bạn chỉ có thể xem thông tin phương tiện đã gửi.'
            : 'Điền đầy đủ thông tin phương tiện bên dưới rồi gửi để chờ duyệt.'}
        </Text>

        {loading ? (
          <ActivityIndicator color={BRAND.tealDark} style={{ marginTop: 32 }} />
        ) : (
          fields.map((field) => {
            if (field.key === 'service_kind' && field.dataType !== 'file') {
              return (
                <View key={field.id}>
                  <Text style={styles.label}>{field.name} *</Text>
                  <Pressable
                    style={styles.select}
                    disabled={!canEdit}
                    onPress={() => setPickerOpen((v) => !v)}
                  >
                    <Text style={styles.selectValue}>{serviceLabel}</Text>
                    <Ionicons
                      name={pickerOpen ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={BRAND.textMuted}
                    />
                  </Pressable>
                  {pickerOpen && canEdit ? (
                    <View style={styles.options}>
                      {SERVICE_KIND_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.value}
                          style={styles.optionRow}
                          onPress={() => {
                            setField('service_kind', opt.value);
                            setPickerOpen(false);
                          }}
                        >
                          <Text
                            style={[
                              styles.optionLabel,
                              opt.value === answers.service_kind ? styles.optionActive : null,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            }

            if (field.dataType === 'file') {
              const uri = answers[field.key];
              return (
                <View key={field.id}>
                  <Text style={styles.label}>{field.name} *</Text>
                  <Pressable
                    style={styles.dropzone}
                    disabled={!canEdit}
                    onPress={() => void onPickFile(field.key)}
                  >
                    {uri ? (
                      <>
                        <Image source={{ uri }} style={styles.preview} />
                        {canEdit ? (
                          <Text style={styles.dropReplace}>Nhấn để thay ảnh</Text>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <View style={styles.dropIcon}>
                          <Ionicons name="car-sport-outline" size={36} color={BRAND.tealDark} />
                        </View>
                        <Text style={styles.dropLabel}>Tải ảnh xe lên</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              );
            }

            return (
              <View key={field.id}>
                <Text style={styles.label}>{field.name} *</Text>
                <TextInput
                  style={styles.input}
                  editable={canEdit}
                  placeholder={
                    field.key === 'make_model'
                      ? 'Ví dụ: Honda Wave, Honda Civic...'
                      : field.key === 'plate'
                        ? 'Ví dụ: 67B1-123.45 hoặc 51G-859.95'
                        : field.key === 'color'
                          ? 'Ví dụ: Trắng, Đen, Đỏ...'
                          : `Nhập ${field.name.toLowerCase()}`
                  }
                  placeholderTextColor="#B0BABC"
                  autoCapitalize={field.key === 'plate' ? 'characters' : 'sentences'}
                  keyboardType={field.dataType === 'number' ? 'number-pad' : 'default'}
                  value={answers[field.key] ?? ''}
                  onChangeText={(t) => setField(field.key, t)}
                />
                {field.key === 'color' && canEdit ? (
                  <View style={styles.colorRow}>
                    {VEHICLE_COLOR_PRESETS.map((c) => (
                      <Pressable
                        key={c}
                        style={[
                          styles.colorChip,
                          answers.color === c ? styles.colorChipActive : null,
                        ]}
                        onPress={() => setField('color', c)}
                      >
                        <Text
                          style={[
                            styles.colorChipLabel,
                            answers.color === c ? styles.colorChipLabelActive : null,
                          ]}
                        >
                          {c}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {canEdit ? (
          <Pressable
            style={[styles.cta, !valid || submitting ? styles.ctaDisabled : null]}
            disabled={!valid || submitting}
            onPress={() => void onSubmit()}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.ctaLabel}>Gửi thông tin</Text>
            )}
          </Pressable>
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
    marginBottom: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: BRAND.text,
    marginBottom: 8,
    marginTop: 14,
  },
  input: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND.borderAlt,
    backgroundColor: BRAND.surface,
    paddingHorizontal: 14,
    fontSize: 15,
    color: BRAND.text,
  },
  select: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND.borderAlt,
    backgroundColor: BRAND.surface,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectValue: { fontSize: 15, color: BRAND.text, fontWeight: '600' },
  options: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND.border,
    backgroundColor: BRAND.surface,
    overflow: 'hidden',
  },
  optionRow: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BRAND.border,
  },
  optionLabel: { fontSize: 15, color: BRAND.text },
  optionActive: { color: BRAND.tealDark, fontWeight: '700' },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  colorChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  colorChipActive: { backgroundColor: BRAND.tealSoft },
  colorChipLabel: { fontSize: 13, color: BRAND.textSub, fontWeight: '600' },
  colorChipLabelActive: { color: BRAND.tealDark },
  dropzone: {
    minHeight: 160,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BRAND.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 8,
  },
  dropIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropLabel: { fontSize: 15, fontWeight: '700', color: BRAND.tealDark },
  preview: {
    width: '100%',
    height: 160,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  dropReplace: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: '600',
    color: BRAND.tealDark,
  },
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
});
