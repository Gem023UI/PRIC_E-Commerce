import nodemailer from "nodemailer";

import { env } from "../config/env";
import { User } from "../database/models/user.model";
import { manilaToday } from "../utils/dates";
import { logger } from "../utils/logger";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nl2br = (s: string) => esc(s).replace(/\r?\n/g, "<br>");
const peso = (n: number) =>
  `PHP ${n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** YYYY-MM-DD -> "December 4, 2026" (Philippine time). */
const day = (d: string) =>
  new Date(`${d}T00:00:00+08:00`).toLocaleDateString("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

/** Email clients need absolute image links. */
const absUrl = (u?: string | null) =>
  !u ? "" : /^https:\/\//.test(u) ? u : u.startsWith("/") ? `${env.FRONTEND_URL}${u}` : "";

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_PORT === 465,
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  pool: true,
  maxConnections: 3,
  maxMessages: 100,
});

/** Every customer account that can log in (verified, not deactivated). */
export async function memberEmails() {
  const rows = (await User.find({ role: "customer", status: "verified" })
    .select("email")
    .lean()) as unknown as { email: string }[];
  return [...new Set(rows.map((r) => r.email.trim().toLowerCase()).filter(Boolean))];
}

type Mail = { subject: string; text: string; html: string };
const CHUNK = 10;

async function broadcast(label: string, mail: Mail) {
  const recipients = await memberEmails();
  let sent = 0;
  let failed = 0;

  for (let i = 0; i < recipients.length; i += CHUNK) {
    const results = await Promise.allSettled(
      recipients.slice(i, i + CHUNK).map((to) =>
        transporter.sendMail({ from: env.MAIL_FROM, to, subject: mail.subject, text: mail.text, html: mail.html }),
      ),
    );
    for (const r of results) {
      if (r.status === "fulfilled") sent++;
      else failed++;
    }
  }
  logger.info({ label, recipients: recipients.length, sent, failed }, "Member email broadcast finished");
}

/** Builds the email and sends it in the background; never throws into the admin request. */
function dispatch(label: string, build: () => Mail) {
  try {
    void broadcast(label, build()).catch((err) =>
      logger.error({ err, label }, "Member email broadcast failed"),
    );
  } catch (err) {
    logger.error({ err, label }, "Could not build member email");
  }
}

/* ----------------------------------- layout ----------------------------------- */

const shell = (inner: string) => `
  <div style="background:#000;padding:32px 16px;font-family:Arial,sans-serif">
    <div style="max-width:560px;margin:0 auto;background:#111;border:1px solid #b9822a;border-radius:16px;padding:32px;color:#fff">
      <h1 style="margin:0 0 20px;color:#f4d587;letter-spacing:2px">PRIC</h1>
      ${inner}
      <p style="margin:28px 0 0;font-size:11px;line-height:1.5;color:#777">You're receiving this because you have a PRIC account.</p>
    </div>
  </div>`;

const button = (href: string, label: string) =>
  `<p style="margin:24px 0 0"><a href="${esc(href)}" style="display:inline-block;background:#f4d587;color:#000;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:8px">${esc(label)}</a></p>`;

const picture = (src: string, alt: string) =>
  src
    ? `<img src="${esc(src)}" alt="${esc(alt)}" width="496" style="display:block;width:100%;max-width:496px;height:auto;border-radius:12px;margin:0 0 16px" />`
    : "";

const heading = (s: string) => `<h2 style="margin:0 0 16px;color:#fff">${esc(s)}</h2>`;

/* ------------------------------- announcements ------------------------------- */

export function notifyNewAnnouncement(a: {
  title: string;
  description?: string | null;
  image?: string | null;
  startDate: string;
  endDate: string;
}) {
  dispatch("announcement", () => {
    const span = `${day(a.startDate)} to ${day(a.endDate)}`;
    return {
      subject: `New announcement: ${a.title}`,
      text: [a.title, a.description, `Runs ${span}`, env.FRONTEND_URL].filter(Boolean).join("\n\n"),
      html: shell(
        `${heading(a.title)}
         ${picture(absUrl(a.image), a.title)}
         ${a.description ? `<p style="margin:0 0 16px;line-height:1.6;color:#ddd">${nl2br(a.description)}</p>` : ""}
         <p style="margin:0;font-size:13px;color:#aaa">Runs ${esc(span)}</p>
         ${button(env.FRONTEND_URL, "Visit PRIC")}`,
      ),
    };
  });
}

/* ---------------------------------- products ---------------------------------- */

const affordableNote = (pct: number | null) =>
  pct ? `${pct}% more affordable than the DTI average for similar products` : "";

export function notifyNewProduct(
  p: { productId: number; name: string; description?: string | null; image?: string | null; price: number },
  percentCheaper: number | null,
) {
  dispatch("new-product", () => {
    const url = `${env.FRONTEND_URL}/products/${p.productId}`;
    const note = affordableNote(percentCheaper);
    return {
      subject: `New at PRIC: ${p.name}`,
      text: [`New product: ${p.name}`, p.description, peso(p.price), note, url].filter(Boolean).join("\n\n"),
      html: shell(
        `<p style="margin:0 0 6px;font-size:12px;letter-spacing:2px;color:#aaa">NEW PRODUCT</p>
         ${heading(p.name)}
         ${picture(absUrl(p.image), p.name)}
         ${p.description ? `<p style="margin:0 0 16px;line-height:1.6;color:#ddd">${nl2br(p.description)}</p>` : ""}
         <p style="margin:0;font-size:22px;font-weight:700;color:#f4d587">${esc(peso(p.price))}</p>
         ${note ? `<p style="margin:8px 0 0;font-size:13px;color:#8fe3b0">${esc(note)}</p>` : ""}
         ${button(url, "View products")}`,
      ),
    };
  });
}

export function notifyPriceDrop(
  p: { productId: number; name: string; image?: string | null; price: number },
  oldPrice: number,
  percentCheaper: number | null,
) {
  const pct = oldPrice > 0 ? Math.round(((oldPrice - p.price) / oldPrice) * 100) : 0;
  if (pct < 1) return;

  dispatch("price-drop", () => {
    const url = `${env.FRONTEND_URL}/products/${p.productId}`;
    const note = affordableNote(percentCheaper);
    return {
      subject: `${pct}% off ${p.name} at PRIC`,
      text: [
        `Price drop: ${p.name} is now ${pct}% off`,
        `Was ${peso(oldPrice)}, now ${peso(p.price)}`,
        note,
        url,
      ]
        .filter(Boolean)
        .join("\n\n"),
      html: shell(
        `<p style="margin:0 0 6px;font-size:12px;letter-spacing:2px;color:#aaa">PRICE DROP</p>
         ${heading(p.name)}
         ${picture(absUrl(p.image), p.name)}
         <p style="margin:0 0 12px"><span style="display:inline-block;background:#1f6f43;color:#fff;font-weight:700;padding:6px 14px;border-radius:999px">${pct}% OFF</span></p>
         <p style="margin:0;font-size:14px;color:#aaa">Was <span style="text-decoration:line-through">${esc(peso(oldPrice))}</span></p>
         <p style="margin:4px 0 0;font-size:24px;font-weight:700;color:#f4d587">Now ${esc(peso(p.price))}</p>
         ${note ? `<p style="margin:8px 0 0;font-size:13px;color:#8fe3b0">${esc(note)}</p>` : ""}
         ${button(url, "Shop now")}`,
      ),
    };
  });
}

/* ----------------------------------- coupons ----------------------------------- */

export function notifyNewCoupon(c: {
  code: string;
  description?: string | null;
  type: string;
  value: number;
  minSpend: number;
  expiresOn: string | null;
  usageLimit: number | null;
}) {
  dispatch("coupon", () => {
    const url = `${env.FRONTEND_URL}/cart`;
    const discount = c.type === "percent" ? `${c.value}% off` : `${peso(c.value)} off`;
    const available = `Available from ${day(manilaToday())} ${
      c.expiresOn ? `until ${day(c.expiresOn)}` : "with no expiry date"
    }`;
    const minimum = c.minSpend > 0 ? `Minimum spend ${peso(c.minSpend)}` : "No minimum spend";
    const limit = c.usageLimit ? `Limited to ${c.usageLimit} use${c.usageLimit === 1 ? "" : "s"} in total` : "";

    const row = (k: string, v: string) =>
      `<tr><td style="padding:6px 12px 6px 0;color:#aaa;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;color:#fff">${esc(v)}</td></tr>`;

    return {
      subject: `New coupon: ${c.code} (${discount})`,
      text: [
        `New coupon: ${c.code}`,
        c.description,
        `Discount: ${discount}`,
        minimum,
        available,
        limit,
        `Enter the code in your cart: ${url}`,
      ]
        .filter(Boolean)
        .join("\n"),
      html: shell(
        `<p style="margin:0 0 6px;font-size:12px;letter-spacing:2px;color:#aaa">NEW COUPON</p>
         <p style="margin:0 0 16px;text-align:center;font-size:30px;font-weight:700;letter-spacing:6px;color:#f4d587;border:2px dashed #b9822a;border-radius:12px;padding:16px">${esc(c.code)}</p>
         ${c.description ? `<p style="margin:0 0 16px;line-height:1.6;color:#ddd">${nl2br(c.description)}</p>` : ""}
         <table style="border-collapse:collapse;font-size:14px">
           ${row("Discount", discount)}
           ${row("Minimum spend", c.minSpend > 0 ? peso(c.minSpend) : "None")}
           ${row("Availability", available.replace("Available ", ""))}
           ${limit ? row("Limit", limit) : ""}
         </table>
         <p style="margin:16px 0 0;font-size:13px;color:#aaa">Enter the code in your cart before checking out.</p>
         ${button(url, "Go to cart")}`,
      ),
    };
  });
}