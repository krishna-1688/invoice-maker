import { drawInvoice, invoiceFileName, downloadBlob } from "./pdf";

/*
 * Invoice as a picture (PNG).
 *
 * The PDF layout in pdf.js is drawn through a small set of jsPDF calls. CanvasDoc
 * below answers the same calls but paints onto a <canvas>, so the picture is the
 * same invoice as the PDF, without a second layout to keep in step.
 * Units are millimetres and font sizes are points, as in jsPDF.
 */

const PAGE_W_MM = 210;
const PAGE_H_MM = 297;
const PT_TO_MM = 25.4 / 72;
const LINE_HEIGHT_FACTOR = 1.15; // jsPDF's default
const TARGET_DPI = 200; // 1654 x 2339 px per A4 page: sharp on phones, small enough for WhatsApp
const MAX_CANVAS_PIXELS = 14_000_000; // stays under iPhone Safari's canvas limit for long invoices

// Separate family names for regular and bold, so no browser can pick the wrong weight.
const FONT_REGULAR = "HCInvoiceRoboto";
const FONT_BOLD = "HCInvoiceRobotoBold";
const FALLBACK = 'Roboto, "Helvetica Neue", Arial, sans-serif';
const FONT_FILES = [
  { url: "/fonts/Roboto-Regular.ttf", family: FONT_REGULAR, weight: "400" },
  { url: "/fonts/Roboto-Bold.ttf", family: FONT_BOLD, weight: "700" },
];

let fontsReady = null;

/** Loads the same Roboto files the PDF uses. Falls back to system fonts if they fail. */
function loadFonts() {
  if (!fontsReady) {
    fontsReady = (async () => {
      if (typeof FontFace === "undefined" || !document.fonts) return;
      await Promise.all(
        FONT_FILES.map(async ({ url, family, weight }) => {
          try {
            // The weight matches the one asked for in font(), so the bold file is never made bolder.
            const face = new FontFace(family, `url(${url})`, { weight, style: "normal" });
            await face.load();
            document.fonts.add(face);
          } catch (error) {
            console.warn("Invoice image: could not load font", url, error);
          }
        })
      );
    })();
  }
  return fontsReady;
}

