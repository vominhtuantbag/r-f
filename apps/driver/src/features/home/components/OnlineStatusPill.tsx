import React from 'react';
import { Platform, StyleSheet, Switch, Text, View } from 'react-native';
import { BRAND } from '../../../theme/brand';

interface OnlineStatusPillProps {
  online: boolean;
  disabled?: boolean;
  /** Đang gửi presence — chặn double-tap, UI vẫn giữ trạng thái optimistic. */
  busy?: boolean;
  onToggle: (next: boolean) => void;
}

export function OnlineStatusPill({
  online,
  disabled,
  busy,
  onToggle,
}: OnlineStatusPillProps) {
  const label = online ? 'Trực tuyến' : 'Ngoại tuyến';
  const locked = Boolean(disabled || busy);
  return (
    <View style={[styles.pill, locked ? styles.pillDisabled : null]}>
      <View style={styles.status}>
        <View style={[styles.dot, online ? styles.dotOn : styles.dotOff]} />
        <Text style={[styles.label, online ? styles.labelOn : styles.labelOff]}>{label}</Text>
      </View>
      <Switch
        value={online}
        disabled={locked}
        onValueChange={onToggle}
        trackColor={{ false: '#CBD5E1', true: BRAND.teal }}
        thumbColor="#FFFFFF"
        ios_backgroundColor="#CBD5E1"
        accessibilityLabel={label}
        accessibilityState={{ disabled: locked, checked: online, busy: Boolean(busy) }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.12,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 4 },
      web: { boxShadow: '0 6px 18px rgba(15,23,42,0.12)' } as object,
      default: {},
    }),
  },
  pillDisabled: { opacity: 0.72 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOn: { backgroundColor: BRAND.tealDark },
  dotOff: { backgroundColor: '#94A3B8' },
  label: { fontSize: 13, fontWeight: '700' },
  labelOn: { color: BRAND.tealDark },
  labelOff: { color: '#64748B' },
});
