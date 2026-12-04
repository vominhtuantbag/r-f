import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';

const TRUST = [
  {
    icon: 'shield-checkmark-outline' as const,
    title: 'An toàn',
    sub: 'Bảo mật tuyệt đối',
  },
  {
    icon: 'flash-outline' as const,
    title: 'Nhanh chóng',
    sub: 'Tiết kiệm thời gian',
  },
  {
    icon: 'heart-outline' as const,
    title: 'Tiện lợi',
    sub: 'Mọi thứ trong tầm tay',
  },
];

export function TrustFooter() {
  return (
    <View style={styles.trustRow}>
      {TRUST.map((item) => (
        <View key={item.title} style={styles.trustItem}>
          <Ionicons name={item.icon} size={22} color={BRAND.tealDark} />
          <Text style={styles.trustTitle}>{item.title}</Text>
          <Text style={styles.trustSub}>{item.sub}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  trustRow: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 8,
  },
  trustItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  trustTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: BRAND.text,
    textAlign: 'center',
  },
  trustSub: {
    fontSize: 11,
    color: BRAND.textMuted,
    textAlign: 'center',
  },
});
