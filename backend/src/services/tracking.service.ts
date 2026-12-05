import { env } from "../config/env";
import { logger } from "../utils/logger";

export type LatLng = { lat: number; lng: number };
export type StoredRoute = { points: number[][]; meters: number; seconds: number; at: Date; from: LatLng };

const REFRESH_MS = 15_000;
const MIN_REFRESH_MS = 5_000;
const MOVED_M = 150;
const TIMEOUT_MS = 4_000;
const FALLBACK_KMH = 20;

export function haversine(a: LatLng, b: LatLng) {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

type OsrmReply = {
  routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[];
};

/** Driving route from OSRM, or null if it can't be reached. */
export async function fetchRoute(from: LatLng, to: LatLng) {
  const url = `${env.OSRM_URL}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "PRIC-MPC/1.0 (delivery tracking)" },
    });
    if (!res.ok) return null;
    const route = ((await res.json()) as OsrmReply).routes?.[0];
    if (!route) return null;
    return {
      points: route.geometry.coordinates.map(([lng, lat]) => [round5(lat), round5(lng)]),
      meters: Math.round(route.distance),
      seconds: Math.round(route.duration),
    };
  } catch (err) {
    logger.warn({ err }, "OSRM route request failed");
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isStale(route: StoredRoute | null | undefined, pos: LatLng, now: number) {
  if (!route) return true;
  const age = now - route.at.getTime();
  return age > REFRESH_MS || (age > MIN_REFRESH_MS && haversine(route.from, pos) > MOVED_M);
}

const inFlight = new Set<string>();

/** Returns the cached route, or a fresh one when it has gone stale. Never throws. */
export async function refreshRouteIfNeeded(
  orderId: string,
  current: StoredRoute | null,
  pos: LatLng,
  dest: LatLng,
): Promise<StoredRoute | null> {
  if (!isStale(current, pos, Date.now()) || inFlight.has(orderId)) return current;
  inFlight.add(orderId);
  try {
    const fresh = await fetchRoute(pos, dest);
    return fresh ? { ...fresh, at: new Date(), from: pos } : current;
  } finally {
    inFlight.delete(orderId);
  }
}

/** Seconds left, counting down from when the route was calculated (never below one minute). */
export const remainingSeconds = (route: StoredRoute, now = Date.now()) =>
  Math.max(60, Math.round(route.seconds - (now - route.at.getTime()) / 1000));

/** Straight-line estimate used when no road route is available. */
export function fallbackEta(from: LatLng, to: LatLng) {
  const meters = Math.round(haversine(from, to) * 1.3);
  return { meters, seconds: Math.max(60, Math.round(meters / ((FALLBACK_KMH * 1000) / 3600))) };
}

export function etaFor(route: StoredRoute | null, from: LatLng, dest: LatLng, now = Date.now()) {
  return route
    ? { seconds: remainingSeconds(route, now), source: "route" as const }
    : { seconds: fallbackEta(from, dest).seconds, source: "estimate" as const };
}

/** The route as sent to apps. Points are left out when the app already has this version. */
export function publicRoute(route: StoredRoute | null | undefined, knownAt?: string) {
  if (!route) return null;
  const at = route.at.toISOString();
  const base = { at, meters: route.meters, seconds: route.seconds };
  return knownAt === at ? { ...base, unchanged: true as const } : { ...base, points: route.points };
}