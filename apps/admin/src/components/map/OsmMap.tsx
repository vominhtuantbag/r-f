import { useEffect, useId, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { LatLng } from '../../lib/geo';
import './OsmMap.css';

export type OsmLayerMode = 'map' | 'satellite';

export interface OsmMarker {
  id: string;
  point: LatLng;
  label?: string;
  tone?: 'free' | 'busy' | 'offline' | 'pickup' | 'dropoff' | 'default';
  selected?: boolean;
}

interface Props {
  center: LatLng;
  zoom?: number;
  markers?: OsmMarker[];
  height?: number | string;
  layerMode?: OsmLayerMode;
  onLayerModeChange?: (mode: OsmLayerMode) => void;
  showLayerToggle?: boolean;
  showLegend?: boolean;
  className?: string;
  onMarkerClick?: (id: string) => void;
}

const TILES: Record<OsmLayerMode, { url: string; attr: string; maxZoom: number }> = {
  map: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attr: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  },
  // Esri World Imagery tiles — still OSM-compatible free basemap (not Google)
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attr: 'Tiles &copy; Esri',
    maxZoom: 18,
  },
};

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

function makeIcon(tone: OsmMarker['tone'], selected?: boolean): L.DivIcon {
  const color = toneColor(tone);
  const size = selected ? 18 : 14;
  return L.divIcon({
    className: 'osm-div-icon',
    html: `<span style="display:block;width:${size}px;height:${size}px;border-radius:999px;background:${color};border:2px solid #fff;box-shadow:0 0 0 ${selected ? 3 : 1}px ${color}55"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export function OsmMap({
  center,
  zoom = 13,
  markers = [],
  height = 320,
  layerMode = 'map',
  onLayerModeChange,
  showLayerToggle = true,
  showLegend = false,
  className,
  onMarkerClick,
}: Props) {
  const mapId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;
    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: false,
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const tile = TILES.map;
    layerRef.current = L.tileLayer(tile.url, {
      attribution: tile.attr,
      maxZoom: tile.maxZoom,
    }).addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      markersLayerRef.current = null;
    };
    // Mount once; center/layer/markers sync via dedicated effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- map instance lifecycle
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([center.lat, center.lng], map.getZoom(), { animate: true });
  }, [center.lat, center.lng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (layerRef.current) {
      map.removeLayer(layerRef.current);
    }
    const tile = TILES[layerMode];
    layerRef.current = L.tileLayer(tile.url, {
      attribution: tile.attr,
      maxZoom: tile.maxZoom,
    }).addTo(map);
  }, [layerMode]);

  useEffect(() => {
    const group = markersLayerRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();
    const latLngs: L.LatLngExpression[] = [];
    for (const m of markers) {
      const marker = L.marker([m.point.lat, m.point.lng], {
        icon: makeIcon(m.tone, m.selected),
        title: m.label,
      });
      if (m.label) marker.bindTooltip(m.label, { direction: 'top', offset: [0, -8] });
      marker.on('click', () => onMarkerClick?.(m.id));
      group.addLayer(marker);
      latLngs.push([m.point.lat, m.point.lng]);
    }
    if (latLngs.length > 1) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [36, 36], maxZoom: 15 });
    } else if (latLngs.length === 1) {
      const first = markers[0]!;
      map.setView([first.point.lat, first.point.lng], Math.max(map.getZoom(), 14));
    }
  }, [markers, onMarkerClick]);

  function recenter() {
    mapRef.current?.setView([center.lat, center.lng], Math.max(mapRef.current.getZoom(), 13), {
      animate: true,
    });
  }

  function toggleFullscreen() {
    const el = containerRef.current?.parentElement;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  }

  return (
    <div className={`osm-shell ${className ?? ''}`} style={{ height }}>
      {showLayerToggle ? (
        <div className="osm-layer-toggle">
          <button
            type="button"
            className={layerMode === 'map' ? 'active' : ''}
            onClick={() => onLayerModeChange?.('map')}
          >
            Bản đồ
          </button>
          <button
            type="button"
            className={layerMode === 'satellite' ? 'active' : ''}
            onClick={() => onLayerModeChange?.('satellite')}
          >
            Vệ tinh
          </button>
        </div>
      ) : null}
      <button type="button" className="osm-btn osm-fullscreen" onClick={toggleFullscreen} title="Toàn màn hình">
        ⛶
      </button>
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
            <i style={{ background: '#94a3b8' }} /> Ngoại tuyến
          </span>
        </div>
      ) : null}
      <div ref={containerRef} id={`osm-${mapId}`} className="osm-canvas" />
    </div>
  );
}
