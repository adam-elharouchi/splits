export type Units = "mi" | "km";

export type LatLon = { lat: number; lon: number };

export type TrackPoint = {
  lat: number;
  lon: number;
  ele: number | null; // meters
  time: Date | null;
  dist: number; // cumulative meters from first kept point
};

export type Split = {
  index: number; // 1-based mile or km
  distance: number; // meters (last split may be partial)
  seconds: number | null;
  paceSecPerUnit: number | null;
  gain: number; // meters of positive elevation change
};

export type Label = { lat: number; lon: number; name: string };

/** A split boundary on the route, sized later by its split's gain. */
export type Marker = { index: number; lat: number; lon: number; gain: number };

/** Headline numbers. Always computed from the full, untrimmed run. */
export type RunStats = {
  distanceM: number;
  movingSec: number | null;
  date: Date | null;
  hasTime: boolean;
  hasEle: boolean;
};

export const METERS_PER_UNIT: Record<Units, number> = { mi: 1609.344, km: 1000 };
