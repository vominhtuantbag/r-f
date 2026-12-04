import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { MapViewFallback, type MapViewWrapperProps } from './MapViewFallback';
import { buildOsmMapHtml } from './osm/buildOsmMapHtml';

type OsmMessage = {
  type?: string;
  lat?: number;
  lng?: number;
  id?: string;
  message?: string;
};

/**
 * Native OSM map via WebView + Leaflet CDN (no Google Maps key required).
 * Falls back to MapViewFallback if WebView fails to load.
 */
export function OsmMapView(props: MapViewWrapperProps) {
  const {
    style,
    center,
    zoom = 14,
    markers = [],
    routeCoordinates = [],
    routeColor = '#FF6A00',
    focusPaddingBottom = 0,
    onPress,
    onMarkerPress,
  } = props;

  const [failed, setFailed] = useState(false);

  const markerKey = markers
    .map((m) => `${m.id}:${m.coordinate.lat}:${m.coordinate.lng}:${m.color ?? ''}`)
    .join('|');
  const routeKey = routeCoordinates.map((p) => `${p.lat}:${p.lng}`).join('|');

  const html = useMemo(
    () =>
      buildOsmMapHtml({
        center,
        zoom,
        markers,
        routeCoordinates,
        routeColor,
        focusPaddingBottom,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [center.lat, center.lng, zoom, routeColor, markerKey, routeKey, focusPaddingBottom],
  );

  const onMessage = useCallback(
    (event: { nativeEvent: { data: string } }) => {
      let data: OsmMessage | null = null;
      try {
        data = JSON.parse(event.nativeEvent.data) as OsmMessage;
      } catch {
        return;
      }
      if (!data) return;
      if (data.type === 'error') {
        setFailed(true);
        return;
      }
      if (data.type === 'press' && typeof data.lat === 'number' && typeof data.lng === 'number') {
        onPress?.({ lat: data.lat, lng: data.lng });
      }
      if (data.type === 'marker' && data.id) {
        onMarkerPress?.(data.id);
      }
    },
    [onMarkerPress, onPress],
  );

  if (failed) {
    return <MapViewFallback {...props} />;
  }

  return (
    <View style={[styles.wrap, style]}>
      <WebView
        originWhitelist={['*']}
        source={{ html }}
        style={styles.webview}
        onMessage={onMessage}
        onError={() => setFailed(true)}
        onHttpError={() => setFailed(true)}
        javaScriptEnabled
        domStorageEnabled
        allowFileAccess
        mixedContentMode="always"
        setSupportMultipleWindows={false}
        androidLayerType="hardware"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    minHeight: 220,
    overflow: 'hidden',
    backgroundColor: '#D5E8D8',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});

export { OsmMapView as MapViewWrapper };
