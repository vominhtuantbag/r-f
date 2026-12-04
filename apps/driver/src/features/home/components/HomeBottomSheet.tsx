import React, { useMemo, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';
import { formatHomeEarnings, formatHomeRating } from '../formatHome';
import {
  emptyFeedText,
  feedHeading,
  isFoodOrder,
  serviceStatusHint,
  type IncomingHomeItem,
} from '../incomingTypes';
import type { DriverHomeStats, DriverServiceKey } from '../types';
import { FoodOrderCard } from './FoodOrderCard';
import { RideRequestCard } from './RideRequestCard';

const SERVICES: Array<{
  key: DriverServiceKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { key: 'ride', label: 'Đặt xe', icon: 'car-outline' },
  { key: 'food', label: 'Đồ ăn', icon: 'restaurant-outline' },
  { key: 'parcel', label: 'Giao hàng', icon: 'cube-outline' },
  { key: 'intercity', label: 'Liên tỉnh', icon: 'business-outline' },
];

interface HomeBottomSheetProps {
  online: boolean;
  stats: DriverHomeStats;
  activeService: DriverServiceKey;
  items: IncomingHomeItem[];
  busyId?: string | null;
  feedLoading?: boolean;
  onSelectService: (service: DriverServiceKey) => void;
  onDecline: (item: IncomingHomeItem) => void;
  onAccept: (item: IncomingHomeItem) => void;
  bottomInset: number;
  headerSlot?: ReactNode;
}

export function HomeBottomSheet({
  online,
  stats,
  activeService,
  items,
  busyId,
  feedLoading,
  onSelectService,
  onDecline,
  onAccept,
  bottomInset,
  headerSlot,
}: HomeBottomSheetProps) {
  const windowH = Dimensions.get('window').height;
  const expanded = online;
  const sheetMaxH = useMemo(
    () => Math.round(windowH * (expanded ? 0.68 : 0.42)),
    [windowH, expanded],
  );

  const statusTitle = online ? 'Trực tuyến' : 'Ngoại tuyến';
  const statusHint = serviceStatusHint(activeService, online);

  return (
    <View
      style={[
        styles.sheet,
        {
          height: expanded ? sheetMaxH : undefined,
          maxHeight: sheetMaxH,
          paddingBottom: Math.max(bottomInset, 10),
        },
      ]}
      pointerEvents="auto"
      collapsable={false}
    >
      <View style={styles.handleWrap}>
        <View style={styles.handle} />
      </View>

      <View style={styles.statusRow}>
        <View style={[styles.statusDot, online ? styles.statusDotOn : styles.statusDotOff]} />
        <Text style={styles.statusText}>
          <Text style={styles.statusBold}>{statusTitle}</Text>
          <Text style={styles.statusMuted}> · {statusHint}</Text>
        </Text>
      </View>

      <View style={styles.statsCard}>
        <View style={styles.metricCol}>
          <Text style={styles.metricValue} numberOfLines={1}>
            {formatHomeEarnings(stats.todayEarningsMinor)}
          </Text>
          <Text style={styles.metricLabel}>Thu nhập hôm nay</Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metricCol}>
          <Text style={styles.metricValue}>{stats.tripCount}</Text>
          <Text style={styles.metricLabel}>Chuyến đi</Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metricCol}>
          <View style={styles.ratingRow}>
            <Text style={styles.star}>★</Text>
            <Text style={styles.metricValue}>{formatHomeRating(stats.rating)}</Text>
          </View>
          <Text style={styles.metricLabel}>Đánh giá</Text>
        </View>
      </View>

      <View style={styles.servicesWrap}>
        {SERVICES.map((s) => {
          const active = s.key === activeService;
          return (
            <Pressable
              key={s.key}
              style={[styles.serviceItem, active ? styles.serviceItemActive : null]}
              onPress={() => onSelectService(s.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={s.label}
            >
              <Ionicons
                name={s.icon}
                size={20}
                color={active ? BRAND.tealDark : '#94A3B8'}
              />
              <Text style={[styles.serviceLabel, active ? styles.serviceLabelActive : null]}>
                {s.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {headerSlot}

      {online ? (
        <ScrollView
          style={styles.feed}
          contentContainerStyle={styles.feedContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          nestedScrollEnabled
        >
          <Text style={styles.feedHeading}>{feedHeading(activeService, items.length)}</Text>

          {feedLoading ? (
            <ActivityIndicator color={BRAND.tealDark} style={{ marginTop: 16 }} />
          ) : null}

          {!feedLoading && items.length === 0 ? (
            <Text style={styles.empty}>{emptyFeedText(activeService)}</Text>
          ) : null}

          {!feedLoading
            ? items.map((item) =>
                isFoodOrder(item) ? (
                  <FoodOrderCard
                    key={item.id}
                    item={item}
                    busy={busyId === item.id}
                    onDecline={() => onDecline(item)}
                    onAccept={() => onAccept(item)}
                  />
                ) : (
                  <RideRequestCard
                    key={item.id}
                    item={item}
                    busy={busyId === item.id}
                    onDecline={() => onDecline(item)}
                    onAccept={() => onAccept(item)}
                  />
                ),
              )
            : null}
        </ScrollView>
      ) : (
        <View style={styles.offlineFooter}>
          <Ionicons name="radio-button-off-outline" size={18} color="#94A3B8" />
          <Text style={styles.offlineText}>Bật Trực tuyến để bắt đầu nhận chuyến</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    overflow: 'hidden',
    zIndex: 40,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.14,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: -4 },
      },
      android: { elevation: 24 },
      web: {
        boxShadow: '0 -8px 28px rgba(15,23,42,0.12)',
        // Đảm bảo sheet nằm trên iframe map (web)
        position: 'relative' as const,
        zIndex: 40,
      } as object,
      default: {},
    }),
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 8,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusDotOn: { backgroundColor: BRAND.tealDark },
  statusDotOff: { backgroundColor: '#94A3B8' },
  statusText: { flexShrink: 1 },
  statusBold: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  statusMuted: { fontSize: 15, fontWeight: '500', color: '#64748B' },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  metricCol: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: '#E2E8F0',
    marginVertical: 2,
  },
  metricValue: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748B',
    textAlign: 'center',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  star: { fontSize: 15, color: '#F5B400' },
  servicesWrap: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    padding: 4,
    gap: 2,
    marginBottom: 12,
  },
  serviceItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 9,
    borderRadius: 12,
  },
  serviceItemActive: {
    backgroundColor: '#FFFFFF',
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.08,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 2 },
      web: { boxShadow: '0 2px 8px rgba(15,23,42,0.08)' } as object,
      default: {},
    }),
  },
  serviceLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
  },
  serviceLabelActive: {
    color: BRAND.tealDark,
    fontWeight: '800',
  },
  feed: { flexGrow: 1, flexShrink: 1 },
  feedContent: {
    gap: 12,
    paddingBottom: 8,
  },
  feedHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 2,
  },
  empty: {
    textAlign: 'center',
    color: '#64748B',
    fontSize: 13,
    marginTop: 12,
    marginBottom: 8,
  },
  offlineFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  offlineText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
});
