import { createContext, useContext } from 'react';

export interface MapConfig {
  /** Google Maps JavaScript API key; without it maps render their "failed" state. */
  apiKey?: string;
  /** Cloud map style id, required by Advanced Markers. */
  mapId?: string;
}

export const MapConfigContext = createContext<MapConfig>({});
export const useMapConfig = () => useContext(MapConfigContext);
