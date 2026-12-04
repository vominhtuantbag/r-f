import React, { useMemo } from 'react';
import { Dimensions, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapViewWrapper } from '@ridefood/ui';
import { BRAND } from '../../theme/brand';
import { HomeBottomSheet } from './components/HomeBottomSheet';
import { HomeTopBar } from './components/HomeTopBar';
import { MapRadarOverlay } from './components/MapRadarOverlay';
import type { DriverHomeViewProps } from './types';

export function DriverHomeView({
  online,
  canGoOnline,
  locked,
  lockTitle,
  lockBody,
  mapCenter,
  stats,
  activeService,
  incomingItems,
  busyId,
  feedLoading,
  onlineBusy,
  onToggleOnline,
  onSelectService,
  onOpenMenu,
  onDeclineItem,
  onAcceptItem,
  onUpdateDocs,
  onUpdateVehicle,
  sheetHeaderSlot,
}: DriverHomeViewProps) {
  const insets = useSafeAreaInsets();
  const isLive = online && canGoOnline;
  const focusPaddingBottom = useMemo(() => {
    const h = Dimensions.get('window').height;
    // Sheet ~68% khi trực tuyến, ~42% khi ngoại tuyến — căn marker vào giữa vùng map còn lại
    return Math.round(h * (isLive ? 0.62 : 0.38));
  }, [isLive]);

  return (
    <View style={styles.root}>
      {/* Map nằm dưới — pointerEvents none để iframe web không nuốt click sheet */}
      <View style={styles.mapLayer} pointerEvents="none">
        <MapViewWrapper
          style={styles.map}
          center={mapCenter}
          zoom={16}
          showsUserLocation
          focusPaddingBottom={focusPaddingBottom}
          markers={[
            {
              id: 'driver',
              coordinate: mapCenter,
              title: 'Vị trí của bạn',
              color: isLive ? BRAND.tealDark : '#94A3B8',
            },
          ]}
        />
        <MapRadarOverlay online={isLive} />
      </View>

      <HomeTopBar
        online={online}
        canGoOnline={canGoOnline}
        onlineBusy={onlineBusy}
        onToggleOnline={onToggleOnline}
        onOpenMenu={onOpenMenu}
        topInset={insets.top}
      />

      {locked && lockTitle ? (
        <View style={[styles.lockBanner, { top: insets.top + 64 }]}>
          <Text style={styles.lockTitle}>{lockTitle}</Text>
          {lockBody ? <Text style={styles.lockBody}>{lockBody}</Text> : null}
          {onUpdateDocs || onUpdateVehicle ? (
            <View style={styles.lockLinks}>
              {onUpdateDocs ? (
                <Pressable onPress={onUpdateDocs}>
                  <Text style={styles.lockLink}>Giấy tờ</Text>
                </Pressable>
              ) : null}
              {onUpdateDocs && onUpdateVehicle ? (
                <Text style={styles.lockSep}>·</Text>
              ) : null}
              {onUpdateVehicle ? (
                <Pressable onPress={onUpdateVehicle}>
                  <Text style={styles.lockLink}>Phương tiện</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.bottomStack} pointerEvents="box-none">
        <HomeBottomSheet
          online={isLive}
          stats={stats}
          activeService={activeService}
          items={incomingItems}
          busyId={busyId}
          feedLoading={feedLoading}
          onSelectService={onSelectService}
          onDecline={onDeclineItem}
          onAccept={onAcceptItem}
          bottomInset={insets.bottom}
          headerSlot={sheetHeaderSlot}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  mapLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
  },
  map: {
    flex: 1,
  },
  bottomStack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
    elevation: 40,
  },
  lockBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 18,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#B7E4E9',
    padding: 14,
  },
  lockTitle: {
    fontWeight: '800',
    color: BRAND.tealDark,
    fontSize: 14,
  },
  lockBody: {
    marginTop: 6,
    color: '#64748B',
    fontSize: 13,
    lineHeight: 19,
  },
  lockLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  lockLink: {
    color: BRAND.tealDark,
    fontWeight: '700',
    fontSize: 13,
  },
  lockSep: { color: '#94A3B8' },
});
