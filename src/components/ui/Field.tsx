import { useId, type ComponentProps, type ReactNode } from "react";

export const inputClass =
  "block min-h-11 w-full rounded-lg border border-line bg-raised px-3 text-base text-ink transition-colors placeholder:text-muted aria-invalid:border-bad disabled:opacity-60 sm:text-[15px]";

type Shared = { label: string; hint?: ReactNode; error?: string };

function Frame({ id, label, hint, error, children }: Shared & { id: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children}
      {error ? <p id={`${id}-note`} className="mt-1.5 text-sm text-bad">{error}</p> : hint ? <p id={`${id}-note`} className="mt-1.5 text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

export function Field({ label, hint, error, className = "", ...rest }: ComponentProps<"input"> & Shared) {
  const id = useId();
  return (
    <Frame id={id} label={label} hint={hint} error={error}>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={hint || error ? `${id}-note` : undefined} className={`${inputClass} ${className}`} {...rest} />
    </Frame>
  );
}

export function TextField({ label, hint, error, ...rest }: ComponentProps<"textarea"> & Shared) {
  const id = useId();
  return (
    <Frame id={id} label={label} hint={hint} error={error}>
      <textarea id={id} rows={2} aria-describedby={hint || error ? `${id}-note` : undefined} className={`${inputClass} field-sizing-content resize-none py-2 leading-relaxed`} {...rest} />
    </Frame>
  );
}

export function SelectField({ label, hint, options, ...rest }: ComponentProps<"select"> & Shared & { options: Record<string, string> }) {
  const id = useId();
  return (
    <Frame id={id} label={label} hint={hint}>
      <select id={id} aria-describedby={hint ? `${id}-note` : undefined} className={inputClass} {...rest}>
        <option value="">No preference</option>
        {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </Frame>
  );
}
