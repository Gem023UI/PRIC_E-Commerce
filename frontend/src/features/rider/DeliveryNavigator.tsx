"use client";

import "leaflet/dist/leaflet.css";

import * as React from "react";
import { MapContainer, Marker, Polyline, TileLayer } from "react-leaflet";

import { Fit, KeepInView, destIcon, riderIcon } from "@/features/orders/map-kit";
import { adminApi } from "@/lib/admin-api";
import { googleMapsUrl } from "@/lib/rider";
import {
  TICK_MS,
  formatDistance,
  formatEta,
  haversine,
  mergeRoute,
  remainingLine,
  type Eta,
  type LatLng,
  type Route,
  type RouteDto,
} from "@/lib/tracking";

type LocationReply = { route: RouteDto | null; eta: Eta | null; chat?: { unread: number } };

export default function DeliveryNavigator({
  orderId,
  dest,
  onUnread,
}: {
  orderId: string;
  dest: LatLng;
  /** Reports how many customer messages are unread. */
  onUnread?: (count: number) => void;
}) {

  const [pos, setPos] = React.useState<LatLng | null>(null);
  const [geoError, setGeoError] = React.useState("");
  const [route, setRoute] = React.useState<Route | null>(null);
  const [eta, setEta] = React.useState<Eta | null>(null);
  const [offline, setOffline] = React.useState(false);
  const [fit, setFit] = React.useState(0);

  const latest = React.useRef<{ pos: LatLng; heading?: number; accuracy?: number } | null>(null);
  const routeRef = React.useRef<Route | null>(null);
  const sending = React.useRef(false);
  const firstFix = React.useRef(true);
  const gotRoute = React.useRef(false);
  const failures = React.useRef(0);
  const alive = React.useRef(true);

  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const onUnreadRef = React.useRef(onUnread);
  onUnreadRef.current = onUnread;

  /** Sends the latest position; one request at a time. */
  const send = React.useCallback(async () => {
    const cur = latest.current;
    if (!cur || sending.current) return;
    sending.current = true;
    try {
      const r = await adminApi<LocationReply>(`/api/rider/orders/${orderId}/location`, {
        method: "POST",
        body: {
          lat: cur.pos.lat,
          lng: cur.pos.lng,
          ...(cur.heading !== undefined ? { heading: cur.heading } : {}),
          ...(cur.accuracy !== undefined ? { accuracy: cur.accuracy } : {}),
          ...(routeRef.current ? { routeAt: routeRef.current.at } : {}),
        },
      });
      if (!alive.current) return;

      if (r.ok) {
        failures.current = 0;
        setOffline(false);
        const merged = mergeRoute(routeRef.current, r.data.route);
        routeRef.current = merged;
        setRoute(merged);
        setEta(r.data.eta ?? null);
        onUnreadRef.current?.(r.data.chat?.unread ?? 0);
        if (merged && !gotRoute.current) {
          gotRoute.current = true;
          setFit((n) => n + 1);
        }
      } else if (r.status === 0 || r.status >= 500) {
        failures.current += 1;
        if (failures.current >= 3) setOffline(true);
      }
    } finally {
      sending.current = false;
    }
  }, [orderId]);

  // Follow the rider's position; the first fix is sent right away.
  React.useEffect(() => {
    if (!navigator.geolocation) {
      setGeoError("This device can't share its location.");
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (p) => {
        setGeoError("");
        const here = { lat: p.coords.latitude, lng: p.coords.longitude };
        latest.current = {
          pos: here,
          heading: Number.isFinite(p.coords.heading) ? (p.coords.heading as number) : undefined,
          accuracy: Number.isFinite(p.coords.accuracy) ? p.coords.accuracy : undefined,
        };
        setPos(here);
        if (firstFix.current) {
          firstFix.current = false;
          setFit((n) => n + 1);
          void send();
        }
      },
      (err) =>
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? "Location access is off. Allow it in your browser so the customer can follow your delivery."
            : "Can't find your location right now.",
        ),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [send]);

  // Share the position with the server every few seconds.
  React.useEffect(() => {
    const id = setInterval(() => void send(), TICK_MS);
    return () => clearInterval(id);
  }, [send]);

  const destination: [number, number] = [dest.lat, dest.lng];
  const line: [number, number][] | null =
    route && pos ? remainingLine(route.points, pos) : pos ? [[pos.lat, pos.lng], destination] : null;
  const framing: [number, number][] = pos ? [[pos.lat, pos.lng], destination] : [destination];

  const summary = route
    ? `${formatDistance(route.meters)} · about ${formatEta(eta?.seconds ?? route.seconds)}`
    : pos
      ? `${formatDistance(haversine(pos, dest))} away in a straight line`
      : "Waiting for your location…";

  return (
    <div>
      <MapContainer
        center={destination}
        zoom={15}
        scrollWheelZoom={false}
        className="isolate h-72 w-full rounded-2xl border border-white/15 md:h-80"
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
        />
        <Fit points={framing} signal={fit} />
        <KeepInView pos={pos} />
        {line && (
          <>
            <Polyline positions={line} pathOptions={{ color: "#0a0a0a", weight: 9, opacity: 0.55 }} />
            <Polyline
              positions={line}
              pathOptions={{ color: "#f4d587", weight: 5, opacity: 1, dashArray: route ? undefined : "8 8" }}
            />
          </>
        )}
        <Marker position={destination} icon={destIcon} />
        {pos && <Marker position={[pos.lat, pos.lng]} icon={riderIcon} />}
      </MapContainer>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/5 px-4 py-3">
        <div>
          <p className="text-[11px] uppercase tracking-widest text-white/50">To the customer</p>
          <p className="text-sm font-semibold text-white" aria-live="polite">
            {summary}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setFit((n) => n + 1)}
            className="rounded-full border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-white/85 hover:border-white/40"
          >
            Recenter
          </button>
          <a
            href={googleMapsUrl(dest.lat, dest.lng)}
            target="_blank"
            rel="noreferrer noopener"
            className="rounded-full border border-[#c8933a] px-3.5 py-1.5 text-xs font-semibold text-[#f4d587] hover:bg-[#c8933a]/15"
          >
            Open in Google Maps
          </a>
        </div>
      </div>

      {geoError ? (
        <p className="mt-2 text-xs text-amber-300">{geoError}</p>
      ) : offline ? (
        <p className="mt-2 text-xs text-amber-300">Connection lost. Trying to reconnect…</p>
      ) : pos ? (
        <p className="mt-2 text-xs text-emerald-300">Sharing your live location with the customer.</p>
      ) : null}
    </div>
  );
}