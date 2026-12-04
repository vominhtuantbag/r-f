import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { BRAND } from '../../../theme/brand';

/** Marker vị trí + vòng radar khi Trực tuyến. */
export function RadarPulse({ active }: { active: boolean }) {
  const pulseA = useRef(new Animated.Value(0)).current;
  const pulseB = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      pulseA.setValue(0);
      pulseB.setValue(0);
      return;
    }
    const loop = (value: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(value, {
            toValue: 1,
            duration: 2200,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      );
    const a = loop(pulseA, 0);
    const b = loop(pulseB, 900);
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [active, pulseA, pulseB]);

  if (!active) {
    return (
      <View style={styles.wrap} pointerEvents="none">
        <View style={styles.dotOffline} />
      </View>
    );
  }

  const ring = (value: Animated.Value) => ({
    opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
    transform: [
      {
        scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.55, 2.4] }),
      },
    ],
  });

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Animated.View style={[styles.ring, ring(pulseA)]} />
      <Animated.View style={[styles.ring, ring(pulseB)]} />
      <View style={styles.dotOnline} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    borderColor: BRAND.teal,
    backgroundColor: 'rgba(36,184,196,0.12)',
  },
  dotOnline: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#0F3D42',
    borderWidth: 3,
    borderColor: BRAND.teal,
  },
  dotOffline: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#94A3B8',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});
