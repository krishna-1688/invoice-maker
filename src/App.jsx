import { Component, useEffect, useState } from "react";
import { Routes, Route, useLocation, Link } from "react-router-dom";
import AppShell from "./components/layout/AppShell";
import { Button } from "./components/ui/Button";
import { Card, EmptyState } from "./components/ui/States";
import { AlertIcon } from "./components/ui/icons";
import Dashboard from "./pages/Dashboard";
import Invoices from "./pages/Invoices";
import InvoiceForm from "./pages/InvoiceForm";
import InvoiceDetail from "./pages/InvoiceDetail";
import Products from "./pages/Products";
import Customers from "./pages/Customers";
import Settings from "./pages/Settings";
import { useStore } from "./store/StoreContext";
import { Input } from "./components/ui/Field";
import { passcode } from "./lib/storage";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <Card>
      <EmptyState
        title="Page not found"
        description="The page you are looking for does not exist or has moved."
        action={
          <Link to="/">
            <Button variant="secondary">Go to dashboard</Button>
          </Link>
        }
      />
    </Card>
  );
}

/** Shown when the data cannot be loaded at all. */
function DataError({ error, onRetry }) {
  const description =
    error?.code === "not_configured"
      ? error.message
      : error?.message || "Check your internet connection, then try again.";
  return (
    <Card className="mx-auto mt-16 max-w-md">
      <EmptyState
        icon={AlertIcon}
        title="We could not load your data"
        description={description}
        action={
          <Button variant="brand" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    </Card>
  );
}

/** Asks for the shop passcode the first time the app opens on a device. */
function PasscodeGate({ onSubmit }) {
  const hadPasscode = Boolean(passcode.get());
  const [value, setValue] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!value.trim()) return;
    setSubmitting(true);
    passcode.set(value.trim());
    await onSubmit();
    setSubmitting(false);
  }

  return (
    <Card className="mx-auto mt-16 max-w-md p-6 sm:p-8">
      <h1 className="font-display text-2xl text-ink">Enter your shop passcode</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Your invoices are saved online. Enter the passcode once on this device to open them.
      </p>
      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <Input
          label="Passcode"
          type="password"
          autoComplete="current-password"
          autoFocus
          value={value}
          error={hadPasscode ? "That passcode didn't work. Please try again." : undefined}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button type="submit" variant="brand" className="w-full" loading={submitting}>
          Open
        </Button>
      </form>
    </Card>
  );
}

export default function App() {
  const { status, error, reload } = useStore();

  return (
    <>
      <ScrollToTop />
      <RootErrorBoundary>
        {status === "error" && error?.code === "passcode" ? (
          <div className="min-h-dvh bg-canvas px-4 py-10">
            <PasscodeGate onSubmit={reload} />
          </div>
        ) : status === "error" ? (
          <div className="min-h-dvh bg-canvas px-4 py-10">
            <DataError error={error} onRetry={reload} />
          </div>
        ) : (
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<Dashboard />} />
              <Route path="invoices" element={<Invoices />} />
              <Route path="invoices/new" element={<InvoiceForm />} />
              <Route path="invoices/:id" element={<InvoiceDetail />} />
              <Route path="invoices/:id/edit" element={<InvoiceForm />} />
              <Route path="products" element={<Products />} />
              <Route path="customers" element={<Customers />} />
              <Route path="settings" element={<Settings />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        )}
      </RootErrorBoundary>
    </>
  );
}

class RootErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Unexpected error", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-dvh bg-canvas px-4 py-10">
          <Card className="mx-auto max-w-md">
            <EmptyState
              icon={AlertIcon}
              title="Something went wrong"
              description="Your saved data is safe. Reload the page to continue."
              action={
                <Button variant="brand" onClick={() => window.location.reload()}>
                  Reload
                </Button>
              }
            />
          </Card>
        </div>
      );
    }
    return this.props.children;
  }
}
