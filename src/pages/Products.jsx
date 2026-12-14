import { useState } from "react";
import { useStore } from "../store/StoreContext";
import { useToast } from "../components/ui/Toast";
import { PageHeader, Card, EmptyState, Skeleton } from "../components/ui/States";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Field";
import { Modal, ConfirmDialog } from "../components/ui/Modal";
import { BoxIcon, PlusIcon, EditIcon, TrashIcon } from "../components/ui/icons";
import { formatMoney } from "../lib/format";
import { validateProduct, hasErrors } from "../lib/validation";

const EMPTY_FORM = { name: "", price: "" };

export default function Products() {
  const { products, status, saveProduct, deleteProduct } = useStore();
  const toast = useToast();

  const [editing, setEditing] = useState(null); // null | "new" | product
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const sorted = [...products].sort((a, b) => a.name.localeCompare(b.name));

  function openNew() {
    setForm(EMPTY_FORM);
    setErrors({});
    setEditing("new");
  }

  function openEdit(product) {
    setForm({ id: product.id, name: product.name, price: String(product.price), createdAt: product.createdAt });
    setErrors({});
    setEditing(product);
  }

  function close() {
    if (!saving) setEditing(null);
  }

  async function handleSave(event) {
    event.preventDefault();
    const validation = validateProduct(form);
    setErrors(validation);
    if (hasErrors(validation)) return;

    setSaving(true);
    try {
      await saveProduct(form);
      toast.success(editing === "new" ? "Product added." : "Product updated.");
      setEditing(null);
    } catch (error) {
      toast.error(error.message || "Could not save the product.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await deleteProduct(toDelete.id);
      toast.success(`"${toDelete.name}" was removed.`);
      setToDelete(null);
    } catch (error) {
      toast.error(error.message || "Could not delete the product.");
    } finally {
      setDeleting(false);
    }
  }

  const isNew = editing === "new";

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Products"
        description="Your baked products and their default selling prices. Prices can still be changed on each invoice."
        actions={
          <Button variant="brand" onClick={openNew}>
            <PlusIcon className="h-4 w-4" />
            Add product
          </Button>
        }
      />

      <Card className="overflow-hidden">
        {status === "loading" ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : sorted.length === 0 ? (
          <EmptyState
            icon={BoxIcon}
            title="No products yet"
            description="Add the products you bake so they can be picked quickly when you create an invoice."
            action={<Button variant="brand" onClick={openNew}>Add your first product</Button>}
          />
        ) : (
          <>
            {/* Desktop table */}
            <table className="hidden w-full text-left text-sm md:table">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-[12px] font-semibold uppercase tracking-[0.08em] text-subtle">
                  <th className="px-6 py-3.5 font-semibold">Product</th>
                  <th className="px-6 py-3.5 text-right font-semibold">Default price</th>
                  <th className="w-28 px-6 py-3.5 text-right font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sorted.map((product) => (
                  <tr key={product.id} className="transition hover:bg-canvas/60">
                    <td className="px-6 py-4 font-medium text-ink">{product.name}</td>
                    <td className="tabular px-6 py-4 text-right text-ink-soft">{formatMoney(product.price)}</td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(product)} aria-label={`Edit ${product.name}`}>
                          <EditIcon className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => setToDelete(product)} aria-label={`Delete ${product.name}`} className="hover:text-brand">
                          <TrashIcon className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Mobile list */}
            <ul className="divide-y divide-line md:hidden">
              {sorted.map((product) => (
                <li key={product.id} className="flex items-center gap-3 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">{product.name}</p>
                    <p className="tabular mt-0.5 text-sm text-muted">{formatMoney(product.price)}</p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => openEdit(product)} aria-label={`Edit ${product.name}`}>
                    <EditIcon className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => setToDelete(product)} aria-label={`Delete ${product.name}`} className="hover:text-brand">
                    <TrashIcon className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Modal
        open={Boolean(editing)}
        onClose={close}
        title={isNew ? "Add product" : "Edit product"}
        description="Set the name and the default price used on new invoices."
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="product-form" loading={saving}>
              {isNew ? "Add product" : "Save changes"}
            </Button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSave} noValidate className="grid gap-5">
          <Input
            label="Product name"
            required
            autoFocus
            placeholder="e.g. Honey Vanilla Cake"
            value={form.name}
            error={errors.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            maxLength={60}
          />
          <Input
            label="Default price (₹)"
            required
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={form.price}
            error={errors.price}
            hint="You can change the price for any single invoice."
            onChange={(e) => setForm({ ...form, price: e.target.value })}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => !deleting && setToDelete(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Delete product?"
        message={
          toDelete
            ? `"${toDelete.name}" will be removed from your product list. Invoices already created keep their original item details.`
            : ""
        }
      />
    </>
  );
}
