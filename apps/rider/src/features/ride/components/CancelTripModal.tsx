import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GOXE } from '../../../theme/goxe';

const REASONS = [
  'Đợi quá lâu',
  'Đổi điểm đón / điểm đến',
  'Tài xế yêu cầu hủy',
  'Đặt nhầm',
  'Không cần nữa',
  'Lý do khác',
] as const;

export type CancelTripReason = (typeof REASONS)[number];

interface CancelTripModalProps {
  visible: boolean;
  loading?: boolean;
  onClose: () => void;
  onConfirm: (reason: CancelTripReason) => void;
}

/** Sheet hủy chuyến đã có tài xế — 100% tiếng Việt. */
export function CancelTripModal({
  visible,
  loading,
  onClose,
  onConfirm,
}: CancelTripModalProps) {
  const [reason, setReason] = useState<CancelTripReason>(REASONS[0]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={loading ? undefined : onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.title}>Hủy chuyến?</Text>
          <Text style={styles.sub}>
            Tài xế sẽ được thông báo. Phí hủy có thể được áp dụng tùy chính sách thị trường.
          </Text>

          <Text style={styles.reasonLabel}>Lý do hủy</Text>
          {REASONS.map((item) => {
            const selected = item === reason;
            return (
              <Pressable
                key={item}
                style={[styles.reasonRow, selected && styles.reasonRowActive]}
                onPress={() => setReason(item)}
                disabled={loading}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={selected ? GOXE.tealDark : GOXE.textMuted}
                />
                <Text style={[styles.reasonText, selected && styles.reasonTextActive]}>
                  {item}
                </Text>
              </Pressable>
            );
          })}

          <View style={styles.actions}>
            <Pressable
              style={styles.keepBtn}
              onPress={onClose}
              disabled={loading}
              accessibilityRole="button"
            >
              <Text style={styles.keepLabel}>Giữ chuyến</Text>
            </Pressable>
            <Pressable
              style={styles.cancelBtn}
              onPress={() => onConfirm(reason)}
              disabled={loading}
              accessibilityRole="button"
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.cancelLabel}>Xác nhận hủy</Text>
              )}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 18,
    paddingBottom: 28,
    paddingTop: 8,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#D1D5DB',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: GOXE.text,
    marginBottom: 6,
  },
  sub: {
    fontSize: 13,
    lineHeight: 18,
    color: GOXE.textSub,
    marginBottom: 14,
  },
  reasonLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: GOXE.textMuted,
    marginBottom: 8,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginBottom: 4,
  },
  reasonRowActive: {
    backgroundColor: GOXE.tealSoft,
  },
  reasonText: {
    fontSize: 14,
    fontWeight: '600',
    color: GOXE.text,
  },
  reasonTextActive: {
    color: GOXE.tealDark,
    fontWeight: '800',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  keepBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: GOXE.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keepLabel: {
    fontWeight: '800',
    color: GOXE.text,
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#DC4C3E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelLabel: {
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
