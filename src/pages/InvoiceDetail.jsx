import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useStore } from "../store/StoreContext";
import { useToast } from "../components/ui/Toast";
import { Card, EmptyState, PageSkeleton, StatusBadge } from "../components/ui/States";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Field";
import { Modal, ConfirmDialog } from "../components/ui/Modal";
import { ArrowLeftIcon, EditIcon, TrashIcon, WalletIcon, PlusIcon, InvoiceIcon } from "../components/ui/icons";
import { InvoicePreview } from "../components/invoice/InvoicePreview";
import { ShareActions } from "../components/invoice/ShareActions";
import { formatMoney, formatDate, todayISO } from "../lib/format";
import { summarizeInvoice } from "../lib/invoice";
import { validatePayment, hasErrors } from "../lib/validation";

export default function InvoiceDetail() {
  const { id } = useParams();
  const { invoices, status } = useStore();

  if (status === "loading") return <PageSkeleton />;

  const invoice = invoices.find((inv) => inv.id === id);
  if (!invoice) {
    return (
      <Card>
        <EmptyState
          icon={InvoiceIcon}
          title="Invoice not found"
          description="It may have been deleted. Go back to the invoice list to find what you need."
          action={
            <Link to="/invoices">
              <Button variant="secondary">
                <ArrowLeftIcon className="h-4 w-4" />
                Back to invoices
              </Button>
            </Link>
          }
        />
      </Card>
    );
  }

  return <InvoiceView key={invoice.id} invoice={invoice} />;
}

