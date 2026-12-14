import { Link } from "react-router-dom";
import { useMemo } from "react";
import { useStore } from "../store/StoreContext";
import { PageHeader, Card, EmptyState, StatusBadge } from "../components/ui/States";
import { Button } from "../components/ui/Button";
import { TrendIcon, WalletIcon, InvoiceIcon, ClockIcon, PlusIcon, ChevronRightIcon } from "../components/ui/icons";
import { formatMoney, formatDate } from "../lib/format";
import { summarizeInvoice } from "../lib/invoice";
import { sortInvoicesNewestFirst, totalsOf } from "../lib/query";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function StatCard({ label, value, hint, icon: Icon, tone = "default" }) {
  return (
    <Card className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        <span
          className={[
            "grid h-9 w-9 place-items-center rounded-xl",
            tone === "brand" ? "bg-brand-soft text-brand" : "bg-canvas text-ink",
          ].join(" ")}
        >
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <div>
        <p className={["tabular font-display text-[26px] leading-none sm:text-[30px]", tone === "brand" ? "text-brand" : "text-ink"].join(" ")}>
          {value}
        </p>
        {hint && <p className="mt-2 text-[13px] text-subtle">{hint}</p>}
      </div>
    </Card>
  );
}

export default function Dashboard() {
  const { invoices, customers, status } = useStore();

  const totals = useMemo(() => totalsOf(invoices), [invoices]);
  const recent = useMemo(() => sortInvoicesNewestFirst(invoices).slice(0, 6), [invoices]);
  const customerName = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);

  const totalInvoices = invoices.length;
  const paidShare = totalInvoices ? Math.round((totals.counts.paid / totalInvoices) * 100) : 0;

  return (
    <>
      <PageHeader
        eyebrow={greeting()}
        title="Dashboard"
        description="A quick view of sales, what is still to be collected, and your latest invoices."
        actions={
          <Link to="/invoices/new">
            <Button variant="brand" size="lg">
              <PlusIcon className="h-4 w-4" />
              New invoice
            </Button>
          </Link>
        }
      />

      <section aria-label="Key figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total sales" value={formatMoney(totals.sales)} hint={`Across ${totalInvoices} invoice${totalInvoices === 1 ? "" : "s"}`} icon={TrendIcon} />
        <StatCard label="Collected" value={formatMoney(totals.collected)} hint={`${paidShare}% of invoices fully paid`} icon={WalletIcon} />
        <StatCard
          label="Pending payments"
          value={formatMoney(totals.pending)}
          hint={totals.pending > 0 ? "Balance still to collect" : "Nothing outstanding"}
          icon={ClockIcon}
          tone={totals.pending > 0 ? "brand" : "default"}
        />
        <StatCard label="Invoices" value={String(totalInvoices)} hint={`${customers.length} customer${customers.length === 1 ? "" : "s"} saved`} icon={InvoiceIcon} />
      </section>

      <section className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
            <h2 className="font-display text-lg text-ink">Recent invoices</h2>
            <Link to="/invoices" className="inline-flex items-center gap-1 text-[13px] font-medium text-muted transition hover:text-ink">
              View all
              <ChevronRightIcon className="h-4 w-4" />
            </Link>
          </div>

          {status === "ready" && recent.length === 0 ? (
            <EmptyState
              icon={InvoiceIcon}
              title="No invoices yet"
              description="Create your first invoice to see sales and payments here."
              action={
                <Link to="/invoices/new">
                  <Button variant="brand">Create an invoice</Button>
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((invoice) => {
                const s = summarizeInvoice(invoice);
                const name = invoice.customer?.name || customerName.get(invoice.customerId) || "Unknown customer";
                return (
                  <li key={invoice.id}>
                    <Link
                      to={`/invoices/${invoice.id}`}
                      className="flex items-center gap-4 px-5 py-4 transition hover:bg-canvas/70 sm:px-6"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-ink">{name}</p>
                        <p className="mt-0.5 text-[12.5px] text-subtle">
                          <span className="tabular">{invoice.number}</span> · {formatDate(invoice.date)}
                        </p>
                      </div>
                      <div className="hidden sm:block">
                        <StatusBadge status={s.status} />
                      </div>
                      <div className="text-right">
                        <p className="tabular text-[14px] font-semibold text-ink">{formatMoney(s.total)}</p>
                        <div className="mt-1 sm:hidden">
                          <StatusBadge status={s.status} />
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="font-display text-lg text-ink">Payment status</h2>
          <p className="mt-1 text-[13px] text-muted">How your invoices are being settled.</p>

          <div className="mt-6 space-y-5">
            <StatusRow label="Paid in full" count={totals.counts.paid} total={totalInvoices} tone="paid" />
            <StatusRow label="Partially paid" count={totals.counts.partial} total={totalInvoices} tone="partial" />
            <StatusRow label="Unpaid" count={totals.counts.unpaid} total={totalInvoices} tone="unpaid" />
          </div>

          {totalInvoices === 0 && (
            <p className="mt-6 rounded-xl bg-canvas p-4 text-[13px] leading-relaxed text-muted">
              Your payment summary will appear here once you have created invoices.
            </p>
          )}
        </Card>
      </section>
    </>
  );
}

const BAR = {
  paid: "bg-paid",
  partial: "bg-partial",
  unpaid: "bg-due",
};

function StatusRow({ label, count, total, tone }) {
  const percent = total ? Math.round((count / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-[13px]">
        <span className="font-medium text-ink-soft">{label}</span>
        <span className="tabular text-muted">
          {count} <span className="text-subtle">· {percent}%</span>
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-canvas">
        <div className={["h-full rounded-full transition-[width] duration-500", BAR[tone]].join(" ")} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
