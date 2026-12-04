import type { GeoPoint } from '@ridefood/types';
import type { MapMarker } from '../MapViewFallback';

export interface OsmMapHtmlOptions {
  center: GeoPoint;
  zoom?: number;
  markers?: MapMarker[];
  routeCoordinates?: GeoPoint[];
  routeColor?: string;
  /** Pan map so `center` sits in the visible area above a bottom sheet (px). */
  focusPaddingBottom?: number;
}

/** Self-contained Leaflet + OSM HTML (CDN). Works in iframe (web) and WebView (native). */
export function buildOsmMapHtml(options: OsmMapHtmlOptions): string {
  const {
    center,
    zoom = 14,
    markers = [],
    routeCoordinates = [],
    routeColor = '#FF6A00',
    focusPaddingBottom = 0,
  } = options;

  const payload = JSON.stringify({
    center: [center.lat, center.lng],
    zoom,
    markers: markers.map((m) => ({
      id: m.id,
      lat: m.coordinate.lat,
      lng: m.coordinate.lng,
      title: m.title ?? '',
      color: m.color ?? '#22A45D',
    })),
    route: routeCoordinates.map((p) => [p.lat, p.lng]),
    routeColor,
    focusPaddingBottom: Math.max(0, Math.round(focusPaddingBottom)),
  });

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="" />
  <style>
    html, body, #map { margin:0; padding:0; width:100%; height:100%; background:#d5e8d8; }
    .rf-pin {
      width: 16px; height: 16px; border-radius: 50%;
      border: 3px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.35);
    }
    .leaflet-control-attribution { font-size: 10px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
  <script>
    (function () {
      var cfg = ${payload};
      function post(msg) {
        try {
          var data = JSON.stringify(msg);
          if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
            window.ReactNativeWebView.postMessage(data);
          } else if (window.parent && window.parent !== window) {
            window.parent.postMessage(data, '*');
          }
        } catch (e) {}
      }

      try {
        var map = L.map('map', { zoomControl: false, attributionControl: true })
          .setView(cfg.center, cfg.zoom || 14);

        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap'
        }).addTo(map);

        if (cfg.route && cfg.route.length >= 2) {
          L.polyline(cfg.route, { color: cfg.routeColor || '#FF6A00', weight: 5, opacity: 0.9 }).addTo(map);
        }

        (cfg.markers || []).forEach(function (m) {
          var icon = L.divIcon({
            className: '',
            html: '<div class="rf-pin" style="background:' + (m.color || '#22A45D') + '"></div>',
            iconSize: [16, 16],
            iconAnchor: [8, 8]
          });
          var marker = L.marker([m.lat, m.lng], { icon: icon }).addTo(map);
          if (m.title) marker.bindPopup(m.title);
          marker.on('click', function () {
            post({ type: 'marker', id: m.id, lat: m.lat, lng: m.lng });
          });
        });

        function applyFocus() {
          try { map.invalidateSize(false); } catch (e) {}
          var pad = cfg.focusPaddingBottom || 0;
          // Đưa điểm center lên giữa vùng map nhìn thấy (phía trên bottom sheet).
          if (pad > 0) {
            map.setView(cfg.center, cfg.zoom || 14, { animate: false });
            map.panBy([0, Math.round(pad * 0.5)], { animate: false });
          } else if (!(cfg.route && cfg.route.length >= 2) && !(cfg.markers && cfg.markers.length >= 2)) {
            map.setView(cfg.center, cfg.zoom || 14, { animate: false });
          }
        }

        if (cfg.route && cfg.route.length >= 2) {
          try { map.fitBounds(L.latLngBounds(cfg.route), { padding: [36, 36] }); } catch (e) {}
        } else if (cfg.markers && cfg.markers.length >= 2) {
          try {
            map.fitBounds(
              L.latLngBounds(cfg.markers.map(function (m) { return [m.lat, m.lng]; })),
              { padding: [36, 36] }
            );
          } catch (e) {}
        } else {
          applyFocus();
        }

        setTimeout(applyFocus, 80);
        setTimeout(applyFocus, 320);

        map.on('click', function (e) {
          post({ type: 'press', lat: e.latlng.lat, lng: e.latlng.lng });
        });

        post({ type: 'ready' });
      } catch (err) {
        post({ type: 'error', message: String(err && err.message ? err.message : err) });
        document.body.innerHTML = '<div style="padding:16px;font-family:sans-serif;color:#333">Không tải được bản đồ OSM. Dùng chế độ dự phòng.</div>';
      }
    })();
  </script>
</body>
</html>`;
}
