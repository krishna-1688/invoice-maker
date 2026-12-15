import { useRef, useState } from "react";
import { useStore } from "../store/StoreContext";
import { useToast } from "../components/ui/Toast";
import { PageHeader, Card, PageSkeleton } from "../components/ui/States";
import { Button } from "../components/ui/Button";
import { Input, Textarea } from "../components/ui/Field";
import { ConfirmDialog } from "../components/ui/Modal";
import { DownloadIcon } from "../components/ui/icons";
import { validateSettings, hasErrors } from "../lib/validation";
import { storage, passcode } from "../lib/storage";

export default function Settings() {
  const { settings, status, saveSettings, reload, products, customers, invoices, storage: usage } = useStore();
  if (status === "loading" || !settings) return <PageSkeleton />;
  return (
    <SettingsForm
      key="settings"
      initial={settings}
      onSave={saveSettings}
      reload={reload}
      data={{ products, customers, invoices, settings }}
      usage={usage}
    />
  );
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Shows how much of the free database plan is used, and warns well before it fills up. */
function StorageUsage({ usage }) {
  if (!usage) return null;
  const share = Math.min(1, usage.usedBytes / usage.limitBytes);
  const nearlyFull = usage.usedBytes >= usage.stopBytes * 0.8;
  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between text-[13px]">
        <span className="text-muted">Database space</span>
        <span className="text-ink">
          {formatSize(usage.usedBytes)} of {formatSize(usage.limitBytes)}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
        <div
          className={`h-full rounded-full ${nearlyFull ? "bg-brand" : "bg-ink"}`}
          style={{ width: `${Math.max(1, share * 100)}%` }}
        />
      </div>
      {nearlyFull ? (
        <p className="mt-2 text-[13px] leading-relaxed text-brand">
          Your database is nearly full. New invoices stop saving at {formatSize(usage.stopBytes)}. Download a backup, then
          delete old invoices to make room.
        </p>
      ) : null}
    </div>
  );
}

function SettingsForm({ initial, onSave, reload, data, usage }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [form, setForm] = useState({
    businessName: initial.businessName || "",
    address: initial.address || "",
    phone: initial.phone || "",
    email: initial.email || "",
    upiId: initial.upiId || "",
    invoicePrefix: initial.invoicePrefix || "",
    footerNote: initial.footerNote || "",
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [pendingImport, setPendingImport] = useState(null);
  const [importing, setImporting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const validation = validateSettings(form);
    setErrors(validation);
    if (hasErrors(validation)) {
      toast.error("Please fix the highlighted fields.");
      return;
    }
    setSaving(true);
    try {
      await onSave({ ...form, invoicePrefix: form.invoicePrefix.trim().toUpperCase() });
      toast.success("Business details saved. New invoices will use them.");
    } catch (error) {
      toast.error(error.message || "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }

  function exportBackup() {
    try {
      const raw = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), ...data }, null, 2);
      const blob = new Blob([raw], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `honey-cakes-backup-${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Backup downloaded. Keep it somewhere safe.");
    } catch {
      toast.error("Could not create the backup.");
    }
  }

  async function handleFileChosen(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!Array.isArray(data.invoices) || !Array.isArray(data.customers) || !Array.isArray(data.products)) {
        throw new Error("This file is not a Honey Cakes backup.");
      }
      setPendingImport({ data, name: file.name, count: data.invoices.length });
    } catch (error) {
      toast.error(error.message || "That backup file could not be read.");
    }
  }

  async function confirmImport() {
    setImporting(true);
    try {
      await storage.replaceAll(pendingImport.data);
      await reload();
      toast.success("Backup restored.");
      setPendingImport(null);
    } catch (error) {
      toast.error(error.message || "Restore failed.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        description="These details appear at the top of every invoice you create."
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="p-5 sm:p-7">
          <form onSubmit={handleSubmit} noValidate className="grid gap-5 sm:grid-cols-2">
            <h2 className="font-display text-lg text-ink sm:col-span-2">Business details</h2>
            <Input
              label="Business name"
              required
              value={form.businessName}
              error={errors.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
            />
            <Input
              label="Phone"
              type="tel"
              inputMode="tel"
              placeholder="Your business phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <Textarea
              label="Address"
              className="sm:col-span-2"
              placeholder="Shop address shown on invoices"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
            <Input
              label="Email"
              type="email"
              placeholder="Optional"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <Input
              label="UPI ID"
              placeholder="name@bank (shown on invoices)"
              value={form.upiId}
              onChange={(e) => setForm({ ...form, upiId: e.target.value })}
            />

            <h2 className="mt-2 font-display text-lg text-ink sm:col-span-2">Invoice settings</h2>
            <Input
              label="Invoice number prefix"
              required
              maxLength={6}
              value={form.invoicePrefix}
              error={errors.invoicePrefix}
              hint={`Invoices are numbered like ${(form.invoicePrefix || "HC").toUpperCase()}-${new Date().getFullYear()}-0001.`}
              onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value.replace(/\s/g, "") })}
            />
            <Input
              label="Footer note"
              maxLength={80}
              value={form.footerNote}
              onChange={(e) => setForm({ ...form, footerNote: e.target.value })}
            />

            <div className="flex justify-end gap-2 border-t border-line pt-5 sm:col-span-2">
              <Button type="submit" variant="primary" loading={saving}>
                Save details
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-lg text-ink">Backup</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Your data is saved in your online database and shows on every device where you enter the passcode. Download
              a backup now and then to keep your own copy.
            </p>
            <StorageUsage usage={usage} />
            <Button variant="secondary" className="mt-5 w-full" onClick={exportBackup}>
              <DownloadIcon className="h-4 w-4" />
              Download backup
            </Button>
            <Button variant="ghost" className="mt-2 w-full" onClick={() => fileRef.current?.click()}>
              Restore from backup
            </Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={handleFileChosen} />
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-lg text-ink">This device</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Lock the app on a shared or borrowed device. The passcode will be asked again next time.
            </p>
            <Button
              variant="ghost"
              className="mt-4 w-full"
              onClick={() => {
                passcode.clear();
                reload();
              }}
            >
              Lock this device
            </Button>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingImport)}
        onClose={() => !importing && setPendingImport(null)}
        onConfirm={confirmImport}
        loading={importing}
        confirmLabel="Replace my data"
        title="Restore this backup?"
        message={
          pendingImport
            ? `"${pendingImport.name}" contains ${pendingImport.count} invoice${pendingImport.count === 1 ? "" : "s"}. This replaces all saved invoices, customers and products, on every device.`
            : ""
        }
      />
    </>
  );
}
