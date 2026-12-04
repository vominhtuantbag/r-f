import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { GOXE } from '../../../theme/goxe';

/** Vòng radar quanh điểm đón khi đang tìm tài xế xe máy. */
export function SearchRadarOverlay({ active = true }: { active?: boolean }) {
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
            duration: 2400,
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
    const b = loop(pulseB, 1000);
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [active, pulseA, pulseB]);

  if (!active) return null;

  const ring = (value: Animated.Value) => ({
    opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
    transform: [
      {
        scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.5, 2.6] }),
      },
    ],
  });

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Animated.View style={[styles.ringOuter, ring(pulseA)]} />
      <Animated.View style={[styles.ringInner, ring(pulseB)]} />
      <View style={styles.dot} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '18%',
  },
  ringOuter: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    borderColor: GOXE.teal,
    backgroundColor: 'rgba(36,184,196,0.12)',
  },
  ringInner: {
    position: 'absolute',
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: GOXE.tealDark,
    backgroundColor: 'rgba(27,168,181,0.14)',
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: GOXE.tealDark,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});
