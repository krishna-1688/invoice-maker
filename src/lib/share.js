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
