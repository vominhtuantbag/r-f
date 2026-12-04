import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { AssignedDriverInfo, Currency } from '@ridefood/types';
import { GOXE } from '../../../theme/goxe';
import { formatRideMoney } from '../utils/format';

interface ActiveTrackingSheetProps {
  pinCode: string;
  showPin?: boolean;
  showCancel?: boolean;
  driver: AssignedDriverInfo | null;
  driverLoading?: boolean;
  pickupAddress: string;
  dropoffAddress: string;
  fareMinor: number;
  currency: Currency;
  cancelling?: boolean;
  bottomInset?: number;
  unreadChat?: number;
  onMessage: () => void;
  onCall: () => void;
  onShare: () => void;
  onCancel: () => void;
}

function spacedPin(code: string): string {
  return code
    .replace(/\D/g, '')
    .slice(0, 4)
    .split('')
    .join('   ');
}

export function ActiveTrackingSheet({
  pinCode,
  showPin = true,
  showCancel = true,
  driver,
  driverLoading,
  pickupAddress,
  dropoffAddress,
  fareMinor,
  currency,
  cancelling,
  bottomInset = 12,
  unreadChat = 0,
  onMessage,
  onCall,
  onShare,
  onCancel,
}: ActiveTrackingSheetProps) {
  const safeBottom = Math.max(bottomInset, 12) + 12;
  const vehicleLine =
    driver?.vehicleMakeModel && driver?.vehicleColor
      ? `${driver.vehicleMakeModel} • Màu ${driver.vehicleColor}`
      : driver?.vehicleLabel || 'Xe máy Hỏa Tiễn';
  const plate = driver?.vehiclePlate
    ? driver.vehiclePlate.replace(/-/g, ' - ')
    : '—';

  return (
    <View style={styles.sheet}>
      <View style={styles.handle} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: safeBottom }]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* PIN — chỉ hiện khi đang đón */}
        {showPin ? (
          <View style={styles.pinCard}>
            <MaterialCommunityIcons
              name="key-variant"
              size={18}
              color={GOXE.teal}
              style={styles.pinIcon}
            />
            <Text style={styles.pinLabel}>Mã xác nhận lên xe</Text>
            <Text style={styles.pinDigits}>{spacedPin(pinCode || '0000')}</Text>
          </View>
        ) : null}

        {/* Driver row */}
        <View style={styles.driverRow}>
          <View style={styles.avatarRing}>
            {driver?.avatarUrl ? (
              <Image source={{ uri: driver.avatarUrl }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarFallback}>
                <Ionicons name="person" size={26} color={GOXE.tealDark} />
              </View>
            )}
          </View>
          <View style={styles.driverMid}>
            {driverLoading && !driver ? (
              <ActivityIndicator color={GOXE.tealDark} />
            ) : (
              <>
                <View style={styles.nameRow}>
                  <Text style={styles.driverName} numberOfLines={1}>
                    {driver?.fullName || 'Tài xế Hỏa Tiễn'}
                  </Text>
                  <Text style={styles.star}>★</Text>
                  <Text style={styles.rating}>
                    {(driver?.ratingAvg ?? 4.9).toFixed(1)}
                  </Text>
                </View>
                <Text style={styles.vehicleLine} numberOfLines={1}>
                  {vehicleLine}
                </Text>
              </>
            )}
          </View>
          <View style={styles.plateBadge}>
            <Text style={styles.plateText}>{plate}</Text>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.actionsRow}>
          <Pressable style={styles.msgBtn} onPress={onMessage} accessibilityRole="button">
            <Ionicons name="chatbubble" size={16} color="#FFFFFF" />
            <Text style={styles.msgLabel}>Nhắn tin cho tài xế</Text>
            {unreadChat > 0 ? (
              <View style={styles.unread}>
                <Text style={styles.unreadText}>{unreadChat}</Text>
              </View>
            ) : null}
          </Pressable>
          <Pressable style={styles.softBtn} onPress={onCall} accessibilityRole="button">
            <Ionicons name="call" size={18} color={GOXE.tealDark} />
            <Text style={styles.softLabel}>Gọi điện</Text>
          </Pressable>
          <Pressable style={styles.softBtn} onPress={onShare} accessibilityRole="button">
            <Ionicons name="share-social" size={18} color={GOXE.tealDark} />
            <Text style={styles.softLabel}>Chia sẻ</Text>
          </Pressable>
        </View>

        {/* Stops */}
        <View style={styles.stopsBlock}>
          <View style={styles.stopRow}>
            <View style={styles.stopRail}>
              <View style={[styles.stopDot, { backgroundColor: GOXE.tealDark }]} />
              <View style={styles.stopConnector} />
            </View>
            <Text style={styles.stopText} numberOfLines={2}>
              <Text style={styles.stopPrefix}>Điểm đón: </Text>
              {pickupAddress}
            </Text>
          </View>
          <View style={styles.stopRow}>
            <View style={styles.stopRail}>
              <View style={[styles.stopDot, { backgroundColor: '#F87171' }]} />
            </View>
            <Text style={styles.stopText} numberOfLines={2}>
              <Text style={styles.stopPrefix}>Điểm đến: </Text>
              {dropoffAddress}
            </Text>
          </View>
        </View>

        <View style={styles.fareDivider} />
        <Text style={styles.fare}>{formatRideMoney(fareMinor, currency)}</Text>
        <View style={styles.fareDivider} />

        {showCancel ? (
          <Pressable
            style={styles.cancelBtn}
            onPress={onCancel}
            disabled={cancelling}
            accessibilityRole="button"
          >
            <Text style={styles.cancelLabel}>
              {cancelling ? 'Đang hủy…' : 'Hủy chuyến'}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
    backgroundColor: GOXE.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#D1D5DB',
    marginTop: 10,
    marginBottom: 10,
  },
  scroll: { flex: 1, minHeight: 0 },
  scrollContent: {
    paddingHorizontal: 16,
  },
  pinCard: {
    backgroundColor: GOXE.tealSoft,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: GOXE.teal,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginBottom: 14,
  },
  pinIcon: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  pinLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: GOXE.textSub,
    marginBottom: 6,
  },
  pinDigits: {
    fontSize: 28,
    fontWeight: '800',
    color: GOXE.text,
    letterSpacing: 2,
  },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  avatarRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: GOXE.teal,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  avatarFallback: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: GOXE.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverMid: { flex: 1, minWidth: 0 },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  driverName: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '800',
    color: GOXE.text,
  },
  star: { color: '#F5B400', fontSize: 13 },
  rating: {
    fontSize: 13,
    fontWeight: '800',
    color: GOXE.tealDark,
  },
  vehicleLine: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '500',
    color: GOXE.textMuted,
  },
  plateBadge: {
    borderWidth: 1.5,
    borderColor: '#334155',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    maxWidth: 108,
  },
  plateText: {
    fontSize: 11,
    fontWeight: '800',
    color: GOXE.text,
    textAlign: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  msgBtn: {
    flex: 0.52,
    height: 46,
    borderRadius: 12,
    backgroundColor: GOXE.tealDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  msgLabel: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12,
  },
  unread: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  unreadText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  softBtn: {
    flex: 0.24,
    height: 46,
    borderRadius: 12,
    backgroundColor: GOXE.tealSoft,
    borderWidth: 1,
    borderColor: '#BCEBF0',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  softLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: GOXE.tealDark,
  },
  stopsBlock: {
    marginBottom: 10,
  },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F1F5F9',
  },
  stopRail: {
    width: 14,
    alignItems: 'center',
  },
  stopDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  stopConnector: {
    width: 2,
    flexGrow: 1,
    minHeight: 16,
    marginTop: 3,
    backgroundColor: '#E2E8F0',
    borderRadius: 1,
  },
  stopText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: GOXE.text,
    fontWeight: '600',
  },
  stopPrefix: {
    fontWeight: '800',
    color: GOXE.textSub,
  },
  fareDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#F1F5F9',
    marginVertical: 8,
  },
  fare: {
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
    color: GOXE.tealDark,
  },
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
  cancelLabel: {
    color: '#DC4C3E',
    fontWeight: '700',
    fontSize: 14,
  },
});