function InvoiceView({ invoice }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { settings, deleteInvoice, addPayment, removePayment } = useStore();
  const summary = useMemo(() => summarizeInvoice(invoice), [invoice]);

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentForm, setPaymentForm] = useState({ amount: "", date: todayISO(), note: "" });
  const [paymentErrors, setPaymentErrors] = useState({});
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentToRemove, setPaymentToRemove] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  function openPayment() {
    setPaymentForm({
      amount: summary.balance > 0 ? String(summary.balance) : "",
      date: todayISO(),
      note: "",
    });
    setPaymentErrors({});
    setPaymentOpen(true);
  }

  async function savePayment(event) {
    event.preventDefault();
    const errors = validatePayment(paymentForm, summary.balance);
    setPaymentErrors(errors);
    if (hasErrors(errors)) return;

    setSavingPayment(true);
    try {
      await addPayment(invoice.id, paymentForm);
      const remaining = Math.max(summary.balance - Number(paymentForm.amount), 0);
      toast.success(remaining > 0 ? "Payment recorded. Balance updated." : "Payment recorded. Invoice fully paid.");
      setPaymentOpen(false);
    } catch (error) {
      toast.error(error.message || "Could not record the payment.");
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleRemovePayment() {
    setSavingPayment(true);
    try {
      await removePayment(invoice.id, paymentToRemove.id);
      toast.success("Payment removed.");
      setPaymentToRemove(null);
    } catch (error) {
      toast.error(error.message || "Could not remove the payment.");
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleDeleteInvoice() {
    setDeleting(true);
    try {
      await deleteInvoice(invoice.id);
      toast.success(`Invoice ${invoice.number} deleted.`);
      navigate("/invoices", { replace: true });
    } catch (error) {
      toast.error(error.message || "Could not delete the invoice.");
      setDeleting(false);
    }
  }

  const statusTone = summary.status;

  return (
    <>
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/invoices"
            aria-label="Back to invoices"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line-strong bg-surface text-muted transition hover:text-ink"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand">Invoice</p>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="tabular font-display text-[26px] leading-tight text-ink sm:text-[30px]">{invoice.number}</h1>
              <StatusBadge status={statusTone} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/invoices/${invoice.id}/edit`}>
            <Button variant="secondary">
              <EditIcon className="h-4 w-4" />
              Edit
            </Button>
          </Link>
          <Button variant="ghost" className="hover:text-brand" onClick={() => setConfirmDelete(true)}>
            <TrashIcon className="h-4 w-4" />
            Delete
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Preview */}
        <div className="min-w-0">
          <InvoicePreview invoice={invoice} settings={settings} />
        </div>

        {/* Side panel */}
        <aside className="space-y-6 xl:sticky xl:top-8">
          <Card className="p-5 sm:p-6">
            <p className="text-[13px] font-medium text-muted">Balance due</p>
            <p className={["tabular mt-1 font-display text-[34px] leading-none", summary.balance > 0 ? "text-brand" : "text-ink"].join(" ")}>
              {formatMoney(summary.balance)}
            </p>
            <p className="mt-2 text-[13px] text-subtle">
              {summary.balance > 0
                ? `of ${formatMoney(summary.total)} total · ${formatMoney(summary.paid)} received`
                : `Settled in full · ${formatMoney(summary.total)}`}
            </p>

            <Button variant="primary" className="mt-6 w-full" size="lg" onClick={openPayment} disabled={summary.balance <= 0}>
              <WalletIcon className="h-4 w-4" />
              {summary.balance > 0 ? "Record payment" : "Fully paid"}
            </Button>
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-lg text-ink">Share</h2>
            <p className="mt-1 text-[13px] text-muted">Send the invoice to {invoice.customer?.name || "the customer"} as a picture.</p>
            <ShareActions invoice={invoice} settings={settings} className="mt-5" />
            {invoice.customer?.phone ? (
              <p className="mt-3 text-[12.5px] text-subtle">WhatsApp will open for {invoice.customer.phone}.</p>
            ) : (
              <p className="mt-3 text-[12.5px] text-subtle">Add a phone number to the customer to message them directly.</p>
            )}
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg text-ink">Payments</h2>
              <span className="text-[13px] text-muted">{invoice.payments?.length || 0} recorded</span>
            </div>

            {invoice.payments?.length ? (
              <ul className="mt-4 divide-y divide-line">
                {invoice.payments.map((payment) => (
                  <li key={payment.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="tabular text-[14px] font-semibold text-ink">{formatMoney(payment.amount)}</p>
                      <p className="mt-0.5 truncate text-[12.5px] text-subtle">
                        {formatDate(payment.date)}
                        {payment.note ? ` · ${payment.note}` : ""}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove payment of ${formatMoney(payment.amount)}`}
                      onClick={() => setPaymentToRemove(payment)}
                      className="hover:text-brand"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-line-strong px-4 py-6 text-center">
                <p className="text-sm text-muted">No payments recorded yet.</p>
              </div>
            )}

            {summary.balance > 0 && (
              <Button variant="secondary" size="sm" className="mt-4 w-full" onClick={openPayment}>
                <PlusIcon className="h-4 w-4" />
                Add a payment
              </Button>
            )}
          </Card>
        </aside>
      </div>

      {/* Record payment */}
      <Modal
        open={paymentOpen}
        onClose={() => !savingPayment && setPaymentOpen(false)}
        title="Record payment"
        description={`Balance due is ${formatMoney(summary.balance)}.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPaymentOpen(false)} disabled={savingPayment}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="payment-form" loading={savingPayment}>
              Save payment
            </Button>
          </>
        }
      >
        <form id="payment-form" onSubmit={savePayment} noValidate className="grid gap-5">
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPaymentForm((f) => ({ ...f, amount: String(summary.balance) }))}
            >
              Full balance
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPaymentForm((f) => ({ ...f, amount: String(Math.round(summary.balance / 2 * 100) / 100) }))}
            >
              Half balance
            </Button>
          </div>
          <Input
            label="Amount received (₹)"
            required
            autoFocus
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={paymentForm.amount}
            error={paymentErrors.amount}
            onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
          />
          <Input
            label="Date received"
            required
            type="date"
            value={paymentForm.date}
            error={paymentErrors.date}
            onChange={(e) => setPaymentForm({ ...paymentForm, date: e.target.value })}
          />
          <Input
            label="Note (optional)"
            placeholder="e.g. Cash, UPI, cheque no."
            maxLength={60}
            value={paymentForm.note}
            onChange={(e) => setPaymentForm({ ...paymentForm, note: e.target.value })}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(paymentToRemove)}
        onClose={() => !savingPayment && setPaymentToRemove(null)}
        onConfirm={handleRemovePayment}
        loading={savingPayment}
        title="Remove this payment?"
        message={
          paymentToRemove
            ? `${formatMoney(paymentToRemove.amount)} will be removed and the balance due on this invoice will increase by the same amount.`
            : ""
        }
        confirmLabel="Remove payment"
      />

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => !deleting && setConfirmDelete(false)}
        onConfirm={handleDeleteInvoice}
        loading={deleting}
        title={`Delete invoice ${invoice.number}?`}
        message="This permanently removes the invoice and its payment history. This cannot be undone."
      />
    </>
  );
}
