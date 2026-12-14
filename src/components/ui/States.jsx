import { PAYMENT_STATUS, PAYMENT_STATUS_LABEL } from "../../lib/invoice";

const STATUS_STYLES = {
  paid: "bg-paid-soft text-paid ring-paid/15",
  partial: "bg-partial-soft text-partial ring-partial/15",
  unpaid: "bg-due-soft text-due ring-due/15",
};

export function StatusBadge({ status }) {
  const key = Object.values(PAYMENT_STATUS).includes(status) ? status : PAYMENT_STATUS.UNPAID;
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium ring-1 ring-inset",
        STATUS_STYLES[key],
      ].join(" ")}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {PAYMENT_STATUS_LABEL[key]}
    </span>
  );
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-brand">{eyebrow}</p>}
        <h1 className="font-display text-[28px] leading-tight text-ink sm:text-[32px]">{title}</h1>
        {description && <p className="mt-1.5 text-[15px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ className = "", children, as: Tag = "div", ...props }) {
  return (
    <Tag className={["rounded-2xl border border-line bg-surface shadow-card", className].join(" ")} {...props}>
      {children}
    </Tag>
  );
}

export function EmptyState({ icon: Icon, title, description, action, className = "" }) {
  return (
    <div className={["flex flex-col items-center justify-center px-6 py-14 text-center", className].join(" ")}>
      {Icon && (
        <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-canvas text-ink ring-1 ring-line">
          <Icon className="h-6 w-6" />
        </span>
      )}
      <h3 className="font-display text-lg text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = "" }) {
  return <div className={["skeleton", className].join(" ")} aria-hidden="true" />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      <div className="space-y-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-64" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}

export function Spinner({ className = "" }) {
  return (
    <span
      className={["inline-block h-5 w-5 animate-spin rounded-full border-2 border-line-strong border-t-ink", className].join(" ")}
      role="status"
      aria-label="Loading"
    />
  );
}
