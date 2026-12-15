import { useState } from "react";
import { Button } from "../ui/Button";
import { FileIcon, ImageIcon, WhatsAppIcon } from "../ui/icons";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { downloadInvoicePdf } from "../../lib/pdf";
import { downloadInvoiceImage } from "../../lib/invoiceImage";
import { customerWhatsAppUrl, prepareInvoiceImageForChat, shareInvoiceOnWhatsApp } from "../../lib/share";

/**
 * Share actions for one invoice. The invoice goes out as a picture by default,
 * with the PDF one tap away when it is needed.
 * `compact` renders icon-only buttons for table rows.
 */
export function ShareActions({ invoice, settings, compact = false, className = "" }) {
  const toast = useToast();
  // "image" | "pdf" | "whatsapp" | "whatsapp-pdf" | "direct" | null
  const [busy, setBusy] = useState(null);
  // How the picture was got ready for the customer's chat: "copied" | "downloaded" | null (dialog closed)
  const [direct, setDirect] = useState(null);
  const chatUrl = customerWhatsAppUrl(invoice, settings);
  const customerName = invoice.customer?.name || "the customer";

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

  // Opens the customer's own WhatsApp chat (their number on the invoice) with the picture ready to paste.
  const handleDirect = () =>
    run("direct", async () => {
      try {
        setDirect(await prepareInvoiceImageForChat(invoice, settings));
      } catch (error) {
        console.error(error);
        toast.error("Could not create the picture. Please try again.");
      }
    });

  const directDialog = (
    <SendToCustomerDialog
      open={direct !== null}
      onClose={() => setDirect(null)}
      mode={direct}
      url={chatUrl}
      name={customerName}
      phone={invoice.customer?.phone}
    />
  );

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
          onClick={chatUrl ? handleDirect : () => handleWhatsApp("image")}
          loading={busy === "whatsapp" || busy === "direct"}
          aria-label={chatUrl ? `Send ${invoice.number} to ${customerName} on WhatsApp` : `Share ${invoice.number} on WhatsApp`}
          title={chatUrl ? `Send picture to ${customerName} on WhatsApp` : "Share picture on WhatsApp"}
          className="text-[#1f7a4d] hover:bg-paid-soft hover:text-[#1f7a4d]"
        >
          {busy !== "whatsapp" && busy !== "direct" && <WhatsAppIcon className="h-4 w-4" />}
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
        {directDialog}
      </div>
    );
  }

  return (
    <div className={["space-y-3", className].join(" ")}>
      {chatUrl && (
        <Button variant="whatsapp" className="w-full" onClick={handleDirect} loading={busy === "direct"}>
          {busy !== "direct" && <WhatsAppIcon className="h-4 w-4" />}
          <span className="truncate">Send to {customerName} on WhatsApp</span>
        </Button>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="secondary" onClick={handleImage} loading={busy === "image"}>
          {busy !== "image" && <ImageIcon className="h-4 w-4" />}
          Save as picture
        </Button>
        <Button
          variant={chatUrl ? "secondary" : "whatsapp"}
          onClick={() => handleWhatsApp("image")}
          loading={busy === "whatsapp"}
        >
          {busy !== "whatsapp" && <WhatsAppIcon className="h-4 w-4" />}
          {chatUrl ? "Share another way" : "Share on WhatsApp"}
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
      {directDialog}
    </div>
  );
}

/**
 * Second step of "Send to customer": the picture is copied (or downloaded), and this
 * dialog opens the customer's chat. Opening it from a fresh tap keeps phones from
 * blocking it as a pop-up.
 */
function SendToCustomerDialog({ open, onClose, mode, url, name, phone }) {
  const copied = mode === "copied";
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={copied ? "Picture copied" : "Picture saved"}
      description={`Next, open the chat with ${name}${phone ? ` (${phone})` : ""}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="inline-flex h-10 select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#1f7a4d] px-4 text-sm font-medium text-white shadow-card transition hover:bg-[#186a41] active:scale-[0.98]"
          >
            <WhatsAppIcon className="h-4 w-4" />
            Open WhatsApp chat
          </a>
        </>
      }
    >
      <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted">
        <li>Tap Open WhatsApp chat. The message is already typed in.</li>
        {copied ? (
          <li>
            In the chat, press and hold the message box and tap <span className="font-medium text-ink">Paste</span> to add
            the invoice picture. On a computer, press Ctrl+V.
          </li>
        ) : (
          <li>
            Tap the attach button in the chat and pick the invoice picture from your downloads or gallery.
          </li>
        )}
        <li>Tap Send.</li>
      </ol>
    </Modal>
  );
}
