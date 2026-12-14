const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

/** Round to 2 decimal places, avoiding floating point drift (e.g. 0.1 + 0.2). */
export function round2(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** On-screen currency: ₹1,250.00 */
export function formatMoney(value) {
  return inrFormatter.format(round2(value));
}

/** Currency for PDFs. The bundled Roboto font includes ₹, so this matches the screen. */
export function formatMoneyPlain(value) {
  return formatMoney(value);
}

/** Plain number with thousands separators, no symbol: 1,250.00 */
export function formatNumber(value) {
  return numberFormatter.format(round2(value));
}

/** ISO date (yyyy-mm-dd) → "14 Dec 2026". */
export function formatDate(isoDate) {
  if (!isoDate) return "—";
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "—";
  return dateFormatter.format(d);
}

/** Today's date as yyyy-mm-dd in local time (safe for <input type="date">). */
export function todayISO() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

/** Plain text for a quantity: trims trailing zeros (2 → "2", 1.5 → "1.5"). */
export function formatQuantity(value) {
  const n = round2(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

/** Convert a 10-digit Indian mobile number into WhatsApp's international format (91XXXXXXXXXX). */
export function toWhatsAppNumber(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return digits;
}
