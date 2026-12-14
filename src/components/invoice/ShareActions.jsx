import { useState } from "react";
import { Button } from "../ui/Button";
import { DownloadIcon, WhatsAppIcon } from "../ui/icons";
import { useToast } from "../ui/Toast";
import { downloadInvoicePdf } from "../../lib/pdf";
import { shareInvoiceOnWhatsApp } from "../../lib/share";

/**
 * Download PDF and Share on WhatsApp actions for one invoice.
 * `compact` renders icon-only buttons for table rows.
 */
export function ShareActions({ invoice, settings, compact = false, className = "" }) {
  const toast = useToast();
  const [busy, setBusy] = useState(null); // "pdf" | "whatsapp" | null

  async function handleDownload() {
    setBusy("pdf");
    try {
      await downloadInvoicePdf(invoice, settings);
      toast.success(`Invoice ${invoice.number} downloaded.`);
    } catch (error) {
      console.error(error);
      toast.error("Could not create the PDF. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function handleWhatsApp() {
    setBusy("whatsapp");
    try {
      const result = await shareInvoiceOnWhatsApp(invoice, settings);
      if (result === "shared") toast.success("Invoice shared.");
      if (result === "opened") {
        toast.info("PDF downloaded and WhatsApp opened. Attach the PDF in the chat to send it.", { duration: 7000 });
      }
    } catch (error) {
      console.error(error);
      toast.error("Could not prepare the invoice for WhatsApp.");
    } finally {
      setBusy(null);
    }
  }

  if (compact) {
    return (
      <div className={["flex items-center justify-end gap-1", className].join(" ")}>
        <Button variant="ghost" size="icon" onClick={handleDownload} loading={busy === "pdf"} aria-label={`Download PDF for ${invoice.number}`} title="Download PDF">
          {busy !== "pdf" && <DownloadIcon className="h-4 w-4" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleWhatsApp}
          loading={busy === "whatsapp"}
          aria-label={`Share ${invoice.number} on WhatsApp`}
          title="Share on WhatsApp"
          className="text-[#1f7a4d] hover:bg-paid-soft hover:text-[#1f7a4d]"
        >
          {busy !== "whatsapp" && <WhatsAppIcon className="h-4 w-4" />}
        </Button>
      </div>
    );
  }

  return (
    <div className={["flex flex-col gap-2 sm:flex-row", className].join(" ")}>
      <Button variant="secondary" onClick={handleDownload} loading={busy === "pdf"}>
        {busy !== "pdf" && <DownloadIcon className="h-4 w-4" />}
        Download PDF
      </Button>
      <Button variant="whatsapp" onClick={handleWhatsApp} loading={busy === "whatsapp"}>
        {busy !== "whatsapp" && <WhatsAppIcon className="h-4 w-4" />}
        Share on WhatsApp
      </Button>
    </div>
  );
}
