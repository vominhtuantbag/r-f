import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SystemMap } from '../components/map/SystemMap';
import { loadLiveDrivers, type LiveDriver, type LiveDriverStatus } from '../data/opsApi';
import { getDeviceMapCenter, type LatLng } from '../lib/geo';
import { formatClockVi, formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type Chip = 'all' | LiveDriverStatus;

export function LiveMapPage() {
  const [drivers, setDrivers] = useState<LiveDriver[]>([]);
  const [deviceCenter, setDeviceCenter] = useState<LatLng | null>(null);
  const [geoStatus, setGeoStatus] = useState<'loading' | 'ok' | 'denied'>('loading');
  const [q, setQ] = useState('');
  const [chip, setChip] = useState<Chip>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState(() => formatClockVi());
  const [loading, setLoading] = useState(true);
  /** When true, map follows selected driver GPS; otherwise stays on device. */
  const [followDriver, setFollowDriver] = useState(false);

  async function refreshDrivers() {
    setLoading(true);
    try {
      const rows = await loadLiveDrivers();
      setDrivers(rows);
      setUpdatedAt(formatClockVi());
    } finally {
      setLoading(false);
    }
  }

  async function refreshDeviceCenter() {
    setGeoStatus('loading');
    const { point, fromDevice } = await getDeviceMapCenter();
    setDeviceCenter(point);
    setGeoStatus(fromDevice ? 'ok' : 'denied');
  }

  useEffect(() => {
    void refreshDeviceCenter();
    void refreshDrivers();
    const clock = window.setInterval(() => {
      setUpdatedAt(formatClockVi());
    }, 1000);
    const poll = window.setInterval(() => {
      void loadLiveDrivers().then((rows) => {
        setDrivers(rows);
        setUpdatedAt(formatClockVi());
      });
    }, 15_000);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(poll);
    };
  }, []);

  const counts = useMemo(
    () => ({
      all: drivers.length,
      free: drivers.filter((d) => d.status === 'free').length,
      busy: drivers.filter((d) => d.status === 'busy').length,
      offline: drivers.filter((d) => d.status === 'offline').length,
      withGps: drivers.filter((d) => d.hasGps).length,
    }),
    [drivers],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return drivers.filter((d) => {
      if (chip !== 'all' && d.status !== chip) return false;
      if (!needle) return true;
      return `${d.name} ${d.phone} ${d.vehicleLabel}`.toLowerCase().includes(needle);
    });
  }, [drivers, q, chip]);

  const gpsDrivers = useMemo(() => filtered.filter((d) => d.hasGps), [filtered]);

  const selected = drivers.find((d) => d.id === selectedId) ?? null;

  const center: LatLng =
    followDriver && selected?.hasGps
      ? selected.point
      : (deviceCenter ?? { lat: 16.0471, lng: 108.2068 });

  const markers = [
    ...(deviceCenter && geoStatus === 'ok'
      ? [
          {
            id: '__admin_device__',
            point: deviceCenter,
            label: 'Vị trí của bạn',
            tone: 'pickup' as const,
            selected: !followDriver,
          },
        ]
      : []),
    ...gpsDrivers.map((d) => ({
      id: d.id,
      point: d.point,
      label: `${d.name} · ${statusLabel(d.status)}`,
      tone: d.status,
      selected: selected?.id === d.id,
    })),
  ];

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / Bản đồ trực tiếp
      </p>
      <div className="ops-title-row">
        <h1>Bản đồ tài xế trực tiếp</h1>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setFollowDriver(false);
              void refreshDeviceCenter();
            }}
          >
            Vị trí của tôi
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void refreshDrivers()}>
            Làm mới
          </button>
        </div>
      </div>
      <p className="hint" style={{ marginTop: '-0.35rem', marginBottom: '0.85rem' }}>
        {geoStatus === 'loading'
          ? 'Đang lấy vị trí thiết bị…'
          : geoStatus === 'ok'
            ? 'Tâm bản đồ theo vị trí thiết bị đang mở Admin. Bấm tài xế để theo dõi marker của họ.'
            : 'Không lấy được GPS thiết bị (cần HTTPS + cho phép vị trí). Đang dùng vị trí dự phòng.'}{' '}
        Marker tài xế: {counts.withGps}/{counts.all} có GPS.
      </p>

      <div className="live-layout">
        <aside className="live-panel">
          <div className="live-panel-head">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm theo tên, số điện thoại hoặc phương tiện"
            />
            <div className="status-pills" style={{ marginBottom: 0 }}>
              {(
                [
                  ['all', 'Tất cả', counts.all],
                  ['free', 'Rảnh', counts.free],
                  ['busy', 'Đang có chuyến', counts.busy],
                  ['offline', 'Ngoại tuyến', counts.offline],
                ] as const
              ).map(([key, label, n]) => (
                <button
                  key={key}
                  type="button"
                  className={`status-pill${chip === key ? ' active' : ''}`}
                  onClick={() => setChip(key)}
                >
                  {label}
                  <span className="n">{n}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="live-list">
            {loading ? <p className="muted" style={{ padding: '1rem' }}>Đang tải tài xế…</p> : null}
            {!loading && filtered.length === 0 ? (
              <p className="empty">Không có tài xế phù hợp</p>
            ) : null}
            {filtered.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`live-driver${selected?.id === d.id ? ' is-selected' : ''}`}
                onClick={() => {
                  setSelectedId(d.id);
                  if (d.hasGps) setFollowDriver(true);
                }}
              >
                <div className="av">{d.name.slice(0, 1)}</div>
                <div style={{ textAlign: 'left' }}>
                  <strong>{d.name}</strong>
                  <div className="meta">{d.vehicleLabel}</div>
                  <div className="meta">
                    {d.hasGps ? formatRelativeVi(d.lastSeenAt) : 'Chưa có GPS'}
                  </div>
                </div>
                <span className={`status-dot dot-${d.status}`} title={statusLabel(d.status)} />
              </button>
            ))}
          </div>

          <div className="live-foot">
            <span className="live-pulse">Trực tiếp</span>
            <span className="muted">Cập nhật lúc {updatedAt}</span>
          </div>
        </aside>

        <div className="live-panel live-panel-map" style={{ padding: 0, overflow: 'hidden' }}>
          <SystemMap
            center={center}
            zoom={14}
            markers={markers}
            fill
            showLegend
            onMarkerClick={(id) => {
              if (id === '__admin_device__') {
                setFollowDriver(false);
                return;
              }
              setSelectedId(id);
              setFollowDriver(true);
            }}
            className="live-map-fill"
          />
        </div>
      </div>
    </div>
  );
}

function statusLabel(status: LiveDriverStatus): string {
  switch (status) {
    case 'free':
      return 'Rảnh';
    case 'busy':
      return 'Đang có chuyến';
    case 'offline':
      return 'Ngoại tuyến';
  }
}
