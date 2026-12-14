import { useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useStore } from "../store/StoreContext";
import { useToast } from "../components/ui/Toast";
import { PageHeader, Card, EmptyState, StatusBadge, PageSkeleton } from "../components/ui/States";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Field";
import { PlusIcon, MinusIcon, TrashIcon, UsersIcon, BoxIcon, ArrowLeftIcon } from "../components/ui/icons";
import { formatMoney, round2, todayISO, formatQuantity } from "../lib/format";
import { nextInvoiceNumber, paymentStatusOf, amountPaidOf, createId, lineTotal } from "../lib/invoice";
import { validateInvoice, hasErrors, normaliseItems } from "../lib/validation";

let rowCounter = 0;
const newRowKey = () => `row-${Date.now().toString(36)}-${rowCounter++}`;

function draftFromInvoice(invoice) {
  return {
    customerId: invoice.customerId,
    date: invoice.date,
    amountPaid: "",
    items: invoice.items.map((item) => ({
      key: newRowKey(),
      id: item.id,
      productId: item.productId || null,
      name: item.name,
      unitPrice: String(item.unitPrice),
      quantity: String(item.quantity),
    })),
  };
}

/** Route entry: waits for data, then renders the editor for a new or existing invoice. */
export default function InvoiceForm() {
  const { id } = useParams();
  const { status, invoices } = useStore();

  if (status === "loading") return <PageSkeleton />;

  if (id) {
    const existing = invoices.find((inv) => inv.id === id);
    if (!existing) {
      return (
        <>
          <PageHeader title="Invoice not found" description="It may have been deleted." />
          <Card>
            <EmptyState
              icon={BoxIcon}
              title="We could not find that invoice"
              description="Go back to your invoice list and try again."
              action={
                <Link to="/invoices">
                  <Button variant="secondary">Back to invoices</Button>
                </Link>
              }
            />
          </Card>
        </>
      );
    }
    return <InvoiceEditor key={existing.id} existing={existing} />;
  }

  return <InvoiceEditor key="new" />;
}

