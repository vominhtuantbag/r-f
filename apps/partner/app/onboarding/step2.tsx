import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOnboarding } from '../../src/features/onboarding/OnboardingContext';
import { saveRestaurantSetup } from '../../src/features/partner/partnerApi';
import { useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';

const TIME_SLOTS = [
  '05:00', '06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '12:00',
  '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00',
  '21:00', '22:00', '23:00', '23:30',
];

export default function OnboardingStep2Screen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, isReady } = useAuth();
  const { draft, patchDraft } = useOnboarding();

  const [saving, setSaving] = useState(false);
  const [applyAllDays, setApplyAllDays] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<{
    dayKey: string;
    field: 'open' | 'close';
  } | null>(null);

  if (isReady && !isAuthenticated) {
    return <Redirect href="/auth/login" />;
  }

  const updateDay = (
    dayKey: string,
    patch: Partial<{ enabled: boolean; open: string; close: string }>,
  ) => {
    patchDraft({
      openingHours: draft.openingHours.map((d) =>
        d.key === dayKey ? { ...d, ...patch } : d,
      ),
    });
  };

  const updateAllDays = (
    patch: Partial<{ enabled: boolean; open: string; close: string }>,
  ) => {
    patchDraft({
      openingHours: draft.openingHours.map((d) => ({ ...d, ...patch })),
    });
  };

  const toggleApplyAllDays = () => {
    const next = !applyAllDays;
    setApplyAllDays(next);
    if (next) {
      const seed =
        draft.openingHours.find((d) => d.enabled) ??
        draft.openingHours[0] ?? { enabled: true, open: '06:00', close: '22:00' };
      updateAllDays({
        enabled: seed.enabled,
        open: seed.open,
        close: seed.close,
      });
    }
  };

  const allRow = draft.openingHours[0] ?? {
    key: 'all',
    label: 'Tất cả',
    enabled: true,
    open: '06:00',
    close: '22:00',
  };

  const onFinish = async () => {
    if (!user?.id || saving) return;
    setSaving(true);
    try {
      await saveRestaurantSetup({
        restaurantId: draft.restaurantId,
        ownerId: user.id,
        name: draft.name,
        ownerName: draft.ownerName,
        cuisines: draft.cuisines,
        address: draft.address,
        lat: draft.lat,
        lng: draft.lng,
        logoUrl: draft.logoUrl,
        coverUrl: draft.coverUrl,
        openingHours: draft.openingHours,
      });
      router.replace('/(tabs)');
    } catch (e) {
      Alert.alert(
        'Không lưu được hồ sơ',
        e instanceof Error ? e.message : 'Vui lòng thử lại.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={BRAND.text} />
        </Pressable>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: '100%' }]} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 96 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.stepLabel}>Bước 2 trên 2</Text>
        <Text style={styles.heading}>Giờ mở cửa</Text>
        <Text style={styles.subHeading}>Thời gian quán mở nhận đơn</Text>

        <Pressable
          style={styles.applyAllRow}
          onPress={toggleApplyAllDays}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: applyAllDays }}
          accessibilityLabel="Áp dụng tất cả các ngày"
        >
          <View style={[styles.checkbox, applyAllDays && styles.checkboxChecked]}>
            {applyAllDays ? (
              <Ionicons name="checkmark" size={14} color="#FFFFFF" />
            ) : null}
          </View>
          <Text style={styles.applyAllLabel}>Áp dụng tất cả các ngày</Text>
        </Pressable>

        <View style={styles.card}>
          {applyAllDays ? (
            <View style={styles.dayRow}>
              <Text style={styles.dayLabel}>Tất cả</Text>
              <View style={styles.timeGroup}>
                <Pressable
                  disabled={!allRow.enabled}
                  onPress={() => setPickerTarget({ dayKey: 'ALL', field: 'open' })}
                  accessibilityLabel="Tất cả các ngày mở cửa"
                >
                  <Text
                    style={[styles.timeText, !allRow.enabled && styles.timeDisabled]}
                  >
                    {allRow.open}
                  </Text>
                </Pressable>
                <Text style={styles.timeDash}>–</Text>
                <Pressable
                  disabled={!allRow.enabled}
                  onPress={() => setPickerTarget({ dayKey: 'ALL', field: 'close' })}
                  accessibilityLabel="Tất cả các ngày đóng cửa"
                >
                  <Text
                    style={[styles.timeText, !allRow.enabled && styles.timeDisabled]}
                  >
                    {allRow.close}
                  </Text>
                </Pressable>
              </View>
              <Switch
                value={allRow.enabled}
                onValueChange={(v) => updateAllDays({ enabled: v })}
                trackColor={{ false: '#CBD5E1', true: BRAND.tealDark }}
                thumbColor="#FFFFFF"
                accessibilityLabel="Bật hoặc tắt tất cả các ngày"
              />
            </View>
          ) : (
            draft.openingHours.map((day, idx) => (
              <View
                key={day.key}
                style={[styles.dayRow, idx > 0 && styles.dayRowBorder]}
              >
                <Text style={styles.dayLabel}>{day.label}</Text>
                <View style={styles.timeGroup}>
                  <Pressable
                    disabled={!day.enabled}
                    onPress={() => setPickerTarget({ dayKey: day.key, field: 'open' })}
                    accessibilityLabel={`${day.label} mở cửa`}
                  >
                    <Text
                      style={[styles.timeText, !day.enabled && styles.timeDisabled]}
                    >
                      {day.open}
                    </Text>
                  </Pressable>
                  <Text style={styles.timeDash}>–</Text>
                  <Pressable
                    disabled={!day.enabled}
                    onPress={() => setPickerTarget({ dayKey: day.key, field: 'close' })}
                    accessibilityLabel={`${day.label} đóng cửa`}
                  >
                    <Text
                      style={[styles.timeText, !day.enabled && styles.timeDisabled]}
                    >
                      {day.close}
                    </Text>
                  </Pressable>
                </View>
                <Switch
                  value={day.enabled}
                  onValueChange={(v) => updateDay(day.key, { enabled: v })}
                  trackColor={{ false: '#CBD5E1', true: BRAND.tealDark }}
                  thumbColor="#FFFFFF"
                  accessibilityLabel={`Bật hoặc tắt ${day.label}`}
                />
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <Pressable
          style={styles.outlineBtn}
          onPress={() => router.back()}
          disabled={saving}
        >
          <Text style={styles.outlineBtnLabel}>Quay lại</Text>
        </Pressable>
        <Pressable
          style={[styles.primaryBtn, saving && { opacity: 0.7 }]}
          onPress={() => void onFinish()}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryBtnLabel}>Hoàn tất</Text>
          )}
        </Pressable>
      </View>

      <Modal
        visible={Boolean(pickerTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerTarget(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setPickerTarget(null)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {pickerTarget?.field === 'open' ? 'Chọn giờ mở cửa' : 'Chọn giờ đóng cửa'}
            </Text>
            <ScrollView style={{ maxHeight: 320 }}>
              <View style={styles.slotGrid}>
                {TIME_SLOTS.map((slot) => (
                  <Pressable
                    key={slot}
                    style={styles.slotBtn}
                    onPress={() => {
                      if (pickerTarget) {
                        if (pickerTarget.dayKey === 'ALL') {
                          updateAllDays({
                            [pickerTarget.field]: slot,
                            enabled: true,
                          });
                        } else {
                          updateDay(pickerTarget.dayKey, {
                            [pickerTarget.field]: slot,
                          });
                        }
                      }
                      setPickerTarget(null);
                    }}
                  >
                    <Text style={styles.slotLabel}>{slot}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BRAND.surface },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  backBtn: { padding: 4 },
  progressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 99,
    backgroundColor: BRAND.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: BRAND.tealDark,
    borderRadius: 99,
  },
  content: { paddingHorizontal: 16, paddingTop: 6 },
  stepLabel: { fontSize: 13, color: BRAND.textMuted, fontWeight: '600' },
  heading: { fontSize: 26, fontWeight: '800', color: BRAND.text, marginTop: 4 },
  subHeading: { fontSize: 14, color: BRAND.textMuted, marginTop: 4, marginBottom: 14 },
  applyAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
    paddingVertical: 4,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: BRAND.border,
    backgroundColor: BRAND.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    borderColor: BRAND.teal,
    backgroundColor: BRAND.teal,
  },
  applyAllLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: BRAND.text,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BRAND.border,
    backgroundColor: BRAND.surface,
    overflow: 'hidden',
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 8,
  },
  dayRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BRAND.border,
  },
  dayLabel: { flex: 1, fontSize: 15, fontWeight: '700', color: BRAND.text },
  timeGroup: { flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 6 },
  timeText: { fontSize: 14, fontWeight: '700', color: BRAND.tealDark },
  timeDisabled: { color: '#94A3B8' },
  timeDash: { color: BRAND.textMuted },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 12,
    backgroundColor: BRAND.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BRAND.border,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  outlineBtn: {
    flex: 1,
    height: 52,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnLabel: { color: BRAND.tealDark, fontSize: 15, fontWeight: '800' },
  primaryBtn: {
    flex: 1,
    height: 52,
    borderRadius: 999,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnLabel: { color: '#fff', fontSize: 15, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: BRAND.surface,
    borderRadius: 18,
    padding: 16,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: BRAND.text,
    marginBottom: 12,
    textAlign: 'center',
  },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  slotBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: BRAND.tealSoft,
  },
  slotLabel: { fontSize: 14, fontWeight: '700', color: BRAND.tealDark },
});
