import { forwardRef, useId } from "react";

const controlBase =
  "w-full rounded-xl border bg-surface px-3.5 text-[15px] text-ink placeholder:text-subtle transition " +
  "focus:border-ink focus:outline-none focus:ring-4 focus:ring-ink/[0.06] disabled:bg-canvas disabled:text-muted";

function controlClasses(error) {
  return [controlBase, error ? "border-brand focus:border-brand focus:ring-brand/15" : "border-line-strong"].join(" ");
}

/** Label + control + hint/error. Wraps any input-like element. */
export function Field({ label, hint, error, required, className = "", children, htmlFor }) {
  return (
    <div className={["flex min-w-0 flex-col gap-1.5", className].join(" ")}>
      {label && (
        <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink-soft">
          {label}
          {required && <span className="ml-0.5 text-brand">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-[12.5px] text-brand" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12.5px] text-subtle">{hint}</p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef(function Input({ label, hint, error, required, className = "", id, ...props }, ref) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={inputId} className={className}>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={Boolean(error) || undefined}
        className={[controlClasses(error), "h-11"].join(" ")}
        {...props}
      />
    </Field>
  );
});

export const Textarea = forwardRef(function Textarea({ label, hint, error, required, className = "", id, ...props }, ref) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={inputId} className={className}>
      <textarea
        ref={ref}
        id={inputId}
        rows={3}
        aria-invalid={Boolean(error) || undefined}
        className={[controlClasses(error), "resize-y py-2.5"].join(" ")}
        {...props}
      />
    </Field>
  );
});

export const Select = forwardRef(function Select({ label, hint, error, required, className = "", id, children, ...props }, ref) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={inputId} className={className}>
      <select
        ref={ref}
        id={inputId}
        aria-invalid={Boolean(error) || undefined}
        className={[controlClasses(error), "h-11 appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-10"].join(" ")}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236f6a64' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        }}
        {...props}
      >
        {children}
      </select>
    </Field>
  );
});
