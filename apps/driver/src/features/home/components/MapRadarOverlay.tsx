import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { RadarPulse } from './RadarPulse';

/** Marker + callout «Đang tìm chuyến gần đây» khi Trực tuyến. */
export function MapRadarOverlay({ online }: { online: boolean }) {
  if (!online) return null;

  return (
    <View style={styles.wrap} pointerEvents="none">
      <RadarPulse active />
      <View style={styles.callout}>
        <Text style={styles.calloutText}>Đang tìm chuyến gần đây</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    // Giữa vùng map nhìn thấy (~top 32%), khớp focusPaddingBottom của Leaflet
    justifyContent: 'flex-start',
    paddingTop: '18%',
    zIndex: 5,
  },
  callout: {
    marginTop: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.12,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
      },
      android: { elevation: 4 },
      web: { boxShadow: '0 4px 14px rgba(15,23,42,0.12)' } as object,
      default: {},
    }),
  },
  calloutText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
});
