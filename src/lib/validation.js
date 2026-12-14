import { round2 } from "./format";
import { subtotalOf, amountPaidOf } from "./invoice";

/**
 * Each validator returns an object of { fieldName: "message" }.
 * An empty object means the input is valid.
 */

export function validateProduct(values) {
  const errors = {};
  if (!values.name?.trim()) errors.name = "Enter a product name.";
  else if (values.name.trim().length > 60) errors.name = "Keep the name under 60 characters.";

  const price = Number(values.price);
  if (values.price === "" || values.price == null) errors.price = "Enter a default price.";
  else if (!Number.isFinite(price) || price < 0) errors.price = "Price must be 0 or more.";
  else if (price > 10000000) errors.price = "Price looks too large.";

  return errors;
}

export function validateCustomer(values) {
  const errors = {};
  if (!values.name?.trim()) errors.name = "Enter the shop or customer name.";

  const phone = String(values.phone || "").replace(/\D/g, "");
  if (values.phone && phone.length !== 10 && !(phone.length === 12 && phone.startsWith("91"))) {
    errors.phone = "Enter a valid 10-digit mobile number.";
  }
  return errors;
}

export function validateSettings(values) {
  const errors = {};
  if (!values.businessName?.trim()) errors.businessName = "Business name is required.";
  if (!values.invoicePrefix?.trim()) errors.invoicePrefix = "Invoice prefix is required.";
  else if (!/^[A-Za-z0-9]{1,6}$/.test(values.invoicePrefix.trim())) {
    errors.invoicePrefix = "Use up to 6 letters or numbers, no spaces.";
  }
  return errors;
}

/**
 * Validates the complete invoice draft.
 * `draft` = { customerId, date, items: [{ name, unitPrice, quantity }], amountPaid }
 */
export function validateInvoice(draft) {
  const errors = {};

  if (!draft.customerId) errors.customerId = "Select a customer.";
  if (!draft.date) errors.date = "Pick an invoice date.";

  if (!draft.items || draft.items.length === 0) {
    errors.items = "Add at least one product.";
  } else {
    const itemErrors = draft.items.map((item) => {
      const row = {};
      if (!item.name?.trim()) row.name = "Name required";
      const price = Number(item.unitPrice);
      if (item.unitPrice === "" || !Number.isFinite(price) || price < 0) row.unitPrice = "Invalid price";
      const qty = Number(item.quantity);
      if (item.quantity === "" || !Number.isFinite(qty) || qty <= 0) row.quantity = "Must be > 0";
      return row;
    });
    if (itemErrors.some((row) => Object.keys(row).length > 0)) errors.itemRows = itemErrors;
  }

  const total = subtotalOf(normaliseItems(draft.items));
  const paid = round2(Number(draft.amountPaid || 0));
  if (!Number.isFinite(paid) || paid < 0) errors.amountPaid = "Amount cannot be negative.";
  else if (paid > total) errors.amountPaid = "Amount paid cannot be more than the total.";

  return errors;
}

/** Validates a single payment entry against the balance still due. */
export function validatePayment(values, balanceDue) {
  const errors = {};
  const amount = round2(Number(values.amount));
  if (values.amount === "" || !Number.isFinite(amount) || amount <= 0) {
    errors.amount = "Enter an amount greater than 0.";
  } else if (amount > round2(balanceDue)) {
    errors.amount = "This is more than the balance due.";
  }
  if (!values.date) errors.date = "Pick a date.";
  return errors;
}

export function hasErrors(errors) {
  if (!errors) return false;
  return Object.values(errors).some((value) => {
    if (Array.isArray(value)) return value.some((row) => row && Object.keys(row).length > 0);
    return Boolean(value);
  });
}

/** Converts raw form values into clean numbers before saving. */
export function normaliseItems(items = []) {
  return items.map((item) => ({
    ...item,
    unitPrice: round2(Number(item.unitPrice) || 0),
    quantity: round2(Number(item.quantity) || 0),
  }));
}

export { amountPaidOf };
