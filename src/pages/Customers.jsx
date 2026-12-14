import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store/StoreContext";
import { useToast } from "../components/ui/Toast";
import { PageHeader, Card, EmptyState, Skeleton } from "../components/ui/States";
import { Button } from "../components/ui/Button";
import { Input, Textarea } from "../components/ui/Field";
import { Modal, ConfirmDialog } from "../components/ui/Modal";
import { UsersIcon, PlusIcon, EditIcon, TrashIcon, InvoiceIcon } from "../components/ui/icons";
import { formatMoney } from "../lib/format";
import { summarizeInvoice } from "../lib/invoice";
import { validateCustomer, hasErrors } from "../lib/validation";

const EMPTY_FORM = { name: "", address: "", phone: "" };

export default function Customers() {
  const { customers, invoices, status, saveCustomer, deleteCustomer } = useStore();
  const toast = useToast();

  const [editing, setEditing] = useState(null); // null | "new" | customer
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Per-customer totals for the cards.
  const stats = useMemo(() => {
    const map = new Map();
    for (const invoice of invoices) {
      const s = summarizeInvoice(invoice);
      const entry = map.get(invoice.customerId) || { count: 0, total: 0, balance: 0 };
      entry.count += 1;
      entry.total += s.total;
      entry.balance += s.balance;
      map.set(invoice.customerId, entry);
    }
    return map;
  }, [invoices]);

  function openNew() {
    setForm(EMPTY_FORM);
    setErrors({});
    setEditing("new");
  }

  function openEdit(customer) {
    setForm({
      id: customer.id,
      name: customer.name,
      address: customer.address || "",
      phone: customer.phone || "",
      createdAt: customer.createdAt,
    });
    setErrors({});
    setEditing(customer);
  }

  function close() {
    if (!saving) setEditing(null);
  }

  async function handleSave(event) {
    event.preventDefault();
    const validation = validateCustomer(form);
    setErrors(validation);
    if (hasErrors(validation)) return;

    setSaving(true);
    try {
      await saveCustomer(form);
      toast.success(editing === "new" ? "Customer saved." : "Customer details updated.");
      setEditing(null);
    } catch (error) {
      toast.error(error.message || "Could not save the customer.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await deleteCustomer(toDelete.id);
      toast.success(`"${toDelete.name}" was removed.`);
      setToDelete(null);
    } catch (error) {
      toast.error(error.message || "Could not delete the customer.");
    } finally {
      setDeleting(false);
    }
  }

  const isNew = editing === "new";

  return (
    <>
      <PageHeader
        eyebrow="Shops"
        title="Customers"
        description="The shops you supply. Pick one from here when creating an invoice."
        actions={
          <Button variant="brand" onClick={openNew}>
            <PlusIcon className="h-4 w-4" />
            Add customer
          </Button>
        }
      />

      {status === "loading" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : customers.length === 0 ? (
        <Card>
          <EmptyState
            icon={UsersIcon}
            title="No customers yet"
            description="Save the shops you supply once, then select them in seconds on every invoice."
            action={<Button variant="brand" onClick={openNew}>Add a customer</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {customers.map((customer) => {
            const s = stats.get(customer.id) || { count: 0, total: 0, balance: 0 };
            return (
              <Card key={customer.id} className="flex flex-col p-5 sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-xl text-ink">{customer.name}</h2>
                    {customer.phone && <p className="tabular mt-1 text-sm text-muted">{customer.phone}</p>}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(customer)} aria-label={`Edit ${customer.name}`}>
                      <EditIcon className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => setToDelete(customer)} aria-label={`Delete ${customer.name}`} className="hover:text-brand">
                      <TrashIcon className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {customer.address && <p className="mt-3 text-sm leading-relaxed text-muted">{customer.address}</p>}

                <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-xl border border-line bg-canvas/50">
                  <MiniStat label="Invoices" value={String(s.count)} />
                  <MiniStat label="Billed" value={formatMoney(s.total)} />
                  <MiniStat label="Due" value={formatMoney(s.balance)} tone={s.balance > 0 ? "brand" : undefined} />
                </div>

                <div className="mt-auto pt-5">
                  <Link
                    to={`/invoices/new?customer=${encodeURIComponent(customer.id)}`}
                    className="inline-flex items-center gap-2 text-[13px] font-medium text-ink underline-offset-4 hover:underline"
                  >
                    <InvoiceIcon className="h-4 w-4" />
                    Create invoice for {customer.name.split(" ")[0]}
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={close}
        title={isNew ? "Add customer" : "Edit customer"}
        description="These details appear on every invoice sent to this shop."
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="customer-form" loading={saving}>
              {isNew ? "Save customer" : "Save changes"}
            </Button>
          </>
        }
      >
        <form id="customer-form" onSubmit={handleSave} noValidate className="grid gap-5">
          <Input
            label="Shop or customer name"
            required
            autoFocus
            placeholder="e.g. Sri Murugan Stores"
            value={form.name}
            error={errors.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Textarea
            label="Address"
            placeholder="Shop number, street, area"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
          <Input
            label="Phone number"
            type="tel"
            inputMode="tel"
            placeholder="98400 00000"
            value={form.phone}
            error={errors.phone}
            hint="Used to open WhatsApp directly with this shop."
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => !deleting && setToDelete(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Delete customer?"
        message={
          toDelete
            ? `"${toDelete.name}" will be removed from your saved customers. Existing invoices keep the details they were issued with.`
            : ""
        }
      />
    </>
  );
}

function MiniStat({ label, value, tone }) {
  return (
    <div className="px-3 py-3 text-center">
      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-subtle">{label}</p>
      <p className={["tabular mt-1 truncate text-[14px] font-semibold", tone === "brand" ? "text-brand" : "text-ink"].join(" ")}>
        {value}
      </p>
    </div>
  );
}
