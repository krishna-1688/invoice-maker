import { NavLink, Outlet } from "react-router-dom";
import { DashboardIcon, InvoiceIcon, BoxIcon, UsersIcon, SettingsIcon, PlusIcon, LogoMark } from "../ui/icons";
import { useStore } from "../../store/StoreContext";

const NAV = [
  { to: "/", label: "Dashboard", icon: DashboardIcon, end: true },
  { to: "/invoices", label: "Invoices", icon: InvoiceIcon },
  { to: "/products", label: "Products", icon: BoxIcon },
  { to: "/customers", label: "Customers", icon: UsersIcon },
];

const MOBILE_NAV = [
  { to: "/", label: "Home", icon: DashboardIcon, end: true },
  { to: "/invoices", label: "Invoices", icon: InvoiceIcon },
  { to: "/products", label: "Products", icon: BoxIcon },
  { to: "/customers", label: "Customers", icon: UsersIcon },
];

function SidebarLink({ to, label, icon: Icon, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        [
          "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium transition",
          isActive ? "bg-ink text-white shadow-card" : "text-muted hover:bg-black/[0.04] hover:text-ink",
        ].join(" ")
      }
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      {label}
    </NavLink>
  );
}

export default function AppShell() {
  const { settings } = useStore();
  const businessName = settings?.businessName || "Honey Cakes";

  return (
    <div className="min-h-dvh bg-canvas">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex items-center gap-3 px-6 pb-6 pt-7">
          <LogoMark className="h-9 w-9 text-ink" />
          <div className="min-w-0">
            <p className="font-display text-[17px] leading-tight text-ink">{businessName}</p>
            <p className="text-[12px] text-subtle">Invoices</p>
          </div>
        </div>

        <NavLink
          to="/invoices/new"
          className="mx-4 mb-5 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand text-sm font-medium text-white shadow-card transition hover:bg-brand-hover active:scale-[0.99]"
        >
          <PlusIcon className="h-4 w-4" />
          New invoice
        </NavLink>

        <nav className="flex flex-1 flex-col gap-1 px-3" aria-label="Main">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-subtle">Workspace</p>
          {NAV.map((item) => (
            <SidebarLink key={item.to} {...item} />
          ))}
        </nav>

        <div className="border-t border-line p-3">
          <SidebarLink to="/settings" label="Settings" icon={SettingsIcon} />
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface/90 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2.5">
          <LogoMark className="h-8 w-8 text-ink" />
          <p className="font-display text-[17px] text-ink">{businessName}</p>
        </div>
        <NavLink
          to="/settings"
          aria-label="Settings"
          className={({ isActive }) =>
            [
              "grid h-9 w-9 place-items-center rounded-lg transition",
              isActive ? "bg-ink text-white" : "text-muted hover:bg-black/[0.04] hover:text-ink",
            ].join(" ")
          }
        >
          <SettingsIcon className="h-[18px] w-[18px]" />
        </NavLink>
      </header>

      <main className="px-4 pb-28 pt-6 sm:px-6 lg:ml-64 lg:px-10 lg:pb-16 lg:pt-10">
        <div className="mx-auto w-full max-w-6xl">
          <Outlet />
        </div>
      </main>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:hidden"
      >
        <ul className="grid grid-cols-5 items-end">
          {MOBILE_NAV.slice(0, 2).map((item) => (
            <li key={item.to}>
              <MobileTab {...item} />
            </li>
          ))}
          <li className="flex justify-center">
            <NavLink
              to="/invoices/new"
              aria-label="New invoice"
              className="-mt-7 grid h-14 w-14 place-items-center rounded-2xl bg-brand text-white shadow-pop transition active:scale-95"
            >
              <PlusIcon className="h-6 w-6" />
            </NavLink>
          </li>
          {MOBILE_NAV.slice(2).map((item) => (
            <li key={item.to}>
              <MobileTab {...item} />
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

function MobileTab({ to, label, icon: Icon, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        [
          "flex flex-col items-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition",
          isActive ? "text-ink" : "text-subtle",
        ].join(" ")
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={["h-[20px] w-[20px]", isActive ? "text-ink" : ""].join(" ")} />
          <span>{label}</span>
        </>
      )}
    </NavLink>
  );
}
