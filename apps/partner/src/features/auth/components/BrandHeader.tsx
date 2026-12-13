import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BRAND } from '../../../theme/brand';

export function BrandHeader({
  brandName = 'HỎA TIỄN ĐỐI TÁC',
  tagline = BRAND.tagline,
}: {
  brandName?: string;
  tagline?: string;
}) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.brand}>{brandName.toUpperCase()}</Text>
      <Text style={styles.sub}>{tagline}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 14,
  },
  brand: {
    fontSize: 30,
    fontWeight: '900',
    color: BRAND.tealDark,
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  sub: {
    marginTop: 4,
    fontSize: 14,
    color: BRAND.tealDark,
    fontWeight: '600',
  },
});
