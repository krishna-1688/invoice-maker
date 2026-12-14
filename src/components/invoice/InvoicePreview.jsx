import { formatDate, formatMoney, formatNumber, formatQuantity } from "../../lib/format";
import { lineTotal, summarizeInvoice, PAYMENT_STATUS_LABEL } from "../../lib/invoice";
import { LogoMark } from "../ui/icons";

/**
 * On-screen version of the PDF layout. Black ink, one restrained red accent, white paper.
 */
export function InvoicePreview({ invoice, settings }) {
  const summary = summarizeInvoice(invoice);
  const customer = invoice.customer || {};

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card" aria-label={`Invoice ${invoice.number}`}>
      <div className="px-6 pb-8 pt-8 sm:px-10 sm:pt-10">
        {/* Header */}
        <header className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <LogoMark className="mt-1 h-10 w-10 shrink-0 text-ink" />
            <div>
              <p className="font-display text-[22px] leading-tight text-ink">{settings.businessName || "Honey Cakes"}</p>
              <div className="mt-1.5 space-y-0.5 text-[13px] leading-relaxed text-muted">
                {settings.address && <p>{settings.address}</p>}
                {settings.phone && <p>Phone: {settings.phone}</p>}
                {settings.email && <p>{settings.email}</p>}
              </div>
            </div>
          </div>
          <div className="sm:text-right">
            <p className="font-display text-[34px] leading-none tracking-[0.04em] text-ink">INVOICE</p>
            <dl className="mt-3 grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-[13px] sm:inline-grid">
              <dt className="text-left text-muted sm:text-right">Invoice no.</dt>
              <dd className="tabular font-semibold text-ink sm:text-right">{invoice.number}</dd>
              <dt className="text-left text-muted sm:text-right">Date</dt>
              <dd className="tabular font-semibold text-ink sm:text-right">{formatDate(invoice.date)}</dd>
            </dl>
          </div>
        </header>

        <div className="mt-8 flex items-center" aria-hidden="true">
          <span className="h-[3px] w-14 bg-brand" />
          <span className="h-px flex-1 bg-ink" />
        </div>

        {/* Parties */}
        <section className="mt-8 grid gap-8 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">Bill to</p>
            <p className="mt-2 font-semibold text-ink">{customer.name || "—"}</p>
            {customer.address && <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed text-ink-soft">{customer.address}</p>}
            {customer.phone && <p className="tabular mt-1 text-[14px] text-ink-soft">Phone: {customer.phone}</p>}
          </div>
          <div className="sm:text-right">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">Payment</p>
            <div className="mt-2 space-y-1 text-[14px] text-ink-soft">
              {settings.upiId && <p>UPI ID: {settings.upiId}</p>}
              <p>Status: {PAYMENT_STATUS_LABEL[summary.status]}</p>
            </div>
          </div>
        </section>

        {/* Items */}
        <section className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="bg-ink text-[11px] font-semibold uppercase tracking-[0.1em] text-white">
                <th className="w-12 rounded-l-lg px-4 py-3 font-semibold">#</th>
                <th className="px-4 py-3 font-semibold">Item</th>
                <th className="px-4 py-3 text-right font-semibold">Unit price</th>
                <th className="px-4 py-3 text-right font-semibold">Qty</th>
                <th className="rounded-r-lg px-4 py-3 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item, index) => (
                <tr key={item.id || index} className={["border-b border-line", index % 2 === 1 ? "bg-[#faf7f4]" : ""].join(" ")}>
                  <td className="px-4 py-3.5 text-muted">{index + 1}</td>
                  <td className="px-4 py-3.5 font-medium text-ink">{item.name}</td>
                  <td className="tabular px-4 py-3.5 text-right text-ink-soft">{formatNumber(item.unitPrice)}</td>
                  <td className="tabular px-4 py-3.5 text-right text-ink-soft">{formatQuantity(item.quantity)}</td>
                  <td className="tabular px-4 py-3.5 text-right font-semibold text-ink">{formatNumber(lineTotal(item))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Totals */}
        <section className="mt-6 flex justify-end">
          <dl className="w-full max-w-xs space-y-2.5 text-[14px]">
            <div className="flex justify-between text-muted">
              <dt>Subtotal</dt>
              <dd className="tabular text-ink-soft">{formatMoney(summary.subtotal)}</dd>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-ink px-4 py-3 text-white">
              <dt className="text-[12px] font-semibold uppercase tracking-[0.12em]">Total</dt>
              <dd className="tabular font-display text-lg">{formatMoney(summary.total)}</dd>
            </div>
            <div className="flex justify-between text-muted">
              <dt>Amount paid</dt>
              <dd className="tabular text-ink-soft">{formatMoney(summary.paid)}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-2.5">
              <dt className={["font-semibold", summary.balance > 0 ? "text-brand" : "text-ink"].join(" ")}>
                {summary.balance > 0 ? "Balance due" : "Balance"}
              </dt>
              <dd className={["tabular font-display text-lg", summary.balance > 0 ? "text-brand" : "text-ink"].join(" ")}>
                {formatMoney(summary.balance)}
              </dd>
            </div>
          </dl>
        </section>

        <footer className="mt-12 border-t border-line pt-5 text-center">
          <p className="text-[13px] text-muted">{settings.footerNote || "Thank you for your business!"}</p>
          <p className="mt-1 text-[11.5px] text-subtle">
            {[settings.businessName, settings.address].filter(Boolean).join("  ·  ")}
          </p>
        </footer>
      </div>
    </article>
  );
}
