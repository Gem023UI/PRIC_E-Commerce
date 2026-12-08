"use client";

import "leaflet/dist/leaflet.css";
import * as React from "react";
import { MapContainer, Marker, Polyline, TileLayer } from "react-leaflet";
import { api } from "@/lib/orders";
import {
  TICK_MS,
  formatClock,
  formatDistance,
  formatEta,
  haversine,
  mergeRoute,
  remainingLine,
  type Route,
  type TrackingDto,
} from "@/lib/tracking";
import { Fit, KeepInView, Resize, destIcon, riderIcon } from "./map-kit";

export default function DeliveryMap({
  orderId,
  lat,
  lng,
  onStatus,
  onUnread,
}: {
  orderId: string;
  lat: number;
  lng: number;
  /** Called whenever the server reports the order is no longer out for delivery. */
  onStatus?: (status: string) => void;
  /** Reports how many messages from the rider are unread. */
  onUnread?: (count: number) => void;
}) {
  const dest = React.useMemo(() => ({ lat, lng }), [lat, lng]);
  const [data, setData] = React.useState<TrackingDto | null>(null);
  const [route, setRoute] = React.useState<Route | null>(null);
  const [error, setError] = React.useState(false);
  const [fit, setFit] = React.useState(0);

  const routeRef = React.useRef<Route | null>(null);
  const onStatusRef = React.useRef(onStatus);
  onStatusRef.current = onStatus;
  const onUnreadRef = React.useRef(onUnread);
  onUnreadRef.current = onUnread;
  const hadLocation = React.useRef(false);

  // Ask for the rider's position every few seconds while this map is open and visible.
  React.useEffect(() => {
    let alive = true;
    let busy = false;
    let id: ReturnType<typeof setInterval> | undefined;

    const tick = async () => {
      if (!alive || busy || document.visibilityState !== "visible") return;
      busy = true;
      const q = routeRef.current ? `?routeAt=${encodeURIComponent(routeRef.current.at)}` : "";
      const r = await api<TrackingDto>(`/api/orders/${orderId}/tracking${q}`);
      busy = false;
      if (!alive) return;

      if (!r.ok || !r.data.status) {
        setError(true);
        return;
      }
      const d = r.data as TrackingDto;
      setError(false);
      setData(d);
      onUnreadRef.current?.(d.chat?.unread ?? 0);
      if (!d.live) onStatusRef.current?.(d.status);

      const merged = mergeRoute(routeRef.current, d.route);
      routeRef.current = merged;
      setRoute(merged);

      if (d.location && !hadLocation.current) {
        hadLocation.current = true;
        setFit((n) => n + 1);
      }
      if (!d.live && id) clearInterval(id); // delivered or cancelled: stop asking
    };

    void tick();
    id = setInterval(() => void tick(), TICK_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      alive = false;
      if (id) clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [orderId]);

  const loc = data?.location ?? null;
  const destination: [number, number] = [dest.lat, dest.lng];
  const framing: [number, number][] = loc ? [[loc.lat, loc.lng], destination] : [destination];
  const line: [number, number][] | null =
    loc && route ? remainingLine(route.points, loc) : loc ? [[loc.lat, loc.lng], destination] : null;
  const distance = route ? route.meters : loc ? haversine(loc, dest) : null;

  if (data && !data.live) {
    return (
      <p className="rounded-xl border border-white/15 bg-white/5 px-4 py-4 text-sm text-white/80">
        This order is no longer out for delivery. Refresh your orders to see its latest status.
      </p>
    );
  }

  return (
    <div>
      <MapContainer
        center={destination}
        zoom={15}
        scrollWheelZoom={false}
        className="isolate h-64 w-full rounded-xl border border-white/20 md:h-72"
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
        />
        <Resize />
        <Fit points={framing} signal={fit} />
        <KeepInView pos={loc} />
        {line && (
          <>
            {/* Dark casing under the highlighted gold path */}
            <Polyline positions={line} pathOptions={{ color: "#0a0a0a", weight: 9, opacity: 0.55 }} />
            <Polyline
              positions={line}
              pathOptions={{ color: "#f4d587", weight: 5, opacity: 1, dashArray: route ? undefined : "8 8" }}
            />
          </>
        )}
        <Marker position={destination} icon={destIcon} />
        {loc && <Marker position={[loc.lat, loc.lng]} icon={riderIcon} />}
      </MapContainer>

      <div className="mt-3 grid gap-3 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <p className="text-[11px] uppercase tracking-widest text-white/55">Your rider</p>
          <p className="font-semibold">{data?.rider ?? "Assigned rider"}</p>
          <p className="mt-0.5 text-xs" aria-live="polite">
            {!data ? (
              <span className="text-white/55">Connecting…</span>
            ) : !loc ? (
              <span className="text-white/60">Waiting for your rider&apos;s location…</span>
            ) : data.stale ? (
              <span className="text-amber-300">Rider&apos;s location last updated at {formatClock(loc.at)}</span>
            ) : (
              <span className="text-emerald-300">● Live{distance !== null ? ` · ${formatDistance(distance)} away` : ""}</span>
            )}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-[11px] uppercase tracking-widest text-white/55">Estimated arrival</p>
          {data?.eta ? (
            <>
              <p className="font-semibold text-[#f4d587]">~{formatEta(data.eta.seconds)}</p>
              <p className="text-xs text-white/60">
                around {formatClock(data.eta.arriveAt)}
                {data.eta.source === "estimate" ? " (rough estimate)" : ""}
              </p>
            </>
          ) : (
            <p className="font-semibold text-white/60">Calculating…</p>
          )}
        </div>
      </div>

      {error && <p className="mt-2 text-xs text-amber-300">Having trouble reaching the server. Retrying…</p>}
    </div>
  );
}