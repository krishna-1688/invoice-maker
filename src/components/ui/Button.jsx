import { forwardRef } from "react";

const VARIANTS = {
  primary: "bg-ink text-white hover:bg-ink-soft shadow-card",
  brand: "bg-brand text-white hover:bg-brand-hover shadow-card",
  secondary: "bg-surface text-ink border border-line-strong hover:bg-canvas",
  ghost: "text-muted hover:text-ink hover:bg-black/[0.04]",
  danger: "text-brand hover:bg-brand-soft",
  whatsapp: "bg-[#1f7a4d] text-white hover:bg-[#186a41] shadow-card",
};

const SIZES = {
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-5 text-[15px] gap-2 rounded-xl",
  icon: "h-9 w-9 rounded-lg justify-center",
};

export const Button = forwardRef(function Button(
  { variant = "primary", size = "md", className = "", loading = false, disabled, children, type = "button", ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={[
        "inline-flex select-none items-center justify-center font-medium whitespace-nowrap transition",
        "active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
        VARIANTS[variant],
        SIZES[size],
        className,
      ].join(" ")}
      {...props}
    >
      {loading && (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
});
