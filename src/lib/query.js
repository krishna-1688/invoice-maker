import { summarizeInvoice } from "./invoice";

/** Newest first by invoice date, then by creation time. */
export function sortInvoicesNewestFirst(invoices) {
  return [...invoices].sort(
    (a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || "")
  );
}

/**
 * Filters invoices by free-text search, customer, payment status and date range.
 * `filters` = { query, customerId, status, from, to }; empty values are ignored.
 */
export function filterInvoices(invoices, filters) {
  const query = (filters.query || "").trim().toLowerCase();
  return invoices.filter((invoice) => {
    if (filters.customerId && invoice.customerId !== filters.customerId) return false;

    if (filters.status) {
      const { status } = summarizeInvoice(invoice);
      if (status !== filters.status) return false;
    }

    if (filters.from && invoice.date < filters.from) return false;
    if (filters.to && invoice.date > filters.to) return false;

    if (query) {
      const haystack = [invoice.number, invoice.customer?.name, invoice.customer?.phone, invoice.date]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

/** Totals across a set of invoices, used by the dashboard. */
export function totalsOf(invoices) {
  return invoices.reduce(
    (acc, invoice) => {
      const s = summarizeInvoice(invoice);
      acc.sales += s.total;
      acc.collected += s.paid;
      acc.pending += s.balance;
      acc.counts[s.status] += 1;
      return acc;
    },
    { sales: 0, collected: 0, pending: 0, counts: { paid: 0, partial: 0, unpaid: 0 } }
  );
}
