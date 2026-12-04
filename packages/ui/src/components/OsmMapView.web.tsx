import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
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
 * Web OSM map via sandboxed iframe + Leaflet CDN.
 * Falls back to MapViewFallback if iframe messaging / CDN fails.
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
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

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
    // Keys above capture geometry; include center/zoom/color explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [center.lat, center.lng, zoom, routeColor, markerKey, routeKey, focusPaddingBottom],
  );

  const onMessage = useCallback(
    (event: MessageEvent) => {
      const iframe = iframeRef.current;
      if (iframe && event.source && event.source !== iframe.contentWindow) return;
      let data: OsmMessage | null = null;
      try {
        data = typeof event.data === 'string' ? (JSON.parse(event.data) as OsmMessage) : event.data;
      } catch {
        return;
      }
      if (!data || typeof data !== 'object') return;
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

  useEffect(() => {
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onMessage]);

  if (failed) {
    return <MapViewFallback {...props} />;
  }

  // Home/driver sheets sit above the map — iframe vẫn bắt click nếu không tắt pointer-events
  // (RN pointerEvents="none" trên View cha không luôn lan xuống raw <iframe>).
  const mapInteractive = Boolean(onPress || onMarkerPress);

  return (
    <View style={[styles.wrap, style]} pointerEvents={mapInteractive ? 'box-none' : 'none'}>
      <div
        style={{
          width: '100%',
          height: '100%',
          minHeight: 220,
          border: 0,
          position: 'relative',
          zIndex: 0,
          pointerEvents: mapInteractive ? 'auto' : 'none',
        }}
      >
        <iframe
          ref={iframeRef}
          title="OpenStreetMap"
          srcDoc={html}
          style={{
            width: '100%',
            height: '100%',
            minHeight: 220,
            border: 0,
            display: 'block',
            position: 'relative',
            zIndex: 0,
            pointerEvents: mapInteractive ? 'auto' : 'none',
          }}
          sandbox="allow-scripts allow-same-origin"
          onError={() => setFailed(true)}
        />
      </div>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    minHeight: 220,
    overflow: 'hidden',
    backgroundColor: '#D5E8D8',
    zIndex: 0,
  },
});

export { OsmMapView as MapViewWrapper };