const rgbCss = (rgb) => `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;

export class CanvasDoc {
  constructor() {
    this.pages = [[]];
    this.current = 0;
    this.state = {
      style: "normal",
      size: 16,
      charSpace: 0,
      textColor: [0, 0, 0],
      fillColor: [0, 0, 0],
      drawColor: [0, 0, 0],
      lineWidth: 0.2,
    };
    // Text is measured at 10 px per mm and scaled, so results do not depend on the output size.
    this.measureScale = 10;
    this.measureCtx = document.createElement("canvas").getContext("2d");
  }

  /* --- state, as jsPDF --- */
  setProperties() {}
  addFileToVFS() {}
  addFont() {}
  setFont(_family, style = "normal") {
    this.state.style = style === "bold" ? "bold" : "normal";
  }
  setFontSize(size) {
    this.state.size = size;
  }
  setCharSpace(space) {
    this.state.charSpace = space || 0;
  }
  setTextColor(r, g, b) {
    this.state.textColor = [r, g, b];
  }
  setFillColor(r, g, b) {
    this.state.fillColor = [r, g, b];
  }
  setDrawColor(r, g, b) {
    this.state.drawColor = [r, g, b];
  }
  setLineWidth(width) {
    this.state.lineWidth = width;
  }

  /* --- pages --- */
  addPage() {
    this.pages.push([]);
    this.current = this.pages.length - 1;
  }
  setPage(number) {
    this.current = Math.min(Math.max(number, 1), this.pages.length) - 1;
  }
  getNumberOfPages() {
    return this.pages.length;
  }

  /* --- measuring --- */
  font(style, sizePt, pxPerMm) {
    const bold = style === "bold";
    const family = bold ? FONT_BOLD : FONT_REGULAR;
    return `${bold ? 700 : 400} ${sizePt * PT_TO_MM * pxPerMm}px ${family}, ${FALLBACK}`;
  }
  /** Width of one line in mm, with the current font and letter spacing. */
  widthMm(line, style = this.state.style, size = this.state.size, charSpace = this.state.charSpace) {
    const ctx = this.measureCtx;
    ctx.font = this.font(style, size, this.measureScale);
    const chars = Array.from(line);
    return ctx.measureText(line).width / this.measureScale + charSpace * chars.length;
  }
  getTextWidth(line) {
    return this.widthMm(String(line));
  }
  /** Word wrap to a width in mm, like jsPDF's splitTextToSize. */
  splitTextToSize(value, maxWidth) {
    const out = [];
    for (const paragraph of String(value ?? "").split(/\r?\n/)) {
      const words = paragraph.split(/\s+/).filter(Boolean);
      if (!words.length) {
        out.push("");
        continue;
      }
      let line = "";
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (this.widthMm(candidate) <= maxWidth) {
          line = candidate;
          continue;
        }
        if (line) out.push(line);
        // A single word wider than the line is broken by characters.
        if (this.widthMm(word) > maxWidth) {
          let piece = "";
          for (const ch of Array.from(word)) {
            if (piece && this.widthMm(piece + ch) > maxWidth) {
              out.push(piece);
              piece = ch;
            } else {
              piece += ch;
            }
          }
          line = piece;
        } else {
          line = word;
        }
      }
      out.push(line);
    }
    return out;
  }

  /* --- drawing (recorded, painted in render) --- */
  record(op) {
    this.pages[this.current].push({ ...op, state: { ...this.state } });
  }
  text(value, x, y, options) {
    const lines = Array.isArray(value) ? value.map(String) : String(value ?? "").split(/\r?\n/);
    this.record({ kind: "text", lines, x, y, align: options?.align || "left" });
  }
  line(x1, y1, x2, y2) {
    this.record({ kind: "line", x1, y1, x2, y2 });
  }
  rect(x, y, w, h, style = "S") {
    this.record({ kind: "rect", x, y, w, h, style });
  }

  /** Paints every page, top to bottom, onto one canvas. */
  render() {
    const pageCount = this.pages.length;
    const maxPxPerMm = Math.sqrt(MAX_CANVAS_PIXELS / (PAGE_W_MM * PAGE_H_MM * pageCount));
    const k = Math.min(TARGET_DPI / 25.4, maxPxPerMm);
    const pageHeightPx = Math.round(PAGE_H_MM * k);

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(PAGE_W_MM * k);
    canvas.height = pageHeightPx * pageCount;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textBaseline = "alphabetic";

    this.pages.forEach((ops, index) => {
      ctx.save();
      ctx.translate(0, index * pageHeightPx);
      ctx.beginPath();
      ctx.rect(0, 0, canvas.width, pageHeightPx);
      ctx.clip();
      for (const op of ops) this.paint(ctx, op, k);
      ctx.restore();
    });
    return canvas;
  }

  paint(ctx, op, k) {
    const { state } = op;
    if (op.kind === "rect") {
      if (op.style.includes("F")) {
        ctx.fillStyle = rgbCss(state.fillColor);
        ctx.fillRect(op.x * k, op.y * k, op.w * k, op.h * k);
      }
      if (op.style.includes("S") || op.style === "D") {
        ctx.strokeStyle = rgbCss(state.drawColor);
        ctx.lineWidth = state.lineWidth * k;
        ctx.strokeRect(op.x * k, op.y * k, op.w * k, op.h * k);
      }
      return;
    }
    if (op.kind === "line") {
      ctx.strokeStyle = rgbCss(state.drawColor);
      ctx.lineWidth = state.lineWidth * k;
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.moveTo(op.x1 * k, op.y1 * k);
      ctx.lineTo(op.x2 * k, op.y2 * k);
      ctx.stroke();
      return;
    }
    if (op.kind === "text") {
      ctx.fillStyle = rgbCss(state.textColor);
      ctx.font = this.font(state.style, state.size, k);
      const lineHeight = state.size * LINE_HEIGHT_FACTOR * PT_TO_MM;
      op.lines.forEach((line, i) => {
        const width = this.widthMm(line, state.style, state.size, state.charSpace);
        let x = op.x;
        if (op.align === "right") x -= width;
        else if (op.align === "center") x -= width / 2;
        const y = (op.y + i * lineHeight) * k;
        if (!state.charSpace) {
          ctx.fillText(line, x * k, y);
          return;
        }
        // Letter-spaced labels are drawn one character at a time.
        let cursor = x * k;
        for (const ch of Array.from(line)) {
          ctx.fillText(ch, cursor, y);
          cursor += ctx.measureText(ch).width + state.charSpace * k;
        }
      });
    }
  }
}

/** The invoice as a PNG Blob, in the same layout as the PDF. */
export async function invoiceImageBlob(invoice, settings) {
  await loadFonts();
  const doc = new CanvasDoc();
  drawInvoice(doc, invoice, settings);
  const canvas = doc.render();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not create the invoice image.");
  return blob;
}

/** Saves the invoice picture, e.g. HC-2026-0001.png */
export async function downloadInvoiceImage(invoice, settings) {
  const blob = await invoiceImageBlob(invoice, settings);
  downloadBlob(blob, invoiceFileName(invoice, "png"));
}
