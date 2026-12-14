import { round2 } from "./format";

export const PAYMENT_STATUS = {
  PAID: "paid",
  PARTIAL: "partial",
  UNPAID: "unpaid",
};

export const PAYMENT_STATUS_LABEL = {
  paid: "Paid",
  partial: "Partially paid",
  unpaid: "Unpaid",
};

/** Total for a single line item: unit price × quantity. */
export function lineTotal(item) {
  return round2(Number(item.unitPrice) * Number(item.quantity));
}

/** Sum of all line items. */
export function subtotalOf(items = []) {
  return round2(items.reduce((sum, item) => sum + lineTotal(item), 0));
}

/** Sum of all recorded payments on an invoice. */
export function amountPaidOf(payments = []) {
  return round2(payments.reduce((sum, p) => sum + Number(p.amount || 0), 0));
}

/** Derives the payment status from the total and the amount received. */
export function paymentStatusOf(total, paid) {
  const balance = round2(total - paid);
  if (total <= 0) return PAYMENT_STATUS.UNPAID; // an empty invoice is not "paid"
  if (balance <= 0) return PAYMENT_STATUS.PAID;
  if (paid > 0) return PAYMENT_STATUS.PARTIAL;
  return PAYMENT_STATUS.UNPAID;
}

/**
 * Full financial summary for an invoice. Computed on read so stored
 * invoices never drift out of sync with their items or payments.
 */
export function summarizeInvoice(invoice) {
  const subtotal = subtotalOf(invoice.items);
  const total = subtotal;
  const paid = amountPaidOf(invoice.payments);
  const balance = round2(Math.max(total - paid, 0));
  return {
    subtotal,
    total,
    paid,
    balance,
    status: paymentStatusOf(total, paid),
  };
}

/**
 * Next invoice number for the given prefix and year, e.g. HC-2026-0007.
 * Looks at existing numbers so a number is never reused, even after deletions
 * of other invoices.
 */
export function nextInvoiceNumber(invoices, prefix, year) {
  const pattern = new RegExp(`^${escapeRegExp(prefix)}-${year}-(\\d+)$`);
  let max = 0;
  for (const invoice of invoices) {
    const match = pattern.exec(invoice.number || "");
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}-${year}-${String(max + 1).padStart(4, "0")}`;
}

/** Make a short, stable-looking id for new records. */
export function createId(prefix = "id") {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
