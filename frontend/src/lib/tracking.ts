export type LatLng = { lat: number; lng: number };

/** How often the rider app sends its position and the customer map asks for it. */
export const TICK_MS = 3000;

/** A route as sent by the server. `points` is left out when the app already holds this version. */
export type RouteDto = {
  at: string;
  meters: number;
  seconds: number;
  points?: [number, number][];
  unchanged?: true;
};
export type Route = { at: string; meters: number; seconds: number; points: [number, number][] };
export type Eta = { seconds: number; source: "route" | "estimate"; arriveAt?: string };

export type TrackingDto = {
  status: string;
  live: boolean;
  destination: LatLng;
  rider?: string | null;
  location?: { lat: number; lng: number; heading: number | null; at: string } | null;
  stale?: boolean;
  route?: RouteDto | null;
  eta?: (Eta & { arriveAt: string }) | null;
  chat?: { unread: number };
};

export function mergeRoute(prev: Route | null, next: RouteDto | null | undefined): Route | null {
  if (!next) return null;
  if (next.points) return { at: next.at, meters: next.meters, seconds: next.seconds, points: next.points };
  if (prev && prev.at === next.at) return { ...prev, meters: next.meters, seconds: next.seconds };
  return prev;
}

export function haversine(a: LatLng, b: LatLng) {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** The part of the route still ahead: from the rider's position to the destination. */
export function remainingLine(points: [number, number][], pos: LatLng): [number, number][] {
  let best = 0;
  let bestDist = Infinity;
  points.forEach((p, i) => {
    const d = haversine(pos, { lat: p[0], lng: p[1] });
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  });
  return [[pos.lat, pos.lng], ...points.slice(best + 1)];
}

export const formatDistance = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);

export const formatEta = (s: number) => {
  const min = Math.max(1, Math.round(s / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
};

export const formatClock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });