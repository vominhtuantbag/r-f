import React from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';
import { formatHomeEarnings, formatHomeRating } from '../formatHome';
import type { IncomingRideRequest } from '../incomingTypes';

interface RideRequestCardProps {
  item: IncomingRideRequest;
  busy?: boolean;
  onDecline: () => void;
  onAccept: () => void;
}

function formatKm(km: number): string {
  return `${km.toFixed(1).replace('.', ',')} km`;
}

export function RideRequestCard({ item, busy, onDecline, onAccept }: RideRequestCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={20} color={BRAND.tealDark} />
        </View>
        <View style={styles.topMid}>
          <Text style={styles.name} numberOfLines={1}>
            {item.customerName}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            ★ {formatHomeRating(item.rating)} · {formatKm(item.distanceKm)} · {item.etaMinutes} phút
          </Text>
        </View>
        <Text style={styles.fare}>{formatHomeEarnings(item.fareMinor)}</Text>
      </View>

      <View style={styles.route}>
        <View style={styles.timeline}>
          <View style={[styles.dot, styles.dotPickup]} />
          <View style={styles.line} />
          <View style={[styles.dot, styles.dotDrop]} />
        </View>
        <View style={styles.addresses}>
          <Text style={styles.addr} numberOfLines={2}>
            {item.pickupAddress}
          </Text>
          <Text style={[styles.addr, styles.addrDrop]} numberOfLines={2}>
            {item.dropoffAddress}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.declineBtn}
          onPress={onDecline}
          disabled={busy}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Từ chối"
        >
          <Text style={styles.declineLabel}>Từ chối</Text>
        </TouchableOpacity>
        {Platform.OS === 'web' ? (
          // Nút DOM thuần — tránh RN-web Pressable/Touchable bị iframe/map nuốt sự kiện
          <button
            type="button"
            aria-label="Nhận chuyến"
            data-testid="btn-nhan-chuyen"
            disabled={Boolean(busy)}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!busy) onAccept();
            }}
            style={{
              flexGrow: 1,
              flexShrink: 1,
              flexBasis: '0%',
              backgroundColor: BRAND.tealDark,
              borderRadius: 12,
              paddingTop: 12,
              paddingBottom: 12,
              minHeight: 48,
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: busy ? 'wait' : 'pointer',
              opacity: busy ? 0.7 : 1,
              userSelect: 'none',
              zIndex: 50,
              position: 'relative',
              WebkitTapHighlightColor: 'transparent',
            }}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <span
                style={{
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: 14,
                  fontFamily: 'system-ui, sans-serif',
                  pointerEvents: 'none',
                }}
              >
                Nhận chuyến
              </span>
            )}
          </button>
        ) : (
          <TouchableOpacity
            style={styles.acceptBtn}
            onPress={() => {
              if (!busy) onAccept();
            }}
            disabled={busy}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Nhận chuyến"
            testID="btn-nhan-chuyen"
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.acceptLabel}>Nhận chuyến</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.06,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 2 },
      web: { boxShadow: '0 4px 12px rgba(15,23,42,0.06)' } as object,
      default: {},
    }),
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topMid: { flex: 1, minWidth: 0 },
  name: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  meta: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  fare: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  route: {
    flexDirection: 'row',
    marginTop: 14,
    gap: 10,
  },
  timeline: {
    width: 14,
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 4,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dotPickup: { backgroundColor: BRAND.tealDark },
  dotDrop: { backgroundColor: '#EF4444' },
  line: {
    flex: 1,
    width: 2,
    backgroundColor: '#E2E8F0',
    marginVertical: 3,
  },
  addresses: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 12,
  },
  addr: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 19,
  },
  addrDrop: { marginTop: 2 },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  declineBtn: {
    flex: 0.35,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  acceptBtn: {
    flex: 0.65,
    backgroundColor: BRAND.tealDark,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    zIndex: 2,
    ...Platform.select({
      web: { cursor: 'pointer' } as object,
      default: {},
    }),
  },
  acceptLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
