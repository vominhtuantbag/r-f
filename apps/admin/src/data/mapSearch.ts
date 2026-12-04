import type { LatLng } from '../lib/geo';
import { loadGoogleMaps } from '../lib/googleMapsLoader';
import { searchPlaces, type PlaceSuggestion } from './opsApi';
import { loadIntegrationsSettings } from './settingsExtendedApi';

export type { PlaceSuggestion };

/** Real OSM Nominatim search (no HCM mock list). */
export async function searchPlacesOsm(query: string): Promise<PlaceSuggestion[]> {
  return searchPlaces(query);
}

/**
 * Place search using the map provider saved in Cài đặt → Tích hợp.
 * Google Places when configured; otherwise OpenStreetMap Nominatim.
 */
export async function searchPlacesSystem(query: string): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const settings = await loadIntegrationsSettings();
  if (settings.mapProvider === 'google' && settings.googleBrowserKey.trim()) {
    const google = await searchPlacesGoogle(q, settings.googleBrowserKey.trim());
    if (google.length) return google;
    // Fall through to Nominatim if Google returns nothing / key issues
  }
  return searchPlacesOsm(q);
}

/** Google Places Autocomplete + Geocoding (country VN). */
export async function searchPlacesGoogle(
  query: string,
  apiKey: string,
): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    const g = await loadGoogleMaps(apiKey);
    if (g.maps.places?.AutocompleteService) {
      const svc = new g.maps.places.AutocompleteService();
      const preds = await new Promise<PlaceSuggestion[]>((resolve) => {
        svc.getPlacePredictions(
          { input: q, language: 'vi', componentRestrictions: { country: 'vn' } },
          (results, status) => {
            if (status !== 'OK' || !results?.length) {
              resolve([]);
              return;
            }
            resolve(
              results.slice(0, 8).map((p) => ({
                id: p.place_id,
                title:
                  p.structured_formatting?.main_text ||
                  p.description.split(',')[0] ||
                  'Địa điểm',
                address: p.description,
                point: { lat: 0, lng: 0 },
                placeId: p.place_id,
              })),
            );
          },
        );
      });
      if (preds.length) return preds;
    }

    const geocoder = new g.maps.Geocoder();
    return await new Promise<PlaceSuggestion[]>((resolve) => {
      geocoder.geocode({ address: q, language: 'vi', region: 'VN' }, (results, status) => {
        if (status !== 'OK' || !results?.length) {
          resolve([]);
          return;
        }
        resolve(
          results.slice(0, 8).map((r, i) => ({
            id: `g-${i}-${r.formatted_address}`,
            title: r.formatted_address.split(',')[0] || 'Địa điểm',
            address: r.formatted_address,
            point: {
              lat: r.geometry.location.lat(),
              lng: r.geometry.location.lng(),
            },
          })),
        );
      });
    });
  } catch {
    return [];
  }
}

export async function resolveGooglePlacePoint(
  placeId: string,
  apiKey: string,
  mapHost: HTMLElement,
): Promise<LatLng | null> {
  try {
    const g = await loadGoogleMaps(apiKey);
    if (!g.maps.places?.PlacesService) return null;
    const map = new g.maps.Map(mapHost, { center: { lat: 16.0, lng: 108.0 }, zoom: 5 });
    const svc = new g.maps.places.PlacesService(map);
    return await new Promise((resolve) => {
      svc.getDetails(
        { placeId, fields: ['geometry', 'name', 'formatted_address'], language: 'vi' },
        (place, status) => {
          if (status !== 'OK' || !place?.geometry?.location) {
            resolve(null);
            return;
          }
          resolve({
            lat: place.geometry.location.lat(),
            lng: place.geometry.location.lng(),
          });
        },
      );
    });
  } catch {
    return null;
  }
}
