import { invoicePdfBlob, downloadBlob, invoiceFileName } from "./pdf";
import { invoiceImageBlob } from "./invoiceImage";
import { summarizeInvoice } from "./invoice";
import { formatDate, formatMoney, toWhatsAppNumber } from "./format";

/** Friendly message sent along with the invoice. */
export function buildWhatsAppMessage(invoice, settings) {
  const summary = summarizeInvoice(invoice);
  const greeting = invoice.customer?.name ? `Hello ${invoice.customer.name},` : "Hello,";
  const lines = [
    greeting,
    `Please find invoice ${invoice.number} dated ${formatDate(invoice.date)} from ${settings.businessName || "Honey Cakes"}.`,
    "",
    `Total: ${formatMoney(summary.total)}`,
  ];
  if (summary.paid > 0) lines.push(`Paid: ${formatMoney(summary.paid)}`);
  if (summary.balance > 0) lines.push(`Balance due: ${formatMoney(summary.balance)}`);
  if (settings.upiId && summary.balance > 0) lines.push(`UPI: ${settings.upiId}`);
  lines.push("", "Thank you!");
  return lines.join("\n");
}

/**
 * Shares the invoice through WhatsApp, as a picture (default) or as a PDF.
 *
 * - On phones and browsers that support file sharing, the native share sheet opens
 *   with the file attached, so the user just picks WhatsApp and the customer.
 * - Elsewhere (desktop), the file is downloaded and a WhatsApp chat opens with the
 *   message filled in. The user attaches the downloaded file.
 *
 * Returns "shared" | "cancelled" | "opened".
 */
export async function shareInvoiceOnWhatsApp(invoice, settings, format = "image") {
  const text = buildWhatsAppMessage(invoice, settings);
  const isImage = format === "image";
  const blob = isImage ? await invoiceImageBlob(invoice, settings) : await invoicePdfBlob(invoice, settings);
  const file = new File([blob], invoiceFileName(invoice, isImage ? "png" : "pdf"), {
    type: isImage ? "image/png" : "application/pdf",
  });

  if (typeof navigator !== "undefined" && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text, title: `Invoice ${invoice.number}` });
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
      // Fall through to the download flow if the share sheet fails.
    }
  }

  downloadBlob(blob, file.name);
  const number = toWhatsAppNumber(invoice.customer?.phone);
  const base = number ? `https://wa.me/${number}` : "https://wa.me/";
  window.open(`${base}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  return "opened";
}

/**
 * Link that opens a WhatsApp chat with the invoice's customer, with the message
 * filled in. Works for numbers that are not saved as contacts. Returns "" when the
 * invoice has no customer phone number.
 */
export function customerWhatsAppUrl(invoice, settings) {
  const number = toWhatsAppNumber(invoice.customer?.phone);
  if (!number) return "";
  return `https://wa.me/${number}?text=${encodeURIComponent(buildWhatsAppMessage(invoice, settings))}`;
}

function canCopyImages() {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.clipboard?.write &&
    typeof window !== "undefined" &&
    typeof window.ClipboardItem === "function" &&
    (typeof window.ClipboardItem.supports !== "function" || window.ClipboardItem.supports("image/png"))
  );
}

/**
 * Gets the invoice picture ready to send to the customer's own WhatsApp chat.
 *
 * WhatsApp has no free way for a web app to attach a file to a chat with a chosen
 * number: wa.me links open the right chat but carry only text, and the share sheet
 * attaches the file but makes the user pick the contact. So the picture is copied
 * to the clipboard, to paste into the chat that the wa.me link opens. Where copying
 * pictures isn't allowed, the picture is downloaded instead, to attach by hand.
 *
 * Call this straight from a tap: Safari only allows the copy while the tap is fresh,
 * which is why the picture is handed to the clipboard as a promise.
 *
 * Returns "copied" | "downloaded".
 */
export async function prepareInvoiceImageForChat(invoice, settings) {
  const blobPromise = invoiceImageBlob(invoice, settings);
  if (canCopyImages()) {
    try {
      await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blobPromise })]);
      return "copied";
    } catch {
      // Some browsers only take a finished picture; try once more with it.
      try {
        const blob = await blobPromise;
        await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
        return "copied";
      } catch {
        // Fall back to downloading below.
      }
    }
  }
  const blob = await blobPromise;
  downloadBlob(blob, invoiceFileName(invoice, "png"));
  return "downloaded";
}
