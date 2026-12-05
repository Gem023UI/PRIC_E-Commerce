"use client";

import * as React from "react";
import L from "leaflet";
import { useMap } from "react-leaflet";

export const riderIcon = L.divIcon({
  className: "",
  iconSize: [44, 44],
  iconAnchor: [22, 22],
  html: `<div style="width:44px;height:44px;border-radius:9999px;background:#0a0a0a;border:2px solid #efc673;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,0,0,.5)"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#f4d587" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="17" r="2.5"/><circle cx="18.5" cy="17" r="2.5"/><path d="M8 17h7l-2-6h-3"/><path d="M13 11l1-3h3"/><path d="M5 11h4"/></svg></div>`,
});

export const destIcon = L.divIcon({
  className: "",
  html: `<svg viewBox="0 0 24 32" width="32" height="42" aria-hidden="true"><path d="M12 0C5.4 0 0 5.2 0 11.6 0 20 12 32 12 32s12-12 12-20.4C24 5.2 18.6 0 12 0z" fill="#d9a346" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="11.5" r="4.5" fill="#0a0a0a"/></svg>`,
  iconSize: [32, 42],
  iconAnchor: [16, 42],
});

/** Re-frames the map whenever `signal` changes (first fix, first route, Recenter). */
export function Fit({ points, signal }: { points: [number, number][]; signal: number }) {
  const map = useMap();
  React.useEffect(() => {
    map.invalidateSize();
    if (points.length === 0) return;
    if (points.length === 1) map.setView(points[0] as [number, number], 16);
    else map.fitBounds(L.latLngBounds(points), { padding: [48, 48] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signal]);
  return null;
}

/** Pans only when the rider drifts out of view, so the map doesn't jump on every update. */
export function KeepInView({ pos }: { pos: { lat: number; lng: number } | null }) {
  const map = useMap();
  React.useEffect(() => {
    if (!pos) return;
    if (!map.getBounds().pad(-0.15).contains([pos.lat, pos.lng])) {
      map.panTo([pos.lat, pos.lng], { animate: true });
    }
  }, [map, pos]);
  return null;
}

/** The map can mount while its panel is still expanding, so re-measure afterwards. */
export function Resize() {
  const map = useMap();
  React.useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 350);
    return () => clearTimeout(t);
  }, [map]);
  return null;
}