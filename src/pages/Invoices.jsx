import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useStore } from "../store/StoreContext";
import { PageHeader, Card, EmptyState, StatusBadge, Skeleton } from "../components/ui/States";
import { Button } from "../components/ui/Button";
import { Select } from "../components/ui/Field";
import { InvoiceIcon, PlusIcon, SearchIcon, ChevronRightIcon } from "../components/ui/icons";
import { ShareActions } from "../components/invoice/ShareActions";
import { formatMoney, formatDate } from "../lib/format";
import { summarizeInvoice, PAYMENT_STATUS_LABEL } from "../lib/invoice";
import { filterInvoices, sortInvoicesNewestFirst } from "../lib/query";

const INITIAL_FILTERS = { query: "", customerId: "", status: "", from: "", to: "" };

export default function Invoices() {
  const { invoices, customers, settings, status } = useStore();
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({
    ...INITIAL_FILTERS,
    status: searchParams.get("status") || "",
  }));

  const customerById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  const results = useMemo(
    () => sortInvoicesNewestFirst(filterInvoices(invoices, filters)),
    [invoices, filters]
  );

  const hasFilters = Object.entries(filters).some(([, value]) => value);
  const resultTotal = results.reduce((sum, inv) => sum + summarizeInvoice(inv).total, 0);

  function update(field, value) {
    setFilters((f) => ({ ...f, [field]: value }));
  }

  return (
    <>
      <PageHeader
        eyebrow="Records"
        title="Invoices"
        description="Search, filter and reopen every invoice. Update payments or share a PDF in one tap."
        actions={
          <Link to="/invoices/new">
            <Button variant="brand">
              <PlusIcon className="h-4 w-4" />
              New invoice
            </Button>
          </Link>
        }
      />

      {/* Filters */}
      <Card className="mb-5 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]">
          <label className="relative block">
            <span className="sr-only">Search invoices</span>
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
            <input
              type="search"
              value={filters.query}
              onChange={(e) => update("query", e.target.value)}
              placeholder="Search by invoice no., shop or phone"
              className="h-11 w-full rounded-xl border border-line-strong bg-surface pl-10 pr-3.5 text-[15px] placeholder:text-subtle focus:border-ink focus:outline-none focus:ring-4 focus:ring-ink/[0.06]"
            />
          </label>

          <Select aria-label="Filter by customer" value={filters.customerId} onChange={(e) => update("customerId", e.target.value)}>
            <option value="">All customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          <Select aria-label="Filter by payment status" value={filters.status} onChange={(e) => update("status", e.target.value)}>
            <option value="">All statuses</option>
            <option value="paid">{PAYMENT_STATUS_LABEL.paid}</option>
            <option value="partial">{PAYMENT_STATUS_LABEL.partial}</option>
            <option value="unpaid">{PAYMENT_STATUS_LABEL.unpaid}</option>
          </Select>

          <DateField label="From" value={filters.from} max={filters.to || undefined} onChange={(v) => update("from", v)} />
          <DateField label="To" value={filters.to} min={filters.from || undefined} onChange={(v) => update("to", v)} />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
          <p>
            {status === "ready" && (
              <>
                Showing <span className="font-medium text-ink">{results.length}</span> of {invoices.length} invoice
                {invoices.length === 1 ? "" : "s"}
                {results.length > 0 && (
                  <>
                    {" "}· total <span className="tabular font-medium text-ink">{formatMoney(resultTotal)}</span>
                  </>
                )}
              </>
            )}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => setFilters(INITIAL_FILTERS)}
              className="rounded-md px-2 py-1 font-medium text-ink underline-offset-4 hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {status === "loading" ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : invoices.length === 0 ? (
          <EmptyState
            icon={InvoiceIcon}
            title="No invoices yet"
            description="Your invoices will appear here. Create the first one for a shop to get started."
            action={
              <Link to="/invoices/new">
                <Button variant="brand">Create an invoice</Button>
              </Link>
            }
          />
        ) : results.length === 0 ? (
          <EmptyState
            icon={SearchIcon}
            title="No matching invoices"
            description="Try a different search term, customer, date range or status."
            action={
              <Button variant="secondary" onClick={() => setFilters(INITIAL_FILTERS)}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto xl:block">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-canvas/60 text-[12px] font-semibold uppercase tracking-[0.08em] text-subtle">
                    <th className="px-5 py-3.5 font-semibold">Invoice</th>
                    <th className="px-5 py-3.5 font-semibold">Date</th>
                    <th className="px-5 py-3.5 font-semibold">Customer</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Total</th>
                    <th className="px-5 py-3.5 text-right font-semibold">Balance</th>
                    <th className="px-5 py-3.5 font-semibold">Status</th>
                    <th className="px-5 py-3.5 text-right font-semibold">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {results.map((invoice) => {
                    const s = summarizeInvoice(invoice);
                    const name = invoice.customer?.name || customerById.get(invoice.customerId)?.name || "—";
                    return (
                      <tr key={invoice.id} className="group transition hover:bg-canvas/60">
                        <td className="px-5 py-4">
                          <Link to={`/invoices/${invoice.id}`} className="tabular whitespace-nowrap font-semibold text-ink underline-offset-4 hover:underline">
                            {invoice.number}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-muted">{formatDate(invoice.date)}</td>
                        <td className="px-5 py-4 text-ink-soft">
                          <span className="block max-w-[220px] truncate">{name}</span>
                        </td>
                        <td className="tabular px-5 py-4 text-right font-medium text-ink">{formatMoney(s.total)}</td>
                        <td className={["tabular px-5 py-4 text-right", s.balance > 0 ? "font-medium text-brand" : "text-muted"].join(" ")}>
                          {formatMoney(s.balance)}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={s.status} />
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-1">
                            <ShareActions invoice={invoice} settings={settings} compact />
                            <Link
                              to={`/invoices/${invoice.id}`}
                              aria-label={`Open ${invoice.number}`}
                              className="grid h-9 w-9 place-items-center rounded-lg text-muted transition hover:bg-canvas hover:text-ink"
                            >
                              <ChevronRightIcon className="h-4 w-4" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-line xl:hidden">
              {results.map((invoice) => {
                const s = summarizeInvoice(invoice);
                const name = invoice.customer?.name || customerById.get(invoice.customerId)?.name || "—";
                return (
                  <li key={invoice.id} className="px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <Link to={`/invoices/${invoice.id}`} className="min-w-0 flex-1">
                        <p className="tabular text-[13px] font-semibold text-ink">{invoice.number}</p>
                        <p className="mt-0.5 truncate text-[15px] text-ink-soft">{name}</p>
                        <p className="mt-0.5 text-[12.5px] text-subtle">{formatDate(invoice.date)}</p>
                      </Link>
                      <div className="text-right">
                        <p className="tabular text-[15px] font-semibold text-ink">{formatMoney(s.total)}</p>
                        <div className="mt-1.5 flex justify-end">
                          <StatusBadge status={s.status} />
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <p className={["tabular text-[13px]", s.balance > 0 ? "text-brand" : "text-muted"].join(" ")}>
                        {s.balance > 0 ? `Balance ${formatMoney(s.balance)}` : "Fully paid"}
                      </p>
                      <ShareActions invoice={invoice} settings={settings} compact />
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
    </>
  );
}

function DateField({ label, value, onChange, min, max }) {
  return (
    <label className="flex flex-col gap-0 text-[13px] text-muted">
      <span className="sr-only">{label} date</span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[12px] font-medium text-subtle">{label}</span>
        <input
          type="date"
          value={value}
          min={min}
          max={max}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 w-full rounded-xl border border-line-strong bg-surface pl-14 pr-3 text-[14px] text-ink focus:border-ink focus:outline-none focus:ring-4 focus:ring-ink/[0.06]"
        />
      </span>
    </label>
  );
}
