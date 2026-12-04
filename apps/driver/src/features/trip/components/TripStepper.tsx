import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';
import type { ActiveTripPhase } from '../types';

const STEPS = [
  { key: 'pickup', label: 'Đón khách' },
  { key: 'ride', label: 'Chuyến đi' },
  { key: 'payment', label: 'Thanh toán' },
] as const;

function activeIndex(phase: ActiveTripPhase): number {
  switch (phase) {
    case 'ARRIVING_PICKUP':
    case 'AT_PICKUP':
      return 0;
    case 'ON_TRIP':
      return 1;
    case 'COLLECT_PAYMENT':
    case 'TRIP_COMPLETE':
      return 2;
    default:
      return 0;
  }
}

export function TripStepper({ phase }: { phase: ActiveTripPhase }) {
  const active = activeIndex(phase);

  return (
    <View style={styles.row}>
      {STEPS.map((step, i) => {
        const done = i < active;
        const current = i === active;
        return (
          <View key={step.key} style={styles.col}>
            <View
              style={[
                styles.bar,
                done || current ? styles.barActive : styles.barIdle,
              ]}
            />
            <View style={styles.labelRow}>
              {done ? (
                <Ionicons name="checkmark" size={14} color={BRAND.tealDark} />
              ) : null}
              <Text
                style={[
                  styles.label,
                  done || current ? styles.labelActive : styles.labelIdle,
                ]}
              >
                {step.label}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  col: { flex: 1, gap: 6 },
  bar: {
    height: 4,
    borderRadius: 999,
  },
  barActive: { backgroundColor: BRAND.tealDark },
  barIdle: { backgroundColor: '#E2E8F0' },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  labelActive: {
    color: '#0F172A',
    fontWeight: '800',
  },
  labelIdle: {
    color: '#94A3B8',
  },
});
