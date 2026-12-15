import { formatDate, formatMoney, formatQuantity } from "./format";
import { summarizeInvoice, lineTotal, PAYMENT_STATUS_LABEL } from "./invoice";

/*
 * Professional A4 invoice in the Honey Cakes identity: black header band with
 * red diagonal stripes, a structured bill-to and details block, a black table
 * header with zebra rows, a totals stack ending in a balance bar, and a
 * signature area. Heading is INVOICE (no tax lines). Uses Roboto so the rupee
 * sign (₹) renders correctly.
 */

const FONT = "Roboto";
const FONT_FILES = {
  normal: { url: "/fonts/Roboto-Regular.ttf", vfs: "Roboto-Regular.ttf" },
  bold: { url: "/fonts/Roboto-Bold.ttf", vfs: "Roboto-Bold.ttf" },
};

const BLACK = [10, 10, 10];
const INK = [24, 24, 26];
const INK_SOFT = [70, 70, 74];
const MUTED = [120, 118, 114];
const RULE = [226, 221, 214];
const ZEBRA = [247, 245, 242];
const RED = [200, 16, 46];
const WHITE = [255, 255, 255];

const PAGE_W = 210;
const LEFT = 14;
const RIGHT = 196;
const HEADER_H = 60;
const TABLE_BOTTOM = 212; // rows must end above this on a page
const FOOTER_RULE_Y = 272;

// Items table columns.
const COL = { qtyCenter: 121, priceRight: 161, amountRight: RIGHT - 3, nameX: LEFT + 3 };

/* ---------- fonts (loaded once, then cached) ---------- */

