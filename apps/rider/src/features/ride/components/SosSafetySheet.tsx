import React from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GOXE } from '../../../theme/goxe';

interface SosSafetySheetProps {
  visible: boolean;
  onClose: () => void;
  rideCode?: string;
}

/** Sheet an toàn / SOS — tiếng Việt. */
export function SosSafetySheet({ visible, onClose, rideCode }: SosSafetySheetProps) {
  const callHotline = () => {
    void Linking.openURL(`tel:${GOXE.hotline}`);
  };
  const callPolice = () => {
    void Linking.openURL('tel:113');
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <View style={styles.iconWrap}>
            <Ionicons name="shield-checkmark" size={28} color={GOXE.tealDark} />
          </View>
          <Text style={styles.title}>Trung tâm an toàn</Text>
          <Text style={styles.sub}>
            Nếu bạn cần hỗ trợ khẩn cấp, hãy gọi đường dây nóng Hỏa Tiễn hoặc cơ quan chức năng.
            {rideCode ? ` Mã chuyến: ${rideCode}.` : ''}
          </Text>

          <Pressable style={styles.primary} onPress={callHotline} accessibilityRole="button">
            <Ionicons name="call" size={18} color="#FFFFFF" />
            <Text style={styles.primaryLabel}>Gọi hotline {GOXE.hotline}</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={callPolice} accessibilityRole="button">
            <Ionicons name="warning" size={18} color="#DC4C3E" />
            <Text style={styles.secondaryLabel}>Gọi công an 113</Text>
          </Pressable>
          <Pressable style={styles.close} onPress={onClose}>
            <Text style={styles.closeLabel}>Đóng</Text>
          </Pressable>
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
  iconWrap: {
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: GOXE.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  title: {
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '800',
    color: GOXE.text,
    marginBottom: 6,
  },
  sub: {
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 18,
    color: GOXE.textSub,
    marginBottom: 16,
  },
  primary: {
    height: 48,
    borderRadius: 12,
    backgroundColor: GOXE.tealDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  primaryLabel: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  secondary: {
    height: 48,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryLabel: { color: '#DC4C3E', fontWeight: '800', fontSize: 15 },
  close: { alignItems: 'center', paddingVertical: 14 },
  closeLabel: { color: GOXE.textMuted, fontWeight: '700' },
});
