import { useState } from "react";
import { Button } from "../ui/Button";
import { FileIcon, ImageIcon, WhatsAppIcon } from "../ui/icons";
import { useToast } from "../ui/Toast";
import { downloadInvoicePdf } from "../../lib/pdf";
import { downloadInvoiceImage } from "../../lib/invoiceImage";
import { shareInvoiceOnWhatsApp } from "../../lib/share";

/**
 * Share actions for one invoice. The invoice goes out as a picture by default,
 * with the PDF one tap away when it is needed.
 * `compact` renders icon-only buttons for table rows.
 */
export function ShareActions({ invoice, settings, compact = false, className = "" }) {
  const toast = useToast();
  // "image" | "pdf" | "whatsapp" | "whatsapp-pdf" | null
  const [busy, setBusy] = useState(null);

  async function run(kind, action) {
    setBusy(kind);
    try {
      await action();
    } finally {
      setBusy(null);
    }
  }

  const handleImage = () =>
    run("image", async () => {
      try {
        await downloadInvoiceImage(invoice, settings);
        toast.success(`Invoice ${invoice.number} saved as a picture.`);
      } catch (error) {
        console.error(error);
        toast.error("Could not create the picture. Please try again.");
      }
    });

  const handlePdf = () =>
    run("pdf", async () => {
      try {
        await downloadInvoicePdf(invoice, settings);
        toast.success(`Invoice ${invoice.number} downloaded as a PDF.`);
      } catch (error) {
        console.error(error);
        toast.error("Could not create the PDF. Please try again.");
      }
    });

  const handleWhatsApp = (format) =>
    run(format === "pdf" ? "whatsapp-pdf" : "whatsapp", async () => {
      const label = format === "pdf" ? "PDF" : "picture";
      try {
        const result = await shareInvoiceOnWhatsApp(invoice, settings, format);
        if (result === "shared") toast.success("Invoice shared.");
        if (result === "opened") {
          toast.info(`The ${label} is downloaded and WhatsApp is open. Attach the ${label} in the chat to send it.`, {
            duration: 7000,
          });
        }
      } catch (error) {
        console.error(error);
        toast.error("Could not prepare the invoice for WhatsApp.");
      }
    });

  if (compact) {
    return (
      <div className={["flex items-center justify-end gap-1", className].join(" ")}>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleImage}
          loading={busy === "image"}
          aria-label={`Save ${invoice.number} as a picture`}
          title="Save as picture"
        >
          {busy !== "image" && <ImageIcon className="h-4 w-4" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => handleWhatsApp("image")}
          loading={busy === "whatsapp"}
          aria-label={`Share ${invoice.number} on WhatsApp`}
          title="Share picture on WhatsApp"
          className="text-[#1f7a4d] hover:bg-paid-soft hover:text-[#1f7a4d]"
        >
          {busy !== "whatsapp" && <WhatsAppIcon className="h-4 w-4" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={handlePdf}
          loading={busy === "pdf"}
          aria-label={`Download PDF for ${invoice.number}`}
          title="Download PDF"
        >
          {busy !== "pdf" && <FileIcon className="h-4 w-4" />}
        </Button>
      </div>
    );
  }

  return (
    <div className={["space-y-3", className].join(" ")}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="secondary" onClick={handleImage} loading={busy === "image"}>
          {busy !== "image" && <ImageIcon className="h-4 w-4" />}
          Save as picture
        </Button>
        <Button variant="whatsapp" onClick={() => handleWhatsApp("image")} loading={busy === "whatsapp"}>
          {busy !== "whatsapp" && <WhatsAppIcon className="h-4 w-4" />}
          Share on WhatsApp
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1 text-[13px] text-muted">
        <span className="mr-1">Need a PDF?</span>
        <Button variant="ghost" size="sm" onClick={handlePdf} loading={busy === "pdf"}>
          {busy !== "pdf" && <FileIcon className="h-4 w-4" />}
          Download PDF
        </Button>
        <Button variant="ghost" size="sm" onClick={() => handleWhatsApp("pdf")} loading={busy === "whatsapp-pdf"}>
          {busy !== "whatsapp-pdf" && <WhatsAppIcon className="h-4 w-4" />}
          Send PDF
        </Button>
      </div>
    </div>
  );
}
