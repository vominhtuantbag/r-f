import { useEffect, useMemo, useState } from 'react';
import {
  loadIntegrationsSettings,
  type MapProvider,
} from '../../data/settingsExtendedApi';
import type { LatLng } from '../../lib/geo';
import { GoogleMapView } from './GoogleMapView';
import { OsmMap, type OsmLayerMode, type OsmMarker } from './OsmMap';
import './BoundaryMapEditor.css';

export type { OsmMarker };

interface Props {
  center: LatLng;
  zoom?: number;
  markers?: OsmMarker[];
  height?: number | string;
  className?: string;
  /** Stretch map to fill parent (e.g. live map panel). */
  fill?: boolean;
  showLegend?: boolean;
  onMarkerClick?: (id: string) => void;
}

/** Renders the real map provider saved in Cài đặt → Tích hợp (OSM or Google). */
export function SystemMap({
  center,
  zoom = 14,
  markers = [],
  height = 360,
  className,
  fill = false,
  showLegend = true,
  onMarkerClick,
}: Props) {
  const [provider, setProvider] = useState<MapProvider>('osm');
  const [googleKey, setGoogleKey] = useState('');
  const [ready, setReady] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [layer, setLayer] = useState<OsmLayerMode>('map');

  useEffect(() => {
    let alive = true;
    void loadIntegrationsSettings()
      .then((s) => {
        if (!alive) return;
        setProvider(s.mapProvider === 'google' ? 'google' : 'osm');
        setGoogleKey(s.googleBrowserKey?.trim() || '');
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const useGoogle = provider === 'google' && Boolean(googleKey) && !googleError;

  const notice = useMemo(() => {
    if (provider === 'google' && !googleKey) {
      return 'Chưa cấu hình khóa trình duyệt Google Maps — đang dùng OpenStreetMap.';
    }
    if (provider === 'google' && googleError) {
      return `${googleError} — đang dùng OpenStreetMap.`;
    }
    return null;
  }, [provider, googleKey, googleError]);

  const mapHeight = fill ? '100%' : height;

  if (!ready) {
    return (
      <div className={`boundary-map${fill ? ' boundary-map--fill' : ''}`}>
        <p className="muted">Đang tải cấu hình bản đồ…</p>
      </div>
    );
  }

  return (
    <div className={`boundary-map${fill ? ' boundary-map--fill' : ''}`}>
      {notice ? (
        <div className="boundary-map-notice" role="status">
          {notice}
        </div>
      ) : null}
      {useGoogle ? (
        <GoogleMapView
          key={`gmaps-${googleKey}`}
          apiKey={googleKey}
          center={center}
          zoom={zoom}
          markers={markers}
          height={mapHeight}
          className={className}
          showLegend={showLegend}
          onMarkerClick={onMarkerClick}
          onLoadError={(msg) => setGoogleError(msg)}
        />
      ) : (
        <OsmMap
          center={center}
          zoom={zoom}
          markers={markers}
          height={mapHeight}
          className={className}
          showLegend={showLegend}
          layerMode={layer}
          onLayerModeChange={setLayer}
          showLayerToggle
          onMarkerClick={onMarkerClick}
        />
      )}
    </div>
  );
}
