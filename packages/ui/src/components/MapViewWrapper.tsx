/**
 * Default (non-platform) entry — safe mock map.
 * Metro resolves `.web` / `.native` first on those platforms.
 */
export {
  MapViewFallback as MapViewWrapper,
  type MapMarker,
  type MapViewWrapperProps,
} from './MapViewFallback';
