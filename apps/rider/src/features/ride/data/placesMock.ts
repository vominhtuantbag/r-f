import type { RidePlace } from '../types';

/** Không seed địa điểm giả — chỉ hiện kết quả OSM / vị trí GPS live. */
export const RECENT_PLACES: RidePlace[] = [];
export const SAVED_PLACES: RidePlace[] = [];

/** Placeholder GPS cho đến khi geolocation trả toạ độ thật. */
export const CURRENT_LOCATION_PLACE: RidePlace = {
  id: 'place-current',
  title: 'Vị trí hiện tại',
  address: 'Vị trí hiện tại',
  point: { lat: 10.8231, lng: 106.6297 },
  kind: 'current',
};

export const HOME_PLACE_PLACEHOLDER: RidePlace = {
  id: 'place-home',
  title: 'Nhà riêng',
  address: 'Chưa lưu địa chỉ nhà',
  point: CURRENT_LOCATION_PLACE.point,
  kind: 'home',
};

export const WORK_PLACE_PLACEHOLDER: RidePlace = {
  id: 'place-work',
  title: 'Cơ quan',
  address: 'Chưa lưu địa chỉ cơ quan',
  point: CURRENT_LOCATION_PLACE.point,
  kind: 'work',
};

export function filterPlaces(places: RidePlace[], query: string): RidePlace[] {
  const q = query.trim().toLowerCase();
  if (!q) return places;
  return places.filter(
    (p) =>
      p.title.toLowerCase().includes(q) ||
      p.address.toLowerCase().includes(q),
  );
}
