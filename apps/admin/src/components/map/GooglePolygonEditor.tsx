import { useEffect, useRef, useState } from 'react';
import type { LatLng } from '../../lib/geo';
import { defaultMapCenter } from '../../lib/geo';
import {
  loadGoogleMaps,
  type GoogleMap,
  type GoogleMarker,
  type GooglePolygon,
  type GooglePolyline,
} from '../../lib/googleMapsLoader';
import {
  resolveGooglePlacePoint,
  searchPlacesGoogle,
  type PlaceSuggestion,
} from '../../data/mapSearch';
import './OsmPolygonEditor.css';

export interface PeerPolygon {
  id: string;
  name: string;
  points: LatLng[];
}

interface Props {
  value: LatLng[];
  onChange: (points: LatLng[]) => void;
  apiKey: string;
  center?: LatLng;
  height?: number | string;
  initiallyClosed?: boolean;
  peerPolygons?: PeerPolygon[];
  onLoadError?: (message: string) => void;
}

export function GooglePolygonEditor({
  value,
  onChange,
  apiKey,
  center = defaultMapCenter(),
  height = 420,
  initiallyClosed = false,
  peerPolygons = [],
  onLoadError,
}: Props) {
  const mapEl = useRef<HTMLDivElement | null>(null);
  const hiddenPlaceEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<GoogleMap | null>(null);
  const markersRef = useRef<GoogleMarker[]>([]);
  const polyRef = useRef<GooglePolygon | null>(null);
  const lineRef = useRef<GooglePolyline | null>(null);
  const peersRef = useRef<GooglePolygon[]>([]);
  const valueRef = useRef(value);
  const closedRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const [closed, setClosed] = useState(Boolean(initiallyClosed && value.length >= 3));
  const [ready, setReady] = useState(false);
  const [placeQ, setPlaceQ] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);

  valueRef.current = value;
  closedRef.current = closed;
  onChangeRef.current = onChange;

  useEffect(() => {
    if (initiallyClosed && value.length >= 3) {
      setClosed(true);
      closedRef.current = true;
    }
  }, [initiallyClosed, value.length]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!mapEl.current) return;
      try {
        const g = await loadGoogleMaps(apiKey);
        if (cancelled || !mapEl.current) return;
        const map = new g.maps.Map(mapEl.current, {
          center: { lat: center.lat, lng: center.lng },
          zoom: 13,
          mapTypeControl: true,
          mapTypeControlOptions: { style: 1 },
          streetViewControl: false,
          fullscreenControl: true,
          zoomControl: true,
          clickableIcons: false,
        });
        mapRef.current = map;
        g.maps.event.addListener(map, 'click', (e: unknown) => {
          if (closedRef.current) return;
          const ev = e as { latLng?: { lat: () => number; lng: () => number } };
          if (!ev.latLng) return;
          const next = [
            ...valueRef.current,
            { lat: ev.latLng.lat(), lng: ev.latLng.lng() },
          ];
          onChangeRef.current(next);
        });
        setReady(true);
      } catch (err) {
        onLoadError?.(
          err instanceof Error
            ? err.message
            : 'Không tải được Google Maps — vui lòng kiểm tra khóa trình duyệt.',
        );
      }
    })();
    return () => {
      cancelled = true;
      markersRef.current.forEach((m) => m.setMap(null));
      markersRef.current = [];
      polyRef.current?.setMap(null);
      lineRef.current?.setMap(null);
      peersRef.current.forEach((p) => p.setMap(null));
      peersRef.current = [];
      mapRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !window.google?.maps) return;
    const g = window.google;

    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];
    polyRef.current?.setMap(null);
    polyRef.current = null;
    lineRef.current?.setMap(null);
    lineRef.current = null;

    if (value.length === 0) return;

    if (closed && value.length >= 3) {
      polyRef.current = new g.maps.Polygon({
        paths: value,
        strokeColor: '#dc2626',
        strokeWeight: 2,
        fillColor: '#ef4444',
        fillOpacity: 0.28,
        map,
        editable: false,
        draggable: false,
      });
    } else if (value.length >= 2) {
      lineRef.current = new g.maps.Polyline({
        path: value,
        strokeColor: '#dc2626',
        strokeWeight: 2,
        strokeOpacity: 0.9,
        map,
      });
    }

    value.forEach((p, i) => {
      const isFirst = i === 0;
      const canClose = isFirst && value.length >= 3 && !closed;
      const marker = new g.maps.Marker({
        position: p,
        map,
        draggable: true,
        title: canClose ? 'Nhấp để khép kín đa giác' : `Điểm ${i + 1}`,
      });
      marker.addListener('click', () => {
        if (canClose) {
          setClosed(true);
          closedRef.current = true;
          onChangeRef.current([...valueRef.current]);
        }
      });
      marker.addListener('dragend', () => {
        const pos = marker.getPosition();
        if (!pos) return;
        const next = valueRef.current.map((pt, idx) =>
          idx === i ? { lat: pos.lat(), lng: pos.lng() } : pt,
        );
        onChangeRef.current(next);
      });
      markersRef.current.push(marker);
    });
  }, [value, closed, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !window.google?.maps) return;
    const g = window.google;
    peersRef.current.forEach((p) => p.setMap(null));
    peersRef.current = peerPolygons
      .filter((peer) => peer.points.length >= 3)
      .map(
        (peer) =>
          new g.maps.Polygon({
            paths: peer.points,
            strokeColor: '#64748b',
            strokeWeight: 1,
            strokeOpacity: 0.7,
            fillColor: '#94a3b8',
            fillOpacity: 0.12,
            map,
            clickable: false,
          }),
      );
  }, [peerPolygons, ready]);

  useEffect(() => {
    if (placeQ.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchPlacesGoogle(placeQ, apiKey).then(setSuggestions);
    }, 280);
    return () => window.clearTimeout(t);
  }, [placeQ, apiKey]);

  function clearSelection() {
    setClosed(false);
    closedRef.current = false;
    onChange([]);
  }

  function closePolygon() {
    if (value.length < 3) return;
    setClosed(true);
    closedRef.current = true;
    onChange([...value]);
  }

  async function pickSuggestion(s: PlaceSuggestion) {
    let point = s.point;
    if (s.placeId && (!point.lat || !point.lng) && hiddenPlaceEl.current) {
      const resolved = await resolveGooglePlacePoint(s.placeId, apiKey, hiddenPlaceEl.current);
      if (resolved) point = resolved;
    }
    if (point.lat || point.lng) {
      mapRef.current?.panTo(point);
      mapRef.current?.setZoom(15);
    }
    setPlaceQ(s.title);
    setSuggestions([]);
  }

  return (
    <div className="poly-editor">
      <div className="poly-help">
        <p>
          <strong>Google Maps</strong> — kéo bản đồ để tìm khu vực, nhấp để đặt điểm ranh giới.
        </p>
        <p>
          Cần tối thiểu 3 điểm. Nhấp điểm đầu hoặc nút «Khép kín đa giác» để hoàn tất. Kéo đỉnh để
          chỉnh hình khi đã khép kín.
        </p>
        <p className="muted" style={{ fontSize: '0.8rem' }}>
          Số điểm ranh giới: <strong>{value.length}</strong>
          {closed ? (
            <>
              {' '}
              · <span style={{ color: '#16a34a', fontWeight: 800 }}>Đã khép kín</span>
            </>
          ) : null}
        </p>
        <button type="button" className="btn btn-ghost" onClick={clearSelection}>
          Xóa ranh giới
        </button>
        {!closed && value.length >= 3 ? (
          <button type="button" className="btn" onClick={closePolygon}>
            Khép kín đa giác
          </button>
        ) : null}
      </div>

      <div className="poly-map-wrap" style={{ height }}>
        {!ready ? (
          <div className="poly-loading">Đang tải bản đồ Google…</div>
        ) : null}
        <div className="poly-search">
          <input
            value={placeQ}
            onChange={(e) => setPlaceQ(e.target.value)}
            placeholder="Tìm thành phố, quận/huyện hoặc địa chỉ…"
            aria-label="Tìm địa điểm trên Google Maps"
          />
          {suggestions.length > 0 ? (
            <div className="poly-suggest">
              {suggestions.map((s) => (
                <button key={s.id} type="button" onClick={() => void pickSuggestion(s)}>
                  <strong>{s.title}</strong>
                  <span>{s.address}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div ref={mapEl} className="poly-canvas" />
        <div ref={hiddenPlaceEl} style={{ display: 'none' }} />
      </div>
    </div>
  );
}
