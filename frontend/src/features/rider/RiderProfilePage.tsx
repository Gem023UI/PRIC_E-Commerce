"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { logout } from "@/components/layout/account-menu";
import { clearSessionCache } from "@/hooks/use-session";
import { adminApi } from "@/lib/admin-api";
import { PHOTO_ACCEPT, displayPhone, uploadRiderPhoto, type RiderProfile } from "@/lib/rider";
import { GOLD_GRADIENT } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { LogoutIcon } from "../admin/icons";
import { RiderAvatar } from "./RiderAvatar";

const PH_MOBILE = /^(?:\+639|639|09)\d{9}$/;
const CARD = "rounded-2xl border border-white/10 bg-black p-5";
const joined = (iso: string) =>
  new Date(iso).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "long", day: "numeric" });

type Notice = { type: "success" | "error"; message: string } | null;

export function RiderProfilePage() {
  const router = useRouter();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [profile, setProfile] = React.useState<RiderProfile | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<Notice>(null);
  const [editing, setEditing] = React.useState(false);
  const [phone, setPhone] = React.useState("");
  const [phoneError, setPhoneError] = React.useState("");
  const [busy, setBusy] = React.useState<"photo" | "phone" | null>(null);

  React.useEffect(() => {
    const ctrl = new AbortController();
    (async () => {
      try {
        const r = await adminApi<{ profile: RiderProfile }>("/api/rider/profile", { signal: ctrl.signal });
        if (r.ok && r.data.profile) setProfile(r.data.profile);
        else setError("We couldn't load your profile.");
      } catch {
        /* aborted */
      }
    })();
    return () => ctrl.abort();
  }, []);

  /** Saves a change; resolves to an error message, or null when it worked. */
  async function save(body: { mobile?: string; image?: string }): Promise<string | null> {
    const r = await adminApi<{ profile: RiderProfile }>("/api/rider/profile", { method: "PATCH", body });
    if (r.ok && r.data.profile) {
      setProfile(r.data.profile);
      clearSessionCache();
      router.refresh(); // updates the avatar in the header
      return null;
    }
    return r.data.errors?.mobile ?? r.data.errors?.image ?? r.data.message ?? "We couldn't save that. Please try again.";
  }

  async function onPhoto(file: File) {
    setBusy("photo");
    setNotice(null);
    const up = await uploadRiderPhoto(file);
    const err = up.url ? await save({ image: up.url }) : (up.error ?? "The upload failed.");
    setBusy(null);
    setNotice(err ? { type: "error", message: err } : { type: "success", message: "Photo updated." });
    if (fileRef.current) fileRef.current.value = "";
  }

  async function removePhoto() {
    setBusy("photo");
    setNotice(null);
    const err = await save({ image: "" });
    setBusy(null);
    setNotice(err ? { type: "error", message: err } : { type: "success", message: "Photo removed." });
  }

  async function savePhone(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const cleaned = phone.replace(/[\s().-]/g, "");
    if (!PH_MOBILE.test(cleaned)) {
      setPhoneError("Enter a valid PH mobile number (e.g. 09171234567).");
      return;
    }
    setBusy("phone");
    setPhoneError("");
    setNotice(null);
    const err = await save({ mobile: cleaned });
    setBusy(null);
    if (err) {
      setPhoneError(err);
      return;
    }
    setEditing(false);
    setNotice({ type: "success", message: "Phone number updated." });
  }

  if (error) {
    return (
      <p role="alert" className="rounded-2xl border border-white/10 bg-black px-6 py-12 text-center text-white/80">
        {error}
      </p>
    );
  }

  if (!profile) {
    return (
      <div className="space-y-3" aria-hidden>
        <div className="h-48 animate-pulse rounded-2xl bg-white/5" />
        <div className="h-40 animate-pulse rounded-2xl bg-white/5" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {notice && (
        <p
          role={notice.type === "error" ? "alert" : "status"}
          className={cn(
            "rounded-xl border px-4 py-2.5 text-sm",
            notice.type === "error"
              ? "border-red-400/30 bg-red-500/10 text-red-200"
              : "border-emerald-400/30 bg-emerald-500/10 text-emerald-200",
          )}
        >
          {notice.message}
        </p>
      )}

      <section className={cn(CARD, "flex flex-col items-center text-center")}>
        <RiderAvatar name={profile.name} image={profile.image} size={96} />
        <h1 className="mt-4 text-2xl font-bold text-white">{profile.name}</h1>
        <p className="mt-1 rounded-full border border-[#c8933a]/50 px-3 py-0.5 text-xs font-semibold uppercase tracking-widest text-[#f4d587]">
          Delivery rider
        </p>

        <input
          ref={fileRef}
          type="file"
          accept={PHOTO_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onPhoto(f);
          }}
        />
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy !== null}
            className="min-h-11 rounded-full border border-[#c8933a] px-5 text-sm font-semibold text-[#f4d587] transition-colors hover:bg-[#c8933a]/15 disabled:opacity-60"
          >
            {busy === "photo" ? "Saving…" : profile.image ? "Change photo" : "Add photo"}
          </button>
          {profile.image && (
            <button
              type="button"
              onClick={() => void removePhoto()}
              disabled={busy !== null}
              className="min-h-11 rounded-full border border-white/20 px-5 text-sm text-white/80 hover:border-white/40 disabled:opacity-60"
            >
              Remove
            </button>
          )}
        </div>
      </section>

      <section className={CARD}>
        <dl className="divide-y divide-white/10 text-sm">
          <div className="pb-3">
            <dt className="text-xs uppercase tracking-widest text-white/45">Email</dt>
            <dd className="mt-1 break-all text-white">{profile.email}</dd>
          </div>

          <div className="py-3">
            <dt className="text-xs uppercase tracking-widest text-white/45">Phone number</dt>
            {editing ? (
              <dd className="mt-2">
                <form onSubmit={savePhone} noValidate>
                  <input
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setPhoneError("");
                    }}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="09XX XXX XXXX"
                    maxLength={20}
                    aria-label="Phone number"
                    aria-invalid={phoneError ? true : undefined}
                    className={cn(
                      "min-h-12 w-full rounded-xl border bg-white/5 px-4 text-base text-white outline-none placeholder:text-white/40 focus-visible:border-[#efc673] focus-visible:ring-2 focus-visible:ring-[#efc673]/60",
                      phoneError ? "border-red-400" : "border-white/20",
                    )}
                  />
                  {phoneError && (
                    <p role="alert" className="mt-1.5 text-sm text-red-300">
                      {phoneError}
                    </p>
                  )}
                  <div className="mt-3 flex gap-2">
                    <button
                      type="submit"
                      disabled={busy !== null}
                      className="min-h-11 flex-1 rounded-xl text-sm font-bold text-black disabled:opacity-60"
                      style={{ backgroundImage: GOLD_GRADIENT }}
                    >
                      {busy === "phone" ? "Saving…" : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(false);
                        setPhoneError("");
                      }}
                      className="min-h-11 rounded-xl border border-white/25 px-5 text-sm text-white/85"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </dd>
            ) : (
              <dd className="mt-1 flex items-center justify-between gap-3">
                <span className="text-white">{profile.phone ? displayPhone(profile.phone) : "Not added yet"}</span>
                <button
                  type="button"
                  onClick={() => {
                    setPhone(profile.phone ? displayPhone(profile.phone) : "");
                    setEditing(true);
                  }}
                  className="rounded-full border border-white/20 px-4 py-1.5 text-xs font-semibold text-[#f4d587] hover:border-[#c8933a]"
                >
                  {profile.phone ? "Edit" : "Add"}
                </button>
              </dd>
            )}
          </div>

          <div className="pt-3">
            <dt className="text-xs uppercase tracking-widest text-white/45">Rider since</dt>
            <dd className="mt-1 text-white">{joined(profile.joinedAt)}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs text-white/45">
          Your name and email are managed by PRIC. Contact the admin if they need to change.
        </p>
      </section>

      <button
        type="button"
        onClick={logout}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-red-300/40 text-sm font-semibold text-red-200 transition-colors hover:bg-red-400/10"
      >
        <LogoutIcon className="size-4" />
        Log out
      </button>
    </div>
  );
}

export default RiderProfilePage;