import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { LatLng } from '../../lib/geo';
import { defaultMapCenter } from '../../lib/geo';
import { searchPlaces } from '../../data/opsApi';
import type { OsmLayerMode } from './OsmMap';
import './OsmMap.css';
import './OsmPolygonEditor.css';

export interface PeerPolygon {
  id: string;
  name: string;
  points: LatLng[];
}

interface Props {
  value: LatLng[];
  onChange: (points: LatLng[]) => void;
  center?: LatLng;
  height?: number | string;
  /** When editing an existing region, start in closed state. */
  initiallyClosed?: boolean;
  /** Other zones in the same market (dimmed outlines). */
  peerPolygons?: PeerPolygon[];
}

const TILES: Record<OsmLayerMode, { url: string; attr: string; maxZoom: number }> = {
  map: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attr: '&copy; OpenStreetMap',
    maxZoom: 19,
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attr: 'Tiles &copy; Esri',
    maxZoom: 18,
  },
};

/** Pixel hit-radius to treat a click as “on the first vertex”. */
const CLOSE_HIT_PX = 18;

export function OsmPolygonEditor({
  value,
  onChange,
  center = defaultMapCenter(),
  height = 420,
  initiallyClosed = false,
  peerPolygons = [],
}: Props) {
  const mapEl = useRef<HTMLDivElement | null>(null);
  const miniEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const miniRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.TileLayer | null>(null);
  const polyRef = useRef<L.Polygon | null>(null);
  const lineRef = useRef<L.Polyline | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const peersRef = useRef<L.LayerGroup | null>(null);
  const valueRef = useRef(value);
  const closedRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const [layer, setLayer] = useState<OsmLayerMode>('map');
  const [closed, setClosed] = useState(Boolean(initiallyClosed && value.length >= 3));
  const [placeQ, setPlaceQ] = useState('');
  const [suggestions, setSuggestions] = useState<
    Array<{ id: string; title: string; address: string; point: LatLng }>
  >([]);

  valueRef.current = value;
  closedRef.current = closed;
  onChangeRef.current = onChange;

  // Hydrate closed state when parent loads an existing polygon (edit mode).
  useEffect(() => {
    if (initiallyClosed && value.length >= 3) {
      setClosed(true);
      closedRef.current = true;
    }
  }, [initiallyClosed, value.length]);

  function closePolygon() {
    const pts = valueRef.current;
    if (pts.length < 3) return;
    setClosed(true);
    closedRef.current = true;
    // Keep points as-is; polygon layer renders closed.
    onChangeRef.current([...pts]);
  }

  function tryCloseNearFirst(map: L.Map, latlng: L.LatLng): boolean {
    const pts = valueRef.current;
    if (pts.length < 3) return false;
    const first = pts[0]!;
    const a = map.latLngToContainerPoint([first.lat, first.lng]);
    const b = map.latLngToContainerPoint(latlng);
    return a.distanceTo(b) <= CLOSE_HIT_PX;
  }

  useEffect(() => {
    if (!mapEl.current || mapRef.current) return;
    const map = L.map(mapEl.current, {
      center: [center.lat, center.lng],
      zoom: 13,
      zoomControl: false,
      doubleClickZoom: false, // reserved for “khép kín”
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const tile = TILES.map;
    layerRef.current = L.tileLayer(tile.url, {
      attribution: tile.attr,
      maxZoom: tile.maxZoom,
    }).addTo(map);
    markersRef.current = L.layerGroup().addTo(map);
    peersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (closedRef.current) return;

      // Khép kín: nhấp gần / trùng điểm đầu (đã có ≥ 3 điểm)
      if (tryCloseNearFirst(map, e.latlng)) {
        closePolygon();
        return;
      }

      const next = [...valueRef.current, { lat: e.latlng.lat, lng: e.latlng.lng }];
      onChangeRef.current(next);
    });

    map.on('dblclick', (e: L.LeafletMouseEvent) => {
      L.DomEvent.stopPropagation(e.originalEvent);
      L.DomEvent.preventDefault(e.originalEvent);
      if (closedRef.current) return;
      if (valueRef.current.length >= 3) {
        closePolygon();
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      markersRef.current = null;
      peersRef.current = null;
      polyRef.current = null;
      lineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!miniEl.current || miniRef.current) return;
    const mini = L.map(miniEl.current, {
      center: [center.lat, center.lng],
      zoom: 2,
      zoomControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      attributionControl: false,
    });
    L.tileLayer(TILES.map.url, { maxZoom: 5 }).addTo(mini);
    miniRef.current = mini;
    return () => {
      mini.remove();
      miniRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layerRef.current) return;
    map.removeLayer(layerRef.current);
    const tile = TILES[layer];
    layerRef.current = L.tileLayer(tile.url, {
      attribution: tile.attr,
      maxZoom: tile.maxZoom,
    }).addTo(map);
  }, [layer]);

  useEffect(() => {
    const map = mapRef.current;
    const group = markersRef.current;
    if (!map || !group) return;

    group.clearLayers();
    if (polyRef.current) {
      map.removeLayer(polyRef.current);
      polyRef.current = null;
    }
    if (lineRef.current) {
      map.removeLayer(lineRef.current);
      lineRef.current = null;
    }
    if (value.length === 0) return;

    // Open path while drawing; filled polygon when closed
    if (closed && value.length >= 3) {
      polyRef.current = L.polygon(
        value.map((p) => [p.lat, p.lng] as [number, number]),
        {
          color: '#dc2626',
          weight: 2,
          fillColor: '#ef4444',
          fillOpacity: 0.28,
        },
      ).addTo(map);
    } else if (value.length >= 2) {
      lineRef.current = L.polyline(
        value.map((p) => [p.lat, p.lng] as [number, number]),
        { color: '#dc2626', weight: 2, dashArray: '6 4' },
      ).addTo(map);
    }

    value.forEach((p, i) => {
      const isFirst = i === 0;
      const canClose = isFirst && value.length >= 3 && !closed;
      const m = L.circleMarker([p.lat, p.lng], {
        radius: isFirst ? 9 : 5,
        color: '#fff',
        weight: 2,
        fillColor: isFirst ? (canClose ? '#16a34a' : '#0f766e') : '#2563eb',
        fillOpacity: 1,
        className: canClose ? 'poly-first-vertex' : undefined,
      });
      if (canClose) {
        m.bindTooltip('Nhấp để khép kín đa giác', {
          direction: 'top',
          offset: [0, -10],
          permanent: false,
        });
        m.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          closePolygon();
        });
      } else {
        // Prevent map from adding another point when clicking a vertex
        m.on('click', (ev) => L.DomEvent.stopPropagation(ev));
      }
      m.addTo(group);
    });

    // Only nudge overview mini-map — do NOT fitBounds on every vertex (breaks closing UX)
    miniRef.current?.setView([value[0]!.lat, value[0]!.lng], 4);
  }, [value, closed]);

  useEffect(() => {
    const group = peersRef.current;
    if (!group) return;
    group.clearLayers();
    for (const peer of peerPolygons) {
      if (peer.points.length < 3) continue;
      L.polygon(
        peer.points.map((p) => [p.lat, p.lng] as [number, number]),
        {
          color: '#64748b',
          weight: 1,
          fillColor: '#94a3b8',
          fillOpacity: 0.12,
          interactive: false,
        },
      )
        .bindTooltip(peer.name, { sticky: true })
        .addTo(group);
    }
  }, [peerPolygons]);

  useEffect(() => {
    if (placeQ.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchPlaces(placeQ).then(setSuggestions);
    }, 280);
    return () => window.clearTimeout(t);
  }, [placeQ]);

  function clearSelection() {
    setClosed(false);
    closedRef.current = false;
    onChange([]);
  }

  function recenter() {
    const map = mapRef.current;
    if (!map) return;
    if (value.length > 0) {
      const bounds = L.latLngBounds(value.map((p) => [p.lat, p.lng] as [number, number]));
      map.fitBounds(bounds.pad(0.3), { maxZoom: 16 });
    } else {
      map.setView([center.lat, center.lng], 13);
    }
  }

  function toggleFullscreen() {
    const shell = mapEl.current?.closest('.poly-editor');
    if (!shell) return;
    if (!document.fullscreenElement) void shell.requestFullscreen?.();
    else void document.exitFullscreen?.();
  }

  return (
    <div className="poly-editor">
      <div className="poly-help">
        <div ref={miniEl} className="poly-mini" />
        <p>
          <strong>OpenStreetMap</strong> — kéo bản đồ để tìm đúng khu vực.
        </p>
        <p>
          Nhấp lên bản đồ để vẽ ranh giới, sau đó nhấp lại điểm đầu tiên (hoặc nhấp đúp) để khép kín
          đa giác. Cần tối thiểu 3 điểm. Vùng xám mờ là khu vực khác cùng thị trường.
        </p>
        <p className="muted" style={{ fontSize: '0.8rem' }}>
          Số điểm ranh giới: <strong>{value.length}</strong>
          {closed ? (
            <>
              {' '}
              · <span style={{ color: '#16a34a', fontWeight: 800 }}>Đã khép kín</span>
            </>
          ) : value.length >= 3 ? (
            <>
              {' '}
              · Nhấp điểm xanh / nhấp đúp để khép kín
            </>
          ) : null}
        </p>
        <button type="button" className="btn btn-ghost" onClick={clearSelection}>
          Xóa ranh giới
        </button>
        {!closed && value.length >= 3 ? (
          <button type="button" className="btn" onClick={() => closePolygon()}>
            Khép kín đa giác
          </button>
        ) : null}
      </div>

      <div className="poly-map-wrap" style={{ height }}>
        <div className="poly-search">
          <input
            value={placeQ}
            onChange={(e) => setPlaceQ(e.target.value)}
            placeholder="Tìm thành phố, quận/huyện hoặc địa chỉ…"
            aria-label="Tìm địa điểm trên OpenStreetMap"
          />
          {suggestions.length > 0 ? (
            <div className="poly-suggest">
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    mapRef.current?.setView([s.point.lat, s.point.lng], 15);
                    setPlaceQ(s.title);
                    setSuggestions([]);
                  }}
                >
                  <strong>{s.title}</strong>
                  <span>{s.address}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="osm-layer-toggle">
          <button
            type="button"
            className={layer === 'map' ? 'active' : ''}
            onClick={() => setLayer('map')}
          >
            Bản đồ
          </button>
          <button
            type="button"
            className={layer === 'satellite' ? 'active' : ''}
            onClick={() => setLayer('satellite')}
          >
            Vệ tinh
          </button>
        </div>
        <button type="button" className="osm-btn osm-fullscreen" onClick={toggleFullscreen}>
          ⛶
        </button>
        <button type="button" className="osm-btn osm-recenter" onClick={recenter}>
          ◎
        </button>
        <div ref={mapEl} className="poly-canvas" />
      </div>
    </div>
  );
}
