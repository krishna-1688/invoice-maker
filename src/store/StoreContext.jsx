import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { storage } from "../lib/storage";
import { createId } from "../lib/invoice";
import { round2 } from "../lib/format";

const StoreContext = createContext(null);

/**
 * Holds the app data and exposes every write action. Pages never talk to storage
 * directly, so the data source can change without touching UI code.
 */
export function StoreProvider({ children }) {
  const [state, setState] = useState({
    status: "loading", // loading | ready | error
    error: null,
    products: [],
    customers: [],
    invoices: [],
    settings: null,
    storage: null, // { usedBytes, limitBytes, stopBytes } from the database
  });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, status: "loading", error: null }));
    try {
      const db = await storage.load();
      setState({
        status: "ready",
        error: null,
        products: db.products,
        customers: db.customers,
        invoices: db.invoices,
        settings: db.settings,
        storage: db.storage,
      });
    } catch (error) {
      setState((prev) => ({ ...prev, status: "error", error }));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /** Generic helper: write to storage, then update local state from the saved record. */
  const writeRecord = useCallback(async (collection, record) => {
    const saved = await storage.upsert(collection, record);
    setState((prev) => {
      const list = prev[collection];
      const exists = list.some((item) => item.id === saved.id);
      return {
        ...prev,
        [collection]: exists
          ? list.map((item) => (item.id === saved.id ? saved : item))
          : [...list, saved],
      };
    });
    return saved;
  }, []);

  const removeRecord = useCallback(async (collection, id) => {
    await storage.remove(collection, id);
    setState((prev) => ({ ...prev, [collection]: prev[collection].filter((item) => item.id !== id) }));
  }, []);

  const saveProduct = useCallback(
    (values) => {
      const now = new Date().toISOString();
      const record = {
        id: values.id || createId("prod"),
        name: values.name.trim(),
        price: round2(Number(values.price)),
        createdAt: values.createdAt || now,
        updatedAt: now,
      };
      return writeRecord("products", record);
    },
    [writeRecord]
  );

  const deleteProduct = useCallback((id) => removeRecord("products", id), [removeRecord]);

  const saveCustomer = useCallback(
    (values) => {
      const now = new Date().toISOString();
      const record = {
        id: values.id || createId("cust"),
        name: values.name.trim(),
        address: (values.address || "").trim(),
        phone: (values.phone || "").trim(),
        createdAt: values.createdAt || now,
        updatedAt: now,
      };
      return writeRecord("customers", record);
    },
    [writeRecord]
  );

  const deleteCustomer = useCallback((id) => removeRecord("customers", id), [removeRecord]);

  /**
   * Saves an invoice. The customer's details are copied onto the invoice so that
   * old invoices still show the address they were issued with.
   */
  const saveInvoice = useCallback(
    (invoice) => {
      const now = new Date().toISOString();
      return writeRecord("invoices", {
        ...invoice,
        id: invoice.id || createId("inv"),
        createdAt: invoice.createdAt || now,
        updatedAt: now,
      });
    },
    [writeRecord]
  );

  const deleteInvoice = useCallback((id) => removeRecord("invoices", id), [removeRecord]);

  const addPayment = useCallback(
    async (invoiceId, payment) => {
      const invoice = state.invoices.find((inv) => inv.id === invoiceId);
      if (!invoice) throw new Error("Invoice not found.");
      const next = {
        ...invoice,
        payments: [
          ...(invoice.payments || []),
          { id: createId("pay"), amount: round2(Number(payment.amount)), date: payment.date, note: payment.note || "" },
        ],
        updatedAt: new Date().toISOString(),
      };
      return writeRecord("invoices", next);
    },
    [state.invoices, writeRecord]
  );

  const removePayment = useCallback(
    async (invoiceId, paymentId) => {
      const invoice = state.invoices.find((inv) => inv.id === invoiceId);
      if (!invoice) throw new Error("Invoice not found.");
      const next = {
        ...invoice,
        payments: (invoice.payments || []).filter((p) => p.id !== paymentId),
        updatedAt: new Date().toISOString(),
      };
      return writeRecord("invoices", next);
    },
    [state.invoices, writeRecord]
  );

  const saveSettings = useCallback(async (settings) => {
    const saved = await storage.saveSettings(settings);
    setState((prev) => ({ ...prev, settings: saved }));
    return saved;
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      reload: load,
      saveProduct,
      deleteProduct,
      saveCustomer,
      deleteCustomer,
      saveInvoice,
      deleteInvoice,
      addPayment,
      removePayment,
      saveSettings,
    }),
    [
      state,
      load,
      saveProduct,
      deleteProduct,
      saveCustomer,
      deleteCustomer,
      saveInvoice,
      deleteInvoice,
      addPayment,
      removePayment,
      saveSettings,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be used inside <StoreProvider>.");
  return context;
}
