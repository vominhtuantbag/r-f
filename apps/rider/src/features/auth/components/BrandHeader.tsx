import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GOXE } from '../../../theme/goxe';

export function BrandHeader({ brandName }: { brandName: string }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.brand}>{brandName.toUpperCase()}</Text>
      <Text style={styles.sub}>Nhanh hỏa tốc</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 10,
  },
  brand: {
    fontSize: 34,
    fontWeight: '900',
    color: GOXE.tealDark,
    letterSpacing: 1.2,
  },
  sub: {
    marginTop: 4,
    fontSize: 13,
    color: GOXE.textMuted,
    fontWeight: '500',
  },
});
