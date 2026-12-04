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
  'Đặt nhầm',
  'Không cần nữa',
  'Lý do khác',
] as const;

export type CancelSearchReason = (typeof REASONS)[number];

interface CancelSearchModalProps {
  visible: boolean;
  loading?: boolean;
  onClose: () => void;
  onConfirm: (reason: CancelSearchReason) => void;
}

/** Sheet xác nhận hủy tìm xe — 100% tiếng Việt. */
export function CancelSearchModal({
  visible,
  loading,
  onClose,
  onConfirm,
}: CancelSearchModalProps) {
  const [reason, setReason] = useState<CancelSearchReason>(REASONS[0]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={loading ? undefined : onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.title}>Hủy tìm xe?</Text>
          <Text style={styles.sub}>
            Chuyến đang tìm tài xế xe máy sẽ bị hủy. Bạn có thể đặt lại bất cứ lúc nào.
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
              <Text style={styles.keepLabel}>Tiếp tục tìm</Text>
            </Pressable>
            <Pressable
              style={[styles.cancelBtn, loading && styles.btnDisabled]}
              onPress={() => onConfirm(reason)}
              disabled={loading}
              accessibilityRole="button"
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.cancelLabel}>Hủy tìm xe</Text>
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
    backgroundColor: GOXE.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 28,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#D5DEE2',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: GOXE.text,
  },
  sub: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    color: GOXE.textSub,
    marginBottom: 14,
  },
  reasonLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: GOXE.textMuted,
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 12,
    marginBottom: 4,
  },
  reasonRowActive: {
    backgroundColor: GOXE.tealSoft,
  },
  reasonText: {
    fontSize: 14,
    fontWeight: '600',
    color: GOXE.textSub,
  },
  reasonTextActive: {
    color: GOXE.tealDark,
    fontWeight: '800',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  keepBtn: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: GOXE.border,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: GOXE.surface,
  },
  keepLabel: {
    fontWeight: '800',
    color: GOXE.text,
    fontSize: 14,
  },
  cancelBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: GOXE.danger,
  },
  cancelLabel: {
    fontWeight: '800',
    color: '#FFFFFF',
    fontSize: 14,
  },
  btnDisabled: { opacity: 0.7 },
});