const fontCache = new Map();

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function fontBase64(url) {
  if (!fontCache.has(url)) {
    const promise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Could not load font ${url}`);
        return res.arrayBuffer();
      })
      .then((buffer) => bytesToBase64(new Uint8Array(buffer)));
    fontCache.set(url, promise);
  }
  return fontCache.get(url);
}

async function registerFonts(doc) {
  for (const [style, file] of Object.entries(FONT_FILES)) {
    const data = await fontBase64(file.url);
    doc.addFileToVFS(file.vfs, data);
    doc.addFont(file.vfs, FONT, style);
  }
}

/* ---------- drawing helpers ---------- */

function color(doc, rgb, type = "text") {
  if (type === "fill") doc.setFillColor(...rgb);
  else if (type === "draw") doc.setDrawColor(...rgb);
  else doc.setTextColor(...rgb);
}

function text(doc, value, x, y, { size = 10, style = "normal", rgb = INK, align, spacing = 0 } = {}) {
  doc.setFont(FONT, style);
  doc.setFontSize(size);
  color(doc, rgb);
  doc.setCharSpace(spacing);
  doc.text(value, x, y, align ? { align } : undefined);
  doc.setCharSpace(0);
}

function hLine(doc, x1, x2, y, rgb = RULE, width = 0.25) {
  color(doc, rgb, "draw");
  doc.setLineWidth(width);
  doc.line(x1, y, x2, y);
}

/** Red diagonal stripes in the top corners of the header band. */
function drawHeaderStripes(doc) {
  color(doc, RED, "draw");
  doc.setLineWidth(0.24);
  const regions = [
    [0, 64],
    [150, PAGE_W],
  ];
  for (let c = 0; c <= PAGE_W + HEADER_H; c += 2.4) {
    // Lines y = c - x, clipped to each corner region inside the band.
    for (const [rx0, rx1] of regions) {
      const xa = Math.max(rx0, 0, c - HEADER_H);
      const xb = Math.min(rx1, PAGE_W, c);
      if (xa < xb) doc.line(xa, c - xa, xb, c - xb);
    }
  }
}

function drawHeader(doc, invoice, settings) {
  color(doc, BLACK, "fill");
  doc.rect(0, 0, PAGE_W, HEADER_H, "F");
  drawHeaderStripes(doc);

  // Business identity (top-left).
  text(doc, settings.businessName || "Honey Cakes", LEFT, 22, { size: 20, style: "bold", rgb: WHITE });
  let y = 30;
  const details = [settings.address, settings.phone && `Phone: ${settings.phone}`, settings.email].filter(Boolean);
  for (const line of details) {
    text(doc, line, LEFT, y, { size: 9.5, rgb: [235, 235, 235] });
    y += 5.2;
  }

  // Document title (top-right) with a short red underline.
  text(doc, "INVOICE", RIGHT, 30, { size: 30, style: "bold", rgb: WHITE, align: "right", spacing: 1 });
  color(doc, RED, "fill");
  doc.rect(RIGHT - 26, 35, 26, 1.2, "F");
}

/** Bill-to (left) and invoice details (right). Returns the y below the block. */
function drawParties(doc, invoice, settings, startY) {
  const customer = invoice.customer || {};

  // Bill to
  text(doc, "BILL TO", LEFT, startY, { size: 8, style: "bold", rgb: RED, spacing: 0.6 });
  text(doc, customer.name || "—", LEFT, startY + 7.5, { size: 13, style: "bold" });
  let y = startY + 13.5;
  if (customer.address) {
    doc.setFont(FONT, "normal");
    doc.setFontSize(9.5);
    const lines = doc.splitTextToSize(customer.address, 88);
    text(doc, lines, LEFT, y, { size: 9.5, rgb: INK_SOFT });
    y += lines.length * 4.8;
  }
  if (customer.phone) {
    text(doc, `Phone: ${customer.phone}`, LEFT, y, { size: 9.5, rgb: INK_SOFT });
    y += 4.8;
  }

  // Invoice details (right), as label / value rows.
  const labelX = 124;
  const rows = [
    ["Invoice no.", invoice.number],
    ["Invoice date", formatDate(invoice.date)],
    ["Payment status", PAYMENT_STATUS_LABEL[summarizeInvoice(invoice).status]],
  ];
  let ry = startY;
  rows.forEach(([label, value], index) => {
    text(doc, label, labelX, ry + 1, { size: 9, rgb: MUTED });
    text(doc, value, RIGHT, ry + 1, { size: 9.5, style: "bold", align: "right" });
    if (index < rows.length - 1) hLine(doc, labelX, RIGHT, ry + 4.5);
    ry += 8.5;
  });

  return Math.max(y, ry) + 6;
}

/** Black table header. Returns the y below it. */
function drawTableHeader(doc, y) {
  color(doc, BLACK, "fill");
  doc.rect(LEFT, y, RIGHT - LEFT, 9, "F");
  const baseline = y + 6.1;
  text(doc, "ITEM", COL.nameX, baseline, { size: 8, style: "bold", rgb: WHITE, spacing: 0.5 });
  text(doc, "QTY", COL.qtyCenter, baseline, { size: 8, style: "bold", rgb: WHITE, align: "center", spacing: 0.5 });
  text(doc, "PRICE", COL.priceRight, baseline, { size: 8, style: "bold", rgb: WHITE, align: "right", spacing: 0.5 });
  text(doc, "AMOUNT", COL.amountRight, baseline, { size: 8, style: "bold", rgb: WHITE, align: "right", spacing: 0.5 });
  return y + 9;
}

function drawFooter(doc, settings, pageNumber, pageCount) {
  hLine(doc, LEFT, RIGHT, FOOTER_RULE_Y, RULE);
  text(doc, settings.footerNote || "Thank you for your business!", PAGE_W / 2, FOOTER_RULE_Y + 7, {
    size: 10,
    style: "bold",
    rgb: INK,
    align: "center",
  });
  const address = [settings.businessName, settings.address, settings.phone && `Ph: ${settings.phone}`]
    .filter(Boolean)
    .join("  •  ");
  text(doc, address, PAGE_W / 2, FOOTER_RULE_Y + 12.5, { size: 8, rgb: MUTED, align: "center" });
  if (pageCount > 1) {
    text(doc, `Page ${pageNumber} of ${pageCount}`, RIGHT, FOOTER_RULE_Y + 12.5, { size: 8, rgb: MUTED, align: "right" });
  }
  color(doc, BLACK, "fill");
  doc.rect(0, 291, PAGE_W, 6, "F");
}

/** Signature block on the right, shown on the last page of totals. */
function drawSignature(doc, settings, y) {
  const x1 = 128;
  text(doc, `For ${settings.businessName || "Honey Cakes"}`, RIGHT, y, { size: 9.5, style: "bold", align: "right" });
  hLine(doc, x1, RIGHT, y + 17, MUTED, 0.3);
  text(doc, "Authorised signatory", RIGHT, y + 22, { size: 8.5, rgb: MUTED, align: "right" });
}

/* ---------- main builder ---------- */

/**
 * Builds the invoice PDF as a jsPDF document (A4, portrait).
 * jsPDF and the fonts are loaded on demand so the main bundle stays small.
 */
export async function buildInvoicePdf(invoice, settings) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  await registerFonts(doc);
  drawInvoice(doc, invoice, settings);
  return doc;
}

/**
 * Draws the whole invoice onto `doc`. `doc` is a jsPDF document for the PDF, or
 * the canvas stand-in from invoiceImage.js for the picture, so both always match.
 */
export function drawInvoice(doc, invoice, settings) {
  doc.setProperties({
    title: `Invoice ${invoice.number}`,
    subject: "Invoice",
    author: settings.businessName || "Honey Cakes",
    creator: settings.businessName || "Honey Cakes",
  });

  const summary = summarizeInvoice(invoice);
  drawHeader(doc, invoice, settings);

  let y = drawParties(doc, invoice, settings, HEADER_H + 14);
  y = drawTableHeader(doc, y + 4);

  invoice.items.forEach((item, index) => {
    // Measure with the font the name is drawn in (bold, 10pt), so long names wrap before the QTY column.
    doc.setFont(FONT, "bold");
    doc.setFontSize(10);
    const nameLines = doc.splitTextToSize(item.name || "—", COL.qtyCenter - 14 - 10);
    const height = Math.max(11, nameLines.length * 4.8 + 6);

    if (y + height > TABLE_BOTTOM) {
      doc.addPage();
      y = drawTableHeader(doc, 18);
    }

    if (index % 2 === 1) {
      color(doc, ZEBRA, "fill");
      doc.rect(LEFT, y, RIGHT - LEFT, height, "F");
    }
    hLine(doc, LEFT, RIGHT, y + height, RULE);

    const mid = y + height / 2 + 1.3;
    text(doc, nameLines, COL.nameX, nameLines.length > 1 ? y + 6.4 : mid, { size: 10, style: "bold" });
    text(doc, formatQuantity(item.quantity), COL.qtyCenter, mid, { size: 10, align: "center", rgb: INK_SOFT });
    text(doc, formatMoney(item.unitPrice), COL.priceRight, mid, { size: 10, align: "right", rgb: INK_SOFT });
    text(doc, formatMoney(lineTotal(item)), COL.amountRight, mid, { size: 10, style: "bold", align: "right" });
    y += height;
  });

  // Totals stack on the right; payment details on the left.
  let ty = y + 10;
  if (ty + 62 > 250) {
    doc.addPage();
    ty = 22;
  }
  const blockTop = ty;

  // Left: payment details and payments received.
  let ly = blockTop;
  if (settings.upiId) {
    text(doc, "PAYMENT DETAILS", LEFT, ly, { size: 8, style: "bold", rgb: RED, spacing: 0.6 });
    text(doc, "UPI ID", LEFT, ly + 7, { size: 9, rgb: MUTED });
    text(doc, settings.upiId, LEFT, ly + 12.5, { size: 10.5, style: "bold" });
    ly += 22;
  }
  if (invoice.payments?.length) {
    text(doc, "PAYMENTS RECEIVED", LEFT, ly, { size: 8, style: "bold", rgb: RED, spacing: 0.6 });
    ly += 6;
    for (const payment of invoice.payments) {
      text(doc, formatDate(payment.date) + (payment.note ? `  ·  ${payment.note}` : ""), LEFT, ly, {
        size: 9.5,
        rgb: INK_SOFT,
      });
      text(doc, formatMoney(payment.amount), 96, ly, { size: 9.5, style: "bold", align: "right" });
      hLine(doc, LEFT, 96, ly + 2.2);
      ly += 7;
    }
  }

  // Right: totals.
  const labelX = 124;
  const totals = [
    ["Subtotal", formatMoney(summary.subtotal)],
    ["Total", formatMoney(summary.total)],
    ["Paid", formatMoney(summary.paid)],
  ];
  let rowY = ty;
  for (const [label, value] of totals) {
    text(doc, label, labelX, rowY + 5.4, { size: 10, rgb: INK_SOFT });
    text(doc, value, RIGHT, rowY + 5.4, { size: 10, style: "bold", align: "right" });
    rowY += 8.5;
    hLine(doc, labelX, RIGHT, rowY);
  }

  // Balance bar.
  const due = summary.balance > 0;
  rowY += 4;
  color(doc, due ? BLACK : [22, 122, 77], "fill");
  doc.rect(labelX - 4, rowY, RIGHT - labelX + 4, 14, "F");
  text(doc, due ? "BALANCE DUE" : "PAID IN FULL", labelX, rowY + 9, { size: 10, style: "bold", rgb: WHITE, spacing: 0.4 });
  text(doc, formatMoney(summary.balance), RIGHT - 3, rowY + 9.2, { size: 13, style: "bold", rgb: WHITE, align: "right" });

  drawSignature(doc, settings, rowY + 22);

  // Footer on every page.
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    drawFooter(doc, settings, page, pageCount);
  }
}

/** Returns the invoice PDF as a Blob (used for WhatsApp / Web Share). */
export async function invoicePdfBlob(invoice, settings) {
  const doc = await buildInvoicePdf(invoice, settings);
  return doc.output("blob");
}

/** Filename used for downloads and shares, e.g. HC-2026-0001.pdf or HC-2026-0001.png */
export function invoiceFileName(invoice, extension = "pdf") {
  const safe = String(invoice.number || "invoice").replace(/[^\w-]+/g, "-");
  return `${safe}.${extension}`;
}

/** Saves a Blob to the user's downloads folder. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadInvoicePdf(invoice, settings) {
  const doc = await buildInvoicePdf(invoice, settings);
  doc.save(invoiceFileName(invoice));
}
