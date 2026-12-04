import { useEffect, useRef, useState } from 'react';
import type { LatLng } from '../../lib/geo';
import { loadGoogleMaps, type GoogleMap, type GoogleMarker } from '../../lib/googleMapsLoader';
import type { OsmMarker } from './OsmMap';
import './OsmMap.css';

interface Props {
  apiKey: string;
  center: LatLng;
  zoom?: number;
  markers?: OsmMarker[];
  height?: number | string;
  className?: string;
  showLegend?: boolean;
  onMarkerClick?: (id: string) => void;
  onLoadError?: (message: string) => void;
}

function toneColor(tone: OsmMarker['tone']): string {
  switch (tone) {
    case 'free':
      return '#16a34a';
    case 'busy':
      return '#ea580c';
    case 'offline':
      return '#94a3b8';
    case 'pickup':
      return '#0f766e';
    case 'dropoff':
      return '#dc2626';
    default:
      return '#0f766e';
  }
}

function pinSvg(color: string, selected?: boolean): string {
  const r = selected ? 10 : 8;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="${r}" fill="${color}" stroke="#fff" stroke-width="2"/></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function GoogleMapView({
  apiKey,
  center,
  zoom = 14,
  markers = [],
  height = 320,
  className,
  showLegend = false,
  onMarkerClick,
  onLoadError,
}: Props) {
  const mapEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<GoogleMap | null>(null);
  const markersRef = useRef<GoogleMarker[]>([]);
  const onClickRef = useRef(onMarkerClick);
  const [ready, setReady] = useState(false);

  onClickRef.current = onMarkerClick;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!mapEl.current) return;
      try {
        const g = await loadGoogleMaps(apiKey);
        if (cancelled || !mapEl.current) return;
        const map = new g.maps.Map(mapEl.current, {
          center: { lat: center.lat, lng: center.lng },
          zoom,
          mapTypeControl: true,
          streetViewControl: false,
          fullscreenControl: true,
        });
        mapRef.current = map;
        setReady(true);
      } catch (e) {
        onLoadError?.(e instanceof Error ? e.message : 'Không tải được Google Maps');
      }
    })();
    return () => {
      cancelled = true;
      for (const m of markersRef.current) m.setMap(null);
      markersRef.current = [];
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once per apiKey
  }, [apiKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.panTo({ lat: center.lat, lng: center.lng });
  }, [center.lat, center.lng, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    for (const m of markersRef.current) m.setMap(null);
    markersRef.current = [];

    void loadGoogleMaps(apiKey).then((g) => {
      if (!mapRef.current) return;
      const bounds = new g.maps.LatLngBounds();
      let hasPoint = false;

      for (const item of markers) {
        const marker = new g.maps.Marker({
          map: mapRef.current,
          position: { lat: item.point.lat, lng: item.point.lng },
          title: item.label,
          icon: {
            url: pinSvg(toneColor(item.tone), item.selected),
            scaledSize: { width: 24, height: 24 },
            anchor: { x: 12, y: 12 },
          },
        });
        marker.addListener('click', () => onClickRef.current?.(item.id));
        markersRef.current.push(marker);
        bounds.extend({ lat: item.point.lat, lng: item.point.lng });
        hasPoint = true;
      }

      if (hasPoint && markers.length > 1) {
        mapRef.current.fitBounds(bounds, 48);
      } else if (markers.length === 1) {
        const first = markers[0]!;
        mapRef.current.setCenter({ lat: first.point.lat, lng: first.point.lng });
        mapRef.current.setZoom(Math.max(zoom, 14));
      }
    });
  }, [markers, ready, apiKey, zoom]);

  function recenter() {
    mapRef.current?.panTo({ lat: center.lat, lng: center.lng });
    mapRef.current?.setZoom(Math.max(zoom, 14));
  }

  return (
    <div className={`osm-shell ${className ?? ''}`} style={{ height }}>
      <button type="button" className="osm-btn osm-recenter" onClick={recenter} title="Căn giữa">
        ◎
      </button>
      {showLegend ? (
        <div className="osm-legend">
          <span>
            <i style={{ background: '#16a34a' }} /> Rảnh
          </span>
          <span>
            <i style={{ background: '#ea580c' }} /> Đang có chuyến
          </span>
          <span>
            <i style={{ background: '#0f766e' }} /> Điểm đón
          </span>
          <span>
            <i style={{ background: '#dc2626' }} /> Điểm đến
          </span>
        </div>
      ) : null}
      <div ref={mapEl} className="osm-canvas" />
    </div>
  );
}
