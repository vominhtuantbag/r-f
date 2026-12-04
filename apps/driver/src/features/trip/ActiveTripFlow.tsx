import React, { useMemo } from 'react';
import {
  Dimensions,
  Linking,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapViewWrapper } from '@ridefood/ui';
import { BRAND } from '../../theme/brand';
import { CompleteSheet } from './components/CompleteSheet';
import { OnTripSheet } from './components/OnTripSheet';
import { PaymentSheet } from './components/PaymentSheet';
import { PickupSheet } from './components/PickupSheet';
import { TripMapChrome } from './components/TripMapChrome';
import { statusPillLabel } from './stateMachine';
import type { ActiveTripCallbacks, ActiveTripData, ActiveTripPhase } from './types';

interface ActiveTripFlowProps {
  trip: ActiveTripData;
  phase: ActiveTripPhase;
  /** Ép hiện sheet PIN dù phase bị reset về ARRIVING. */
  forcePinSheet?: boolean;
  busy?: boolean;
  callbacks: ActiveTripCallbacks;
}

function openMaps(point: { lat: number; lng: number }, label: string) {
  const q = encodeURIComponent(label);
  const url =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${point.lat},${point.lng}&q=${q}`
      : `https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lng}`;
  void Linking.openURL(url);
}

export function ActiveTripFlow({
  trip,
  phase,
  forcePinSheet,
  busy,
  callbacks,
}: ActiveTripFlowProps) {
  const insets = useSafeAreaInsets();
  const focusPad = useMemo(
    () => Math.round(Dimensions.get('window').height * 0.48),
    [],
  );

  const sheetPhase: ActiveTripPhase =
    forcePinSheet && (phase === 'ARRIVING_PICKUP' || phase === 'AT_PICKUP')
      ? 'AT_PICKUP'
      : phase;

  const mapCenter =
    sheetPhase === 'ARRIVING_PICKUP' || sheetPhase === 'AT_PICKUP'
      ? trip.pickupPoint
      : trip.dropoffPoint;

  const markers = [
    {
      id: 'pickup',
      coordinate: trip.pickupPoint,
      title: 'Đón khách',
      color: BRAND.tealDark,
    },
    {
      id: 'dropoff',
      coordinate: trip.dropoffPoint,
      title: 'Trả khách',
      color: '#EF4444',
    },
  ];

  const route =
    sheetPhase === 'ON_TRIP' ||
    sheetPhase === 'COLLECT_PAYMENT' ||
    sheetPhase === 'TRIP_COMPLETE'
      ? [trip.pickupPoint, trip.dropoffPoint]
      : [];

  return (
    <View style={styles.root}>
      <View style={styles.mapLayer} pointerEvents="none">
        <MapViewWrapper
          style={styles.map}
          center={mapCenter}
          zoom={15}
          focusPaddingBottom={focusPad}
          markers={markers}
          routeCoordinates={route}
          routeColor={BRAND.tealDark}
        />
      </View>

      <TripMapChrome
        statusLabel={statusPillLabel(sheetPhase)}
        topInset={insets.top}
        onOpenMenu={callbacks.onOpenMenu}
        onOpenSafety={callbacks.onOpenSafety}
      />

      {/* Sheet neo đáy — pointerEvents auto để nút DOM/web nhận click trên iframe map */}
      <View style={styles.bottom} pointerEvents="auto">
        <View style={styles.sheetScroll} pointerEvents="auto">
          {sheetPhase === 'ARRIVING_PICKUP' || sheetPhase === 'AT_PICKUP' ? (
            <PickupSheet
              trip={trip}
              busy={busy}
              bottomInset={insets.bottom}
              initialShowPin={sheetPhase === 'AT_PICKUP' || Boolean(forcePinSheet)}
              onNavigate={() => {
                callbacks.onOpenNavigation('pickup');
                openMaps(trip.pickupPoint, trip.pickupAddress);
              }}
              onChat={callbacks.onOpenChat}
              onCallRider={
                trip.riderPhone
                  ? () => void Linking.openURL(`tel:${trip.riderPhone}`)
                  : undefined
              }
              onConfirmArrival={() => void callbacks.onConfirmArrival()}
              onStartTrip={(otp) => void callbacks.onStartTrip(otp)}
              onCancel={() => void callbacks.onCancelTrip()}
            />
          ) : null}

          {sheetPhase === 'ON_TRIP' ? (
            <OnTripSheet
              trip={trip}
              busy={busy}
              bottomInset={insets.bottom}
              onNavigate={() => {
                callbacks.onOpenNavigation('dropoff');
                openMaps(trip.dropoffPoint, trip.dropoffAddress);
              }}
              onChat={callbacks.onOpenChat}
              onEndTrip={() => void callbacks.onSlideEndTrip()}
            />
          ) : null}

          {sheetPhase === 'COLLECT_PAYMENT' ? (
            <PaymentSheet
              trip={trip}
              busy={busy}
              bottomInset={insets.bottom}
              onConfirmCash={() => void callbacks.onConfirmCashReceived()}
              onReportIssue={() => {
                void Linking.openURL(`tel:${BRAND.hotline}`);
              }}
            />
          ) : null}

          {sheetPhase === 'TRIP_COMPLETE' ? (
            <CompleteSheet
              trip={trip}
              busy={busy}
              bottomInset={insets.bottom}
              onSubmitAndNext={(payload) =>
                void callbacks.onSubmitRatingAndNextTrip(payload)
              }
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#F1F5F9',
    position: 'relative',
  },
  mapLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
  },
  map: { flex: 1, width: '100%', height: '100%' },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 80,
    elevation: 80,
    maxHeight: '78%',
    ...Platform.select({
      web: {
        overflow: 'auto',
        // Đảm bảo sheet/nút nằm trên iframe Leaflet
        isolation: 'isolate',
      } as object,
      default: {},
    }),
  },
  sheetScroll: {
    width: '100%',
    zIndex: 81,
  },
});
