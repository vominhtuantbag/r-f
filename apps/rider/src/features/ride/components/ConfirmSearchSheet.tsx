import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { Currency } from '@ridefood/types';
import { GOXE } from '../../../theme/goxe';
import {
  formatCountdown,
  formatEtaMinutes,
  formatRideDistanceKm,
  formatRideMoney,
  paymentMethodLabel,
  searchStatusHint,
} from '../utils/format';

export type ConfirmSearchPhase = 'confirm' | 'searching' | 'timed_out';

interface ConfirmSearchSheetProps {
  phase: ConfirmSearchPhase;
  pickupTitle: string;
  dropoffTitle: string;
  fareMinor: number;
  currency: Currency;
  distanceMeters: number;
  durationSeconds: number | null;
  paymentMethod: string;
  notes?: string;
  promoCode?: string;
  remainingMs: number;
  cancelLockRemainingMs: number;
  booking?: boolean;
  cancelling?: boolean;
  retrying?: boolean;
  estimateLoading?: boolean;
  bottomInset?: number;
  onChangePayment?: () => void;
  onEditNotes?: () => void;
  onEditPromo?: () => void;
  onFindDriver: () => void;
  onCancelSearch: () => void;
  onRetry: () => void;
  onAbortTimedOut: () => void;
}