function InvoiceEditor({ existing }) {
  const isEdit = Boolean(existing);
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const { customers, products, invoices, settings, saveInvoice } = useStore();

  const preselected = searchParams.get("customer");
  const [draft, setDraft] = useState(() =>
    isEdit
      ? draftFromInvoice(existing)
      : {
          customerId: customers.some((c) => c.id === preselected) ? preselected : "",
          date: todayISO(),
          amountPaid: "",
          items: [],
        }
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const invoiceNumber = useMemo(() => {
    if (isEdit) return existing.number;
    const year = (draft.date || todayISO()).slice(0, 4);
    return nextInvoiceNumber(invoices, settings.invoicePrefix || "HC", year);
  }, [isEdit, existing, invoices, settings.invoicePrefix, draft.date]);

  // Live figures for the summary.
  const lines = useMemo(
    () =>
      draft.items.map((item) => ({
        ...item,
        total: lineTotal({ unitPrice: Number(item.unitPrice) || 0, quantity: Number(item.quantity) || 0 }),
      })),
    [draft.items]
  );
  const subtotal = useMemo(() => round2(lines.reduce((sum, line) => sum + line.total, 0)), [lines]);
  const alreadyPaid = isEdit ? amountPaidOf(existing.payments) : 0;
  const paidNow = isEdit ? alreadyPaid : round2(Number(draft.amountPaid) || 0);
  const balance = round2(Math.max(subtotal - paidNow, 0));
  const previewStatus = paymentStatusOf(subtotal, paidNow);
  const selectedCustomer = customers.find((c) => c.id === draft.customerId);

  // --- Draft helpers ---------------------------------------------------------

  function setField(field, value) {
    setDraft((d) => ({ ...d, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  }

  function updateLine(key, patch) {
    setDraft((d) => ({ ...d, items: d.items.map((item) => (item.key === key ? { ...item, ...patch } : item)) }));
    setErrors((e) => ({ ...e, items: undefined, total: undefined, itemRows: undefined }));
  }

  function removeLine(key) {
    setDraft((d) => ({ ...d, items: d.items.filter((item) => item.key !== key) }));
  }

  function addProduct(product) {
    setDraft((d) => {
      const existingLine = d.items.find((item) => item.productId === product.id);
      if (existingLine) {
        return {
          ...d,
          items: d.items.map((item) =>
            item.key === existingLine.key
              ? { ...item, quantity: formatQuantity((Number(item.quantity) || 0) + 1) }
              : item
          ),
        };
      }
      return {
        ...d,
        items: [
          ...d.items,
          {
            key: newRowKey(),
            id: null,
            productId: product.id,
            name: product.name,
            unitPrice: String(product.price),
            quantity: "1",
          },
        ],
      };
    });
    setErrors((e) => ({ ...e, items: undefined }));
  }

  function addCustomLine() {
    setDraft((d) => ({
      ...d,
      items: [...d.items, { key: newRowKey(), id: null, productId: null, name: "", unitPrice: "", quantity: "1" }],
    }));
  }

  // --- Submit ----------------------------------------------------------------

  async function handleSubmit(event) {
    event.preventDefault();

    const validation = validateInvoice({
      ...draft,
      amountPaid: isEdit ? 0 : draft.amountPaid,
    });

    if (isEdit && subtotal < alreadyPaid) {
      validation.total = `The total cannot be less than the ${formatMoney(alreadyPaid)} already received.`;
    }

    setErrors(validation);
    if (hasErrors(validation)) {
      toast.error("Please check the highlighted fields.");
      const firstError = document.querySelector('[aria-invalid="true"]');
      firstError?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const customer = customers.find((c) => c.id === draft.customerId);
    const items = normaliseItems(draft.items).map((item, index) => ({
      id: draft.items[index].id || createId("line"),
      productId: item.productId || null,
      name: item.name.trim(),
      unitPrice: item.unitPrice,
      quantity: item.quantity,
    }));

    const payments = isEdit
      ? existing.payments || []
      : paidNow > 0
        ? [{ id: createId("pay"), amount: paidNow, date: draft.date, note: "Paid at invoice" }]
        : [];

    const record = {
      ...(isEdit ? { id: existing.id, createdAt: existing.createdAt } : {}),
      number: isEdit ? existing.number : nextInvoiceNumber(invoices, settings.invoicePrefix || "HC", draft.date.slice(0, 4)),
      date: draft.date,
      customerId: customer.id,
      customer: { name: customer.name, address: customer.address || "", phone: customer.phone || "" },
      items,
      payments,
    };

    setSaving(true);
    try {
      const saved = await saveInvoice(record);
      toast.success(isEdit ? `Invoice ${saved.number} updated.` : `Invoice ${saved.number} created.`);
      navigate(`/invoices/${saved.id}`, { replace: true });
    } catch (error) {
      toast.error(error.message || "Could not save the invoice. Please try again.");
      setSaving(false);
    }
  }

  // --- Render ----------------------------------------------------------------

  const saveLabel = isEdit ? "Save changes" : "Save invoice";
  const formId = "invoice-form";

  return (
    <>
      <PageHeader
        eyebrow={isEdit ? "Edit invoice" : "New invoice"}
        title={isEdit ? invoiceNumber : "Create invoice"}
        description={
          isEdit
            ? "Update the customer, items, prices or quantities. Payments are recorded from the invoice page."
            : "Select a shop, add products and confirm the prices. The total updates as you type."
        }
        actions={
          <Link to={isEdit ? `/invoices/${existing.id}` : "/invoices"}>
            <Button variant="ghost">
              <ArrowLeftIcon className="h-4 w-4" />
              Back
            </Button>
          </Link>
        }
      />

      <form id={formId} onSubmit={handleSubmit} noValidate className="grid items-start gap-6 pb-28 xl:grid-cols-[minmax(0,1fr)_360px] xl:pb-0">
        <div className="min-w-0 space-y-6">
          {/* 1. Customer */}
          <Card className="p-5 sm:p-6">
            <SectionTitle index="1" title="Bill to" hint={errors.customerId} />
            {customers.length === 0 ? (
              <EmptyState
                className="rounded-xl border border-dashed border-line-strong py-8"
                icon={UsersIcon}
                title="No customers saved"
                description="Save the shops you supply first, then come back to create the invoice."
                action={
                  <Link to="/customers">
                    <Button variant="secondary" size="sm">
                      <PlusIcon className="h-4 w-4" />
                      Add a customer
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div role="radiogroup" aria-label="Customer" className="grid gap-3 sm:grid-cols-2">
                {customers.map((customer) => {
                  const checked = draft.customerId === customer.id;
                  return (
                    <button
                      key={customer.id}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      onClick={() => setField("customerId", customer.id)}
                      className={[
                        "group flex items-start gap-3 rounded-xl border p-4 text-left transition",
                        checked
                          ? "border-ink bg-ink text-white shadow-card"
                          : "border-line-strong bg-surface hover:border-ink/40",
                      ].join(" ")}
                    >
                      <span
                        className={[
                          "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border transition",
                          checked ? "border-brand bg-brand" : "border-line-strong",
                        ].join(" ")}
                        aria-hidden="true"
                      >
                        {checked && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold">{customer.name}</span>
                        {customer.address && (
                          <span className={["mt-1 line-clamp-2 block text-[13px] leading-snug", checked ? "text-white/70" : "text-muted"].join(" ")}>
                            {customer.address}
                          </span>
                        )}
                        {customer.phone && (
                          <span className={["tabular mt-1 block text-[13px]", checked ? "text-white/70" : "text-subtle"].join(" ")}>
                            {customer.phone}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <Input
                label="Invoice date"
                type="date"
                required
                value={draft.date}
                error={errors.date}
                onChange={(e) => setField("date", e.target.value)}
              />
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-ink-soft">Invoice number</span>
                <div className="tabular flex h-11 items-center rounded-xl border border-line bg-canvas px-3.5 text-[15px] font-medium text-ink-soft">
                  {invoiceNumber}
                  {!isEdit && <span className="ml-auto text-[12px] font-normal text-subtle">auto</span>}
                </div>
              </div>
            </div>
          </Card>

          {/* 2. Items */}
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SectionTitle index="2" title="Items" hint={errors.items} inline />
              <Button variant="secondary" size="sm" onClick={addCustomLine}>
                <PlusIcon className="h-4 w-4" />
                Custom item
              </Button>
            </div>

            {products.length > 0 ? (
              <div className="mt-4">
                <p className="mb-2 text-[12px] font-medium uppercase tracking-[0.08em] text-subtle">Tap to add</p>
                <div className="flex flex-wrap gap-2">
                  {[...products]
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((product) => (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => addProduct(product)}
                        className="group inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface py-1.5 pl-3 pr-3.5 text-[13.5px] font-medium text-ink transition hover:border-ink hover:bg-ink hover:text-white active:scale-[0.97]"
                      >
                        <PlusIcon className="h-3.5 w-3.5 text-brand transition group-hover:text-white" />
                        {product.name}
                        <span className="tabular text-[12.5px] font-normal text-muted transition group-hover:text-white/70">
                          {formatMoney(product.price)}
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-canvas p-4 text-[13px] leading-relaxed text-muted">
                Add your products on the{" "}
                <Link to="/products" className="font-medium text-ink underline underline-offset-2">
                  Products page
                </Link>{" "}
                to add them here with one tap.
              </p>
            )}

            <div className="mt-6">
              {draft.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
                  <p className="font-display text-lg text-ink">No items yet</p>
                  <p className="mt-1 text-sm text-muted">Tap a product above, or add a custom item.</p>
                </div>
              ) : (
                <>
                  <div className="hidden grid-cols-[minmax(0,1fr)_130px_150px_120px_40px] gap-3 px-1 pb-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-subtle sm:grid">
                    <span>Product</span>
                    <span>Unit price</span>
                    <span>Quantity</span>
                    <span className="text-right">Amount</span>
                    <span />
                  </div>
                  <ul className="space-y-3 sm:space-y-2">
                    {lines.map((line, index) => (
                      <LineRow
                        key={line.key}
                        line={line}
                        rowError={errors.itemRows?.[index]}
                        onChange={(patch) => updateLine(line.key, patch)}
                        onRemove={() => removeLine(line.key)}
                      />
                    ))}
                  </ul>
                </>
              )}
            </div>
          </Card>
        </div>

        {/* Summary */}
        <aside className="xl:sticky xl:top-8">
          <SummaryCard
            isEdit={isEdit}
            subtotal={subtotal}
            itemCount={draft.items.length}
            paidNow={paidNow}
            alreadyPaid={alreadyPaid}
            balance={balance}
            status={previewStatus}
            amountPaid={draft.amountPaid}
            amountError={errors.amountPaid}
            totalError={errors.total}
            onAmountChange={(value) => setField("amountPaid", value)}
            onFillFull={() => setField("amountPaid", String(subtotal))}
            onClear={() => setField("amountPaid", "")}
            customerName={selectedCustomer?.name}
            saving={saving}
            saveLabel={saveLabel}
            formId={formId}
            onCancel={() => navigate(isEdit ? `/invoices/${existing.id}` : "/invoices")}
          />
        </aside>
      </form>

      {/* Mobile summary bar */}
      <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-surface/95 px-4 py-3 shadow-pop backdrop-blur lg:bottom-0 xl:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-subtle">Total</p>
            <p className="tabular font-display text-xl leading-tight text-ink">{formatMoney(subtotal)}</p>
            <p className={["tabular text-[12px]", balance > 0 ? "text-brand" : "text-muted"].join(" ")}>
              {balance > 0 ? `Balance ${formatMoney(balance)}` : subtotal > 0 ? "Fully paid" : "Add items to see the total"}
            </p>
          </div>
          <Button type="submit" form={formId} variant="brand" size="lg" loading={saving} className="min-w-36">
            {saveLabel}
          </Button>
        </div>
      </div>
    </>
  );
}

function SectionTitle({ index, title, hint, inline }) {
  return (
    <div className={inline ? "flex items-center gap-3" : ""}>
      <div className="flex items-center gap-3">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-[12px] font-semibold text-white">{index}</span>
        <h2 className="font-display text-lg text-ink">{title}</h2>
      </div>
      {hint && (
        <p className={["text-[13px] text-brand", inline ? "" : "mt-2"].join(" ")} role="alert">
          {hint}
        </p>
      )}
    </div>
  );
}

function LineRow({ line, rowError, onChange, onRemove }) {
  const inputBase =
    "h-11 w-full rounded-xl border bg-surface px-3 text-[15px] text-ink transition focus:border-ink focus:outline-none focus:ring-4 focus:ring-ink/[0.06]";
  const invalid = (flag) => (flag ? "border-brand" : "border-line-strong");

  const stepQty = (delta) => {
    const current = Number(line.quantity) || 0;
    const next = Math.max(1, round2(current + delta));
    onChange({ quantity: formatQuantity(next) });
  };

  return (
    <li className="rounded-xl border border-line bg-surface p-3 sm:grid sm:grid-cols-[minmax(0,1fr)_130px_150px_120px_40px] sm:items-start sm:gap-3 sm:border-0 sm:bg-transparent sm:p-0 sm:py-0">
      {/* Name */}
      <div className="min-w-0">
        <label className="sr-only" htmlFor={`name-${line.key}`}>
          Item name
        </label>
        <input
          id={`name-${line.key}`}
          type="text"
          value={line.name}
          placeholder="Item name"
          maxLength={60}
          aria-invalid={Boolean(rowError?.name) || undefined}
          onChange={(e) => onChange({ name: e.target.value })}
          className={[inputBase, invalid(rowError?.name), "font-medium"].join(" ")}
        />
      </div>

      {/* Unit price */}
      <div className="mt-3 sm:mt-0">
        <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.08em] text-subtle sm:sr-only">Unit price</span>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[15px] text-subtle">₹</span>
          <input
            aria-label={`Unit price for ${line.name || "item"}`}
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={line.unitPrice}
            aria-invalid={Boolean(rowError?.unitPrice) || undefined}
            onChange={(e) => onChange({ unitPrice: e.target.value })}
            className={[inputBase, invalid(rowError?.unitPrice), "tabular pl-7 text-right"].join(" ")}
          />
        </div>
      </div>

      {/* Quantity stepper */}
      <div className="mt-3 sm:mt-0">
        <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.08em] text-subtle sm:sr-only">Quantity</span>
        <div className={["flex h-11 items-center rounded-xl border bg-surface", invalid(rowError?.quantity)].join(" ")}>
          <button
            type="button"
            onClick={() => stepQty(-1)}
            aria-label="Decrease quantity"
            className="grid h-full w-11 shrink-0 place-items-center rounded-l-xl text-muted transition hover:bg-canvas hover:text-ink active:bg-line"
          >
            <MinusIcon className="h-4 w-4" />
          </button>
          <input
            aria-label={`Quantity for ${line.name || "item"}`}
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={line.quantity}
            aria-invalid={Boolean(rowError?.quantity) || undefined}
            onChange={(e) => onChange({ quantity: e.target.value })}
            className="tabular h-full min-w-0 flex-1 bg-transparent text-center text-[15px] text-ink focus:outline-none"
          />
          <button
            type="button"
            onClick={() => stepQty(1)}
            aria-label="Increase quantity"
            className="grid h-full w-11 shrink-0 place-items-center rounded-r-xl text-muted transition hover:bg-canvas hover:text-ink active:bg-line"
          >
            <PlusIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Amount + remove */}
      <div className="mt-3 flex items-center justify-between sm:mt-0 sm:contents">
        <div className="sm:flex sm:h-11 sm:items-center sm:justify-end">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-subtle sm:hidden">Amount</span>
          <span className="tabular text-[15px] font-semibold text-ink sm:text-right">{formatMoney(line.total)}</span>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${line.name || "item"}`}
          className="grid h-11 w-10 place-items-center rounded-lg text-subtle transition hover:bg-brand-soft hover:text-brand sm:h-11 sm:w-10"
        >
          <TrashIcon className="h-4 w-4" />
        </button>
      </div>

      {rowError && (
        <p className="mt-2 w-full text-[12.5px] text-brand sm:col-span-5" role="alert">
          {[rowError.name, rowError.unitPrice, rowError.quantity].filter(Boolean).join(" · ")}
        </p>
      )}
    </li>
  );
}

function SummaryCard({
  isEdit,
  subtotal,
  itemCount,
  paidNow,
  alreadyPaid,
  balance,
  status,
  amountPaid,
  amountError,
  totalError,
  onAmountChange,
  onFillFull,
  onClear,
  customerName,
  saving,
  saveLabel,
  formId,
  onCancel,
}) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg text-ink">Summary</h2>
        <StatusBadge status={status} />
      </div>
      <p className="mt-1 text-[13px] text-muted">{customerName ? `For ${customerName}` : "Select a customer to continue"}</p>

      <dl className="mt-6 space-y-3 text-[14px]">
        <div className="flex justify-between text-muted">
          <dt>Items</dt>
          <dd className="tabular text-ink-soft">{itemCount}</dd>
        </div>
        <div className="flex justify-between text-muted">
          <dt>Subtotal</dt>
          <dd className="tabular text-ink-soft">{formatMoney(subtotal)}</dd>
        </div>
      </dl>

      <div className="mt-4 rounded-xl bg-ink p-5 text-white">
        <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-white/60">Grand total</p>
        <p className="tabular mt-1 font-display text-[34px] leading-none">{formatMoney(subtotal)}</p>
      </div>

      {totalError && (
        <p className="mt-3 text-[13px] text-brand" role="alert">
          {totalError}
        </p>
      )}

      <div className="mt-6 space-y-3">
        {isEdit ? (
          <div className="flex justify-between text-[14px] text-muted">
            <span>Already received</span>
            <span className="tabular text-ink-soft">{formatMoney(alreadyPaid)}</span>
          </div>
        ) : (
          <div>
            <div className="flex items-end justify-between gap-2">
              <label htmlFor="amount-paid" className="text-[13px] font-medium text-ink-soft">
                Amount paid now
              </label>
              <div className="flex gap-1">
                <button type="button" onClick={onFillFull} className="rounded-md px-2 py-1 text-[12px] font-medium text-muted transition hover:bg-canvas hover:text-ink">
                  Full
                </button>
                <button type="button" onClick={onClear} className="rounded-md px-2 py-1 text-[12px] font-medium text-muted transition hover:bg-canvas hover:text-ink">
                  Unpaid
                </button>
              </div>
            </div>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] text-subtle">₹</span>
              <input
                id="amount-paid"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={amountPaid}
                aria-invalid={Boolean(amountError) || undefined}
                onChange={(e) => onAmountChange(e.target.value)}
                className={[
                  "tabular h-11 w-full rounded-xl border bg-surface pl-8 pr-3.5 text-right text-[15px] transition focus:border-ink focus:outline-none focus:ring-4 focus:ring-ink/[0.06]",
                  amountError ? "border-brand" : "border-line-strong",
                ].join(" ")}
              />
            </div>
            {amountError ? (
              <p className="mt-1.5 text-[12.5px] text-brand" role="alert">
                {amountError}
              </p>
            ) : (
              <p className="mt-1.5 text-[12.5px] text-subtle">Leave empty if nothing has been paid yet.</p>
            )}
          </div>
        )}

        <div className="flex items-center justify-between rounded-xl border border-line bg-canvas/60 px-4 py-3">
          <span className="text-[14px] font-medium text-ink-soft">Balance due</span>
          <span className={["tabular font-display text-xl", balance > 0 ? "text-brand" : "text-ink"].join(" ")}>
            {formatMoney(balance)}
          </span>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-2">
        <Button type="submit" form={formId} variant="brand" size="lg" loading={saving} className="w-full">
          {saveLabel}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={saving} className="w-full">
          Cancel
        </Button>
      </div>
    </Card>
  );
}
