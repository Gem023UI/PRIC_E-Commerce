"use client";

import * as React from "react";

import { adminApi } from "@/lib/admin-api";
import { formatPeso } from "@/lib/admin-stats";
import { GOLD_GRADIENT } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { FormActions, FormField, ModalShell, inputClass } from "./form-bits";
import { CARD, ErrorBanner, PageHeader } from "./ui";

type Coupon = {
  id: string;
  code: string;
  description: string;
  type: "percent" | "fixed";
  value: number;
  minSpend: number;
  expiresOn: string | null;
  usageLimit: number | null;
  usedCount: number;
  active: boolean;
  status: "active" | "inactive" | "expired" | "used_up";
};

const STATUS: Record<Coupon["status"], [string, string]> = {
  active: ["Active", "border-emerald-300/40 bg-emerald-400/10 text-emerald-200"],
  inactive: ["Off", "border-white/20 bg-white/5 text-white/60"],
  expired: ["Expired", "border-red-300/40 bg-red-400/10 text-red-200"],
  used_up: ["Fully used", "border-amber-300/40 bg-amber-400/10 text-amber-200"],
};

const BTN = "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50";

const discountLabel = (c: Pick<Coupon, "type" | "value">) =>
  c.type === "percent" ? `${c.value}% off` : `${formatPeso(c.value)} off`;

const formatDay = (d: string) =>
  new Date(`${d}T00:00:00+08:00`).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });

type Notice = { type: "success" | "error"; message: string } | null;

