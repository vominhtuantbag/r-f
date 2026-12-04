import { useEffect, useMemo, useState } from 'react';
import type { LatLng } from '../../lib/geo';
import {
  loadIntegrationsSettings,
  type MapProvider,
} from '../../data/settingsExtendedApi';
import { GooglePolygonEditor, type PeerPolygon } from './GooglePolygonEditor';
import { OsmPolygonEditor } from './OsmPolygonEditor';
import './BoundaryMapEditor.css';

export type { PeerPolygon };

export type UiMapProvider = 'osm' | 'google';

interface Props {
  value: LatLng[];
  onChange: (points: LatLng[]) => void;
  center?: LatLng;
  height?: number | string;
  initiallyClosed?: boolean;
  peerPolygons?: PeerPolygon[];
  title?: string;
}

export function BoundaryMapEditor({
  value,
  onChange,
  center,
  height = 420,
  initiallyClosed = false,
  peerPolygons = [],
  title = 'Bản đồ ranh giới',
}: Props) {
  const [settingsProvider, setSettingsProvider] = useState<MapProvider>('osm');
  const [googleKey, setGoogleKey] = useState('');
  const [override, setOverride] = useState<UiMapProvider | null>(null);
  const [settingsReady, setSettingsReady] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadIntegrationsSettings()
      .then((s) => {
        if (!alive) return;
        setSettingsProvider(s.mapProvider === 'google' ? 'google' : 'osm');
        setGoogleKey(s.googleBrowserKey?.trim() || '');
      })
      .finally(() => {
        if (alive) setSettingsReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const requested: UiMapProvider = override ?? (settingsProvider === 'google' ? 'google' : 'osm');
  const googleOk = Boolean(googleKey);
  const effective: UiMapProvider =
    requested === 'google' && !googleOk ? 'osm' : requested === 'google' && googleError ? 'osm' : requested;

  const fallbackNotice = useMemo(() => {
    if (requested === 'google' && !googleOk) {
      return 'Chưa cấu hình khóa trình duyệt Google Maps trong Cài đặt → Tích hợp — đang tạm dùng OpenStreetMap';
    }
    if (requested === 'google' && googleError) {
      return `${googleError} — đang tạm dùng OpenStreetMap`;
    }
    return null;
  }, [requested, googleOk, googleError]);

  function selectProvider(next: UiMapProvider) {
    setGoogleError(null);
    setOverride(next);
  }

  if (!settingsReady) {
    return (
      <div className="boundary-map">
        <p className="muted">Đang tải cấu hình bản đồ…</p>
      </div>
    );
  }

  return (
    <div className="boundary-map">
      <div className="boundary-map-header">
        <h3>{title}</h3>
        <div className="boundary-provider-toggle" role="group" aria-label="Nhà cung cấp bản đồ">
          <span className="boundary-provider-label">Bản đồ:</span>
          <button
            type="button"
            className={requested === 'osm' ? 'is-on' : undefined}
            onClick={() => selectProvider('osm')}
          >
            OpenStreetMap
          </button>
          <button
            type="button"
            className={requested === 'google' ? 'is-on' : undefined}
            onClick={() => selectProvider('google')}
          >
            Google Maps
          </button>
        </div>
      </div>

      {fallbackNotice ? (
        <div className="boundary-map-notice" role="status">
          {fallbackNotice}
        </div>
      ) : null}

      {effective === 'google' && googleOk ? (
        <GooglePolygonEditor
          key={`gmaps-${googleKey}`}
          value={value}
          onChange={onChange}
          apiKey={googleKey}
          center={center}
          height={height}
          initiallyClosed={initiallyClosed}
          peerPolygons={peerPolygons}
          onLoadError={(msg) => setGoogleError(msg)}
        />
      ) : (
        <OsmPolygonEditor
          key="osm"
          value={value}
          onChange={onChange}
          center={center}
          height={height}
          initiallyClosed={initiallyClosed}
          peerPolygons={peerPolygons}
        />
      )}
    </div>
  );
}