export function ConfirmSearchSheet({
  phase,
  pickupTitle,
  dropoffTitle,
  fareMinor,
  currency,
  distanceMeters,
  durationSeconds,
  paymentMethod,
  notes,
  promoCode,
  remainingMs,
  cancelLockRemainingMs,
  booking,
  cancelling,
  retrying,
  estimateLoading,
  bottomInset = 12,
  onChangePayment,
  onEditNotes,
  onEditPromo,
  onFindDriver,
  onCancelSearch,
  onRetry,
  onAbortTimedOut,
}: ConfirmSearchSheetProps) {
  const progress = useRef(new Animated.Value(0)).current;
  const cancelLocked = phase === 'searching' && cancelLockRemainingMs > 0;
  const meta = `${formatRideDistanceKm(distanceMeters)} • ${formatEtaMinutes(durationSeconds)}`;
  // Đủ chỗ cho home indicator / thanh trình duyệt mobile
  const safeBottom = Math.max(bottomInset, 12) + 16;

  useEffect(() => {
    if (phase !== 'searching') {
      progress.stopAnimation();
      progress.setValue(0);
      return;
    }
    const total = GOXE.searchTimeoutMs;
    const ratio = 1 - Math.min(1, Math.max(0, remainingMs / total));
    Animated.timing(progress, {
      toValue: ratio,
      duration: 280,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [phase, progress, remainingMs]);

  const barWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['4%', '100%'],
  });

  const tripBlock = (
    <View style={styles.tripCard}>
      <View style={styles.tripTop}>
        <View style={styles.bikeIcon}>
          <MaterialCommunityIcons name="motorbike" size={22} color={GOXE.tealDark} />
        </View>
        <View style={styles.tripMid}>
          <Text style={styles.bikeName}>{GOXE.bikeProductName}</Text>
          <Text style={styles.tripMeta}>
            {estimateLoading && !fareMinor ? 'Đang ước tính…' : meta}
          </Text>
        </View>
        <View style={styles.fareCol}>
          <Text style={styles.fare}>{formatRideMoney(fareMinor, currency)}</Text>
          <Pressable
            style={styles.payChip}
            onPress={phase === 'confirm' ? onChangePayment : undefined}
            disabled={phase !== 'confirm'}
            accessibilityRole="button"
          >
            <Text style={styles.payChipText} numberOfLines={1}>
              {paymentMethodLabel(paymentMethod)}
            </Text>
            {phase === 'confirm' ? <Text style={styles.paySwitch}>Đổi</Text> : null}
          </Pressable>
        </View>
      </View>

      <View style={styles.stopLine}>
        <View style={[styles.stopDot, { backgroundColor: GOXE.tealDark }]} />
        <View style={styles.stopCopy}>
          <Text style={styles.stopLabel}>Điểm đón</Text>
          <Text style={styles.stopValue} numberOfLines={1}>
            {pickupTitle}
          </Text>
        </View>
      </View>
      <View style={styles.stopLine}>
        <View style={[styles.stopDot, { backgroundColor: GOXE.danger }]} />
        <View style={styles.stopCopy}>
          <Text style={styles.stopLabel}>Điểm đến</Text>
          <Text style={styles.stopValue} numberOfLines={1}>
            {dropoffTitle}
          </Text>
        </View>
      </View>
    </View>
  );

  const footer = (() => {
    if (phase === 'timed_out') {
      return (
        <View style={[styles.footer, { paddingBottom: safeBottom }]}>
          <Pressable
            style={[styles.primaryBtn, retrying && styles.btnDisabled]}
            onPress={onRetry}
            disabled={retrying || cancelling}
            accessibilityRole="button"
          >
            {retrying ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryLabel}>Tìm lại (2 phút)</Text>
            )}
          </Pressable>
          <Pressable
            style={styles.secondaryBtn}
            onPress={onAbortTimedOut}
            disabled={cancelling || retrying}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryLabel}>
              {cancelling ? 'Đang hủy…' : 'Quay lại / Hủy'}
            </Text>
          </Pressable>
        </View>
      );
    }

    if (phase === 'confirm') {
      return (
        <View style={[styles.footer, { paddingBottom: safeBottom }]}>
          <Pressable
            style={[styles.primaryBtn, (booking || estimateLoading) && styles.btnDisabled]}
            onPress={onFindDriver}
            disabled={booking || estimateLoading}
            accessibilityRole="button"
          >
            {booking ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryLabel}>Tìm tài xế</Text>
            )}
          </Pressable>
        </View>
      );
    }

    return (
      <View style={[styles.footer, { paddingBottom: safeBottom }]}>
        <Pressable
          style={[
            styles.cancelBtn,
            (cancelLocked || cancelling) && styles.cancelBtnDisabled,
          ]}
          onPress={onCancelSearch}
          disabled={cancelLocked || cancelling}
          accessibilityRole="button"
          accessibilityState={{ disabled: cancelLocked || Boolean(cancelling) }}
        >
          {cancelling ? (
            <ActivityIndicator color={GOXE.danger} />
          ) : (
            <>
              <Ionicons
                name="close-circle-outline"
                size={18}
                color={cancelLocked ? '#F3A4A1' : GOXE.danger}
              />
              <Text
                style={[styles.cancelLabel, cancelLocked && styles.cancelLabelDisabled]}
              >
                {cancelLocked
                  ? `Hủy tìm xe (mở sau ${Math.ceil(cancelLockRemainingMs / 1000)}s)`
                  : 'Hủy tìm xe'}
              </Text>
            </>
          )}
        </Pressable>
        {cancelLocked ? (
          <Text style={styles.lockHint}>Chống bấm nhầm • Có thể hủy sau 15s</Text>
        ) : null}
      </View>
    );
  })();

  return (
    <View style={styles.sheet}>
      <View style={styles.handle} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {phase === 'searching' ? (
          <>
            <View style={styles.headerRow}>
              <View style={styles.headerCopy}>
                <Text style={styles.title}>Đang tìm tài xế xe máy gần bạn...</Text>
                <Text style={styles.subtitle}>{searchStatusHint(remainingMs)}</Text>
              </View>
              <View style={styles.timerBadge}>
                <Text style={styles.timerText}>{formatCountdown(remainingMs)}</Text>
              </View>
            </View>
            <View style={styles.progressTrack}>
              <Animated.View style={[styles.progressFill, { width: barWidth }]} />
            </View>
          </>
        ) : phase === 'confirm' ? (
          <Text style={styles.confirmTitle}>Xác nhận lộ trình & cước phí</Text>
        ) : (
          <>
            <View style={styles.timeoutIcon}>
              <Ionicons name="bicycle-outline" size={28} color={GOXE.tealDark} />
            </View>
            <Text style={styles.timeoutTitle}>Chưa tìm thấy tài xế quanh đây</Text>
            <Text style={styles.timeoutSub}>
              Hết 2 phút tìm kiếm mà chưa có tài xế Hỏa Tiễn Bike nhận chuyến. Bạn có thể tìm
              lại hoặc quay lại chỉnh điểm đón / điểm đến.
            </Text>
          </>
        )}

        {phase !== 'timed_out' ? tripBlock : null}

        {phase === 'confirm' ? (
          <View style={styles.extraRow}>
            <Pressable style={styles.extraChip} onPress={onEditNotes}>
              <Ionicons name="create-outline" size={15} color={GOXE.tealDark} />
              <Text style={styles.extraLabel} numberOfLines={1}>
                {notes?.trim() ? notes : 'Ghi chú'}
              </Text>
            </Pressable>
            <Pressable style={styles.extraChip} onPress={onEditPromo}>
              <Ionicons name="pricetag-outline" size={15} color={GOXE.tealDark} />
              <Text style={styles.extraLabel} numberOfLines={1}>
                {promoCode?.trim() ? promoCode : 'Mã khuyến mãi'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {phase === 'searching' ? (
          <View style={styles.tipBox}>
            <Ionicons name="bulb-outline" size={16} color={GOXE.tealDark} />
            <Text style={styles.tipText}>
              Mẹo nhỏ: Hãy đứng ở vị trí thoáng, dễ thấy xe máy và bật sẵn điện thoại để tài xế
              liên hệ.
            </Text>
          </View>
        ) : null}
      </ScrollView>

      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
    backgroundColor: GOXE.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    overflow: 'hidden',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#D5DEE2',
    marginBottom: 10,
  },
  scroll: {
    flex: 1,
    minHeight: 0,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: GOXE.border,
    backgroundColor: GOXE.surface,
  },
  confirmTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: GOXE.text,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  headerCopy: { flex: 1, minWidth: 0 },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: GOXE.text,
    lineHeight: 22,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 12,
    color: GOXE.textSub,
    lineHeight: 17,
    fontWeight: '500',
  },
  timerBadge: {
    backgroundColor: GOXE.tealSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#C7EBEE',
  },
  timerText: {
    fontSize: 13,
    fontWeight: '800',
    color: GOXE.tealDark,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: GOXE.tealSoft,
    overflow: 'hidden',
    marginBottom: 14,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: GOXE.tealDark,
  },
  tripCard: {
    borderWidth: 1,
    borderColor: GOXE.border,
    borderRadius: 16,
    padding: 12,
    backgroundColor: '#FAFCFC',
    gap: 10,
    marginBottom: 12,
  },
  tripTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bikeIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: GOXE.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripMid: { flex: 1, minWidth: 0 },
  bikeName: {
    fontSize: 14,
    fontWeight: '800',
    color: GOXE.text,
  },
  tripMeta: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
    color: GOXE.textMuted,
  },
  fareCol: { alignItems: 'flex-end', gap: 4 },
  fare: {
    fontSize: 17,
    fontWeight: '800',
    color: GOXE.tealDark,
  },
  payChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 130,
  },
  payChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: GOXE.textSub,
  },
  paySwitch: {
    fontSize: 11,
    fontWeight: '800',
    color: GOXE.tealDark,
  },
  stopLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  stopDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 4,
  },
  stopCopy: { flex: 1, minWidth: 0 },
  stopLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: GOXE.textMuted,
  },
  stopValue: {
    fontSize: 13,
    fontWeight: '700',
    color: GOXE.text,
    marginTop: 1,
  },
  extraRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  extraChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: GOXE.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: GOXE.surface,
  },
  extraLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: GOXE.textSub,
  },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: GOXE.tealSoft,
    borderRadius: 12,
    padding: 12,
    marginBottom: 4,
  },
  tipText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: GOXE.textSub,
    fontWeight: '500',
  },
  primaryBtn: {
    backgroundColor: GOXE.tealDark,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryLabel: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 16,
  },
  cancelBtn: {
    borderWidth: 1.5,
    borderColor: '#F5C2C0',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#FFF8F8',
  },
  cancelBtnDisabled: {
    borderColor: '#F0D0CE',
    backgroundColor: '#FBF6F6',
  },
  cancelLabel: {
    color: GOXE.danger,
    fontWeight: '800',
    fontSize: 15,
  },
  cancelLabelDisabled: {
    color: '#F3A4A1',
  },
  lockHint: {
    marginTop: 8,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: GOXE.textMuted,
  },
  timeoutIcon: {
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: GOXE.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  timeoutTitle: {
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    color: GOXE.text,
    marginBottom: 8,
  },
  timeoutSub: {
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 19,
    color: GOXE.textSub,
    marginBottom: 8,
    paddingHorizontal: 8,
  },
  secondaryBtn: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: GOXE.border,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: GOXE.surface,
  },
  secondaryLabel: {
    color: GOXE.text,
    fontWeight: '800',
    fontSize: 14,
  },
  btnDisabled: { opacity: 0.7 },
});
