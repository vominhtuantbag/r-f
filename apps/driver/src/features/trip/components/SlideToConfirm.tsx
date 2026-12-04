import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';

interface SlideToConfirmProps {
  label: string;
  busy?: boolean;
  onConfirm: () => void;
}

const THUMB = 48;
const THRESHOLD = 0.72;

/**
 * Trượt để kết thúc chuyến — chỉ một CTA (không nút «Kết thúc chuyến» riêng).
 * Web: pointer drag trên track.
 */
export function SlideToConfirm({ label, busy, onConfirm }: SlideToConfirmProps) {
  const [trackW, setTrackW] = useState(0);
  const [offset, setOffset] = useState(0);
  const startX = useRef(0);
  const offsetRef = useRef(0);
  const confirmed = useRef(false);
  const pointerOrigin = useRef(0);
  const dragging = useRef(false);

  const maxX = Math.max(0, trackW - THUMB - 8);

  const finish = () => {
    if (confirmed.current || busy) return;
    confirmed.current = true;
    setOffset(maxX);
    onConfirm();
    setTimeout(() => {
      confirmed.current = false;
      setOffset(0);
      offsetRef.current = 0;
    }, 600);
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !busy,
      onMoveShouldSetPanResponder: () => !busy,
      onPanResponderGrant: () => {
        startX.current = offsetRef.current;
      },
      onPanResponderMove: (_, g) => {
        const next = Math.min(maxX, Math.max(0, startX.current + g.dx));
        offsetRef.current = next;
        setOffset(next);
      },
      onPanResponderRelease: () => {
        if (offsetRef.current >= maxX * THRESHOLD) finish();
        else {
          offsetRef.current = 0;
          setOffset(0);
        }
      },
    }),
  ).current;

  const onLayout = (e: LayoutChangeEvent) => {
    setTrackW(e.nativeEvent.layout.width);
  };

  const webHandlers =
    Platform.OS === 'web'
      ? ({
          onPointerDown: (e: { clientX: number; preventDefault?: () => void }) => {
            if (busy) return;
            e.preventDefault?.();
            dragging.current = true;
            pointerOrigin.current = e.clientX;
            startX.current = offsetRef.current;
          },
          onPointerMove: (e: { clientX: number }) => {
            if (!dragging.current || busy) return;
            const dx = e.clientX - pointerOrigin.current;
            const next = Math.min(maxX, Math.max(0, startX.current + dx));
            offsetRef.current = next;
            setOffset(next);
          },
          onPointerUp: () => {
            if (!dragging.current) return;
            dragging.current = false;
            if (offsetRef.current >= maxX * THRESHOLD) finish();
            else {
              offsetRef.current = 0;
              setOffset(0);
            }
          },
          onPointerLeave: () => {
            if (!dragging.current) return;
            dragging.current = false;
            if (offsetRef.current >= maxX * THRESHOLD) finish();
            else {
              offsetRef.current = 0;
              setOffset(0);
            }
          },
        } as object)
      : {};

  return (
    <View style={styles.wrap} testID="slide-to-complete">
      <View style={styles.track} onLayout={onLayout} {...webHandlers}>
        <Text style={styles.label}>{label}</Text>
        <View
          style={[styles.thumb, { transform: [{ translateX: offset }] }]}
          {...(Platform.OS === 'web' ? {} : pan.panHandlers)}
        >
          {busy ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Ionicons name="arrow-forward" size={22} color="#fff" />
          )}
        </View>
      </View>
      {Platform.OS === 'web' ? (
        <Text style={styles.webHint}>Kéo nút sang phải để kết thúc chuyến</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%' },
  track: {
    height: 56,
    borderRadius: 14,
    backgroundColor: '#E6F6F7',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 4,
    ...Platform.select({
      web: {
        userSelect: 'none',
        touchAction: 'none',
        cursor: 'grab',
      } as object,
      default: {},
    }),
  },
  label: {
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: BRAND.tealDark,
    paddingHorizontal: 56,
  },
  thumb: {
    position: 'absolute',
    left: 4,
    top: 4,
    width: THUMB,
    height: THUMB,
    borderRadius: 12,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  webHint: {
    marginTop: 8,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: BRAND.textMuted,
  },
});