export function CouponsPage() {
  const [coupons, setCoupons] = React.useState<Coupon[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<Notice>(null);
  const [form, setForm] = React.useState<{ coupon?: Coupon } | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [confirmId, setConfirmId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setError(null);
    const r = await adminApi<{ coupons: Coupon[] }>("/api/admin/coupons");
    if (r.ok && r.data.coupons) setCoupons(r.data.coupons);
    else setError(r.data.message ?? "We couldn't load the coupons.");
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function run(id: string, call: () => ReturnType<typeof adminApi>, success: string) {
    if (busyId) return;
    setBusyId(id);
    const r = await call();
    setBusyId(null);
    setConfirmId(null);
    if (!r.ok) {
      setNotice({ type: "error", message: r.data.message ?? "Something went wrong. Please try again." });
      return;
    }
    setNotice({ type: "success", message: success });
    void load();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Coupons" subtitle="Discount codes shoppers can apply in their cart. Only admins can create them.">
        <div>
          <button
            type="button"
            onClick={() => setForm({})}
            className="min-h-10 rounded-xl px-5 text-sm font-bold text-black transition-transform hover:scale-[1.02]"
            style={{ backgroundImage: GOLD_GRADIENT }}
          >
            Add coupon
          </button>
        </div>
      </PageHeader>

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
      {error && <ErrorBanner message={error} onRetry={load} />}

      <section className={cn(CARD, "p-5 md:p-6")} aria-label="Coupons">
        {!coupons ? (
          <div className="space-y-2" aria-hidden>
            {[0, 1, 2].map((n) => (
              <div key={n} className="h-16 animate-pulse rounded-xl bg-white/5" />
            ))}
          </div>
        ) : coupons.length === 0 ? (
          <p className="px-2 py-10 text-center text-sm text-white/55">No coupons yet. Add your first one.</p>
        ) : (
          <ul className="divide-y divide-white/10">
            {coupons.map((c) => {
              const [label, tone] = STATUS[c.status];
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 py-4">
                  <div className="min-w-[14rem] flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-base font-bold tracking-wide text-[#f4d587]">{c.code}</p>
                      <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-semibold", tone)}>{label}</span>
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-white">{discountLabel(c)}</p>
                    {c.description && <p className="text-xs text-white/55">{c.description}</p>}
                  </div>

                  <div className="w-52 shrink-0 text-xs text-white/60">
                    <p>{c.minSpend > 0 ? `Min. spend ${formatPeso(c.minSpend)}` : "No minimum spend"}</p>
                    <p>{c.expiresOn ? `Valid until ${formatDay(c.expiresOn)}` : "No expiry"}</p>
                    <p>
                      Used {c.usedCount}
                      {c.usageLimit ? ` of ${c.usageLimit}` : " (no limit)"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setForm({ coupon: c })} className={cn(BTN, "border-white/25 text-white/85 hover:border-white/45")}>
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() =>
                        run(
                          c.id,
                          () => adminApi(`/api/admin/coupons/${c.id}`, { method: "PATCH", body: { active: !c.active } }),
                          c.active ? `${c.code} was turned off.` : `${c.code} was turned on.`,
                        )
                      }
                      className={cn(BTN, "border-white/25 text-white/85 hover:border-white/45")}
                    >
                      {c.active ? "Turn off" : "Turn on"}
                    </button>
                    {confirmId === c.id ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => run(c.id, () => adminApi(`/api/admin/coupons/${c.id}`, { method: "DELETE" }), `${c.code} was deleted.`)}
                          className={cn(BTN, "border-transparent bg-red-500/90 text-white hover:bg-red-500")}
                        >
                          Yes, delete
                        </button>
                        <button type="button" onClick={() => setConfirmId(null)} className={cn(BTN, "border-white/20 text-white/80 hover:border-white/40")}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setConfirmId(c.id)} className={cn(BTN, "border-red-300/40 text-red-200 hover:bg-red-400/10")}>
                        Delete
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {form && (
        <CouponForm
          coupon={form.coupon}
          onClose={() => setForm(null)}
          onSaved={(message) => {
            setForm(null);
            setNotice({ type: "success", message });
            void load();
          }}
        />
      )}
    </div>
  );
}

function CouponForm({
  coupon,
  onClose,
  onSaved,
}: {
  coupon?: Coupon;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const uid = React.useId();
  const editing = !!coupon;
  const [v, setV] = React.useState({
    code: coupon?.code ?? "",
    description: coupon?.description ?? "",
    type: coupon?.type ?? "percent",
    value: coupon ? String(coupon.value) : "",
    minSpend: coupon ? String(coupon.minSpend) : "0",
    expiresOn: coupon?.expiresOn ?? "",
    usageLimit: coupon?.usageLimit ? String(coupon.usageLimit) : "",
    active: coupon?.active ?? true,
  });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setV((p) => ({ ...p, [k]: e.target.value }));
    setErrors((p) => ({ ...p, [k]: "" }));
  };
  const id = (k: string) => `${uid}-${k}`;
  const attrs = (k: keyof typeof v) => ({
    id: id(k),
    "aria-invalid": errors[k] ? (true as const) : undefined,
    className: inputClass(errors[k]),
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;

    const code = v.code.trim().toUpperCase();
    const value = Number(v.value.replace(/,/g, ""));
    const minSpend = Number(v.minSpend.replace(/,/g, "") || "0");
    const usageLimit = v.usageLimit.trim() ? Number(v.usageLimit) : null;

    const found: Record<string, string> = {};
    if (!/^[A-Z0-9_-]{3,24}$/.test(code)) found.code = "Use 3 to 24 letters, numbers, - or _.";
    if (!v.value.trim() || !Number.isFinite(value) || value <= 0) found.value = "Enter a value more than 0.";
    else if (v.type === "percent" && value > 100) found.value = "A percentage can't be more than 100.";
    if (!Number.isFinite(minSpend) || minSpend < 0) found.minSpend = "Enter 0 or more.";
    if (usageLimit !== null && (!Number.isInteger(usageLimit) || usageLimit < 1)) found.usageLimit = "Use a whole number, 1 or more.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    setFormError("");
    const body = {
      code,
      description: v.description.trim(),
      type: v.type,
      value,
      minSpend,
      expiresOn: v.expiresOn || null,
      usageLimit,
      active: v.active,
    };
    const r = editing
      ? await adminApi(`/api/admin/coupons/${coupon.id}`, { method: "PATCH", body })
      : await adminApi("/api/admin/coupons", { method: "POST", body });
    setBusy(false);

  onSaved(editing ? `${code} was updated.` : `${code} was added.${v.active ? " Members are being emailed." : ""}`);
    if (r.data.errors) {
      setErrors(r.data.errors);
      if (Object.keys(r.data.errors).some((k) => k in v)) return;
    }
    setFormError(r.data.message ?? "We couldn't save the coupon. Please try again.");
  }

  return (
    <ModalShell title={editing ? "Edit coupon" : "Add coupon"} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormField id={id("code")} label="Code" error={errors.code} hint="Shoppers type this in their cart. Letters, numbers, - and _.">
          <input {...attrs("code")} value={v.code} onChange={(e) => set("code")({ ...e, target: { ...e.target, value: e.target.value.toUpperCase() } } as React.ChangeEvent<HTMLInputElement>)} maxLength={24} autoComplete="off" />
        </FormField>

        <FormField id={id("description")} label="Description" optional error={errors.description}>
          <input {...attrs("description")} value={v.description} onChange={set("description")} maxLength={200} autoComplete="off" />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id={id("type")} label="Discount type" error={errors.type}>
            <select {...attrs("type")} value={v.type} onChange={set("type")} className={cn(inputClass(errors.type), "[&>option]:bg-neutral-900")}>
              <option value="percent">Percentage (%)</option>
              <option value="fixed">Fixed amount (PHP)</option>
            </select>
          </FormField>
          <FormField id={id("value")} label={v.type === "percent" ? "Percent off" : "Amount off (PHP)"} error={errors.value}>
            <input {...attrs("value")} value={v.value} onChange={set("value")} inputMode="decimal" autoComplete="off" />
          </FormField>
          <FormField id={id("minSpend")} label="Minimum spend (PHP)" error={errors.minSpend} hint="0 means no minimum.">
            <input {...attrs("minSpend")} value={v.minSpend} onChange={set("minSpend")} inputMode="decimal" autoComplete="off" />
          </FormField>
          <FormField id={id("usageLimit")} label="Usage limit" optional error={errors.usageLimit} hint="Total uses across all orders.">
            <input {...attrs("usageLimit")} value={v.usageLimit} onChange={set("usageLimit")} inputMode="numeric" autoComplete="off" />
          </FormField>
        </div>

        <FormField id={id("expiresOn")} label="Valid until" optional error={errors.expiresOn} hint="Works through the end of this day (Philippine time).">
          <input {...attrs("expiresOn")} type="date" value={v.expiresOn} onChange={set("expiresOn")} />
        </FormField>

        <label className="flex cursor-pointer items-center gap-3 text-sm text-white/90">
          <input type="checkbox" checked={v.active} onChange={(e) => setV((p) => ({ ...p, active: e.target.checked }))} className="size-5 accent-[#efc673]" />
          Active
        </label>

        <div aria-live="polite" className="min-h-5">
          {formError && (
            <p role="alert" className="text-sm text-red-300">
              {formError}
            </p>
          )}
        </div>

        <FormActions busy={busy} submitLabel={editing ? "Save changes" : "Add coupon"} onCancel={onClose} gold={GOLD_GRADIENT} />
      </form>
    </ModalShell>
  );
}

export default CouponsPage;