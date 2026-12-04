/** Relative time in Vietnamese, e.g. `1 ngày trước`. */
export function formatRelativeVi(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '—';
  const diffSec = Math.max(0, Math.round((now - t) / 1000));
  if (diffSec < 45) return 'vừa xong';
  if (diffSec < 3600) {
    const m = Math.max(1, Math.round(diffSec / 60));
    return `${m} phút trước`;
  }
  if (diffSec < 86400) {
    const h = Math.max(1, Math.round(diffSec / 3600));
    return `${h} giờ trước`;
  }
  if (diffSec < 86400 * 7) {
    const d = Math.max(1, Math.round(diffSec / 86400));
    return `${d} ngày trước`;
  }
  if (diffSec < 86400 * 30) {
    const w = Math.max(1, Math.round(diffSec / (86400 * 7)));
    return `${w} tuần trước`;
  }
  const mo = Math.max(1, Math.round(diffSec / (86400 * 30)));
  return `${mo} tháng trước`;
}

export function formatClockVi(date = new Date()): string {
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}
