/** Minimal Google Maps JS loader (browser key). Avoids hard dependency when OSM-only. */

export interface GoogleMapsApi {
  maps: {
    Map: new (
      el: HTMLElement,
      opts: Record<string, unknown>,
    ) => GoogleMap;
    Marker: new (opts: Record<string, unknown>) => GoogleMarker;
    Polygon: new (opts: Record<string, unknown>) => GooglePolygon;
    Polyline: new (opts: Record<string, unknown>) => GooglePolyline;
    LatLng: new (lat: number, lng: number) => { lat: () => number; lng: () => number };
    LatLngBounds: new () => GoogleLatLngBounds;
    event: {
      addListener: (target: unknown, name: string, handler: (...args: unknown[]) => void) => unknown;
      clearInstanceListeners: (target: unknown) => void;
    };
    Geocoder: new () => {
      geocode: (
        req: { address: string; language?: string; region?: string },
        cb: (results: GoogleGeocodeResult[] | null, status: string) => void,
      ) => void;
    };
    places?: {
      AutocompleteService: new () => {
        getPlacePredictions: (
          req: { input: string; language?: string; componentRestrictions?: { country: string } },
          cb: (preds: GooglePlacePrediction[] | null, status: string) => void,
        ) => void;
      };
      PlacesService: new (map: GoogleMap) => {
        getDetails: (
          req: { placeId: string; fields: string[]; language?: string },
          cb: (place: GooglePlaceDetails | null, status: string) => void,
        ) => void;
      };
    };
  };
}

export interface GoogleMap {
  setCenter: (c: { lat: number; lng: number }) => void;
  setZoom: (z: number) => void;
  fitBounds: (b: GoogleLatLngBounds, padding?: number) => void;
  panTo: (c: { lat: number; lng: number }) => void;
  getDiv: () => HTMLElement;
}

export interface GoogleMarker {
  setMap: (map: GoogleMap | null) => void;
  setPosition: (p: { lat: number; lng: number }) => void;
  getPosition: () => { lat: () => number; lng: () => number } | null;
  addListener: (name: string, handler: (...args: unknown[]) => void) => unknown;
  setDraggable: (d: boolean) => void;
}

export interface GooglePolygon {
  setMap: (map: GoogleMap | null) => void;
  setPaths: (paths: Array<{ lat: number; lng: number }>) => void;
  getPath: () => { getArray: () => Array<{ lat: () => number; lng: () => number }> };
}

export interface GooglePolyline {
  setMap: (map: GoogleMap | null) => void;
  setPath: (paths: Array<{ lat: number; lng: number }>) => void;
}

export interface GoogleLatLngBounds {
  extend: (p: { lat: number; lng: number }) => void;
  isEmpty: () => boolean;
}

export interface GoogleGeocodeResult {
  formatted_address: string;
  geometry: { location: { lat: () => number; lng: () => number } };
}

export interface GooglePlacePrediction {
  description: string;
  place_id: string;
  structured_formatting?: { main_text: string; secondary_text: string };
}

export interface GooglePlaceDetails {
  geometry?: { location: { lat: () => number; lng: () => number } };
  name?: string;
  formatted_address?: string;
}

declare global {
  interface Window {
    google?: GoogleMapsApi;
    __hoatienGoogleMapsPromise?: Promise<GoogleMapsApi>;
  }
}

export function loadGoogleMaps(apiKey: string): Promise<GoogleMapsApi> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Maps chỉ dùng trên trình duyệt'));
  }
  if (window.google?.maps?.Map) {
    return Promise.resolve(window.google);
  }
  if (window.__hoatienGoogleMapsPromise) {
    return window.__hoatienGoogleMapsPromise;
  }
  window.__hoatienGoogleMapsPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-hoatien-gmaps]');
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.google?.maps) resolve(window.google);
        else reject(new Error('Không tải được Google Maps'));
      });
      existing.addEventListener('error', () => reject(new Error('Không tải được Google Maps')));
      return;
    }
    const script = document.createElement('script');
    script.dataset.hoatienGmaps = '1';
    script.async = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&language=vi&region=VN`;
    script.onload = () => {
      if (window.google?.maps) resolve(window.google);
      else reject(new Error('Google Maps đã tải nhưng API không sẵn sàng'));
    };
    script.onerror = () => {
      window.__hoatienGoogleMapsPromise = undefined;
      reject(new Error('Không tải được thư viện Google Maps'));
    };
    document.head.appendChild(script);
  });
  return window.__hoatienGoogleMapsPromise;
}
