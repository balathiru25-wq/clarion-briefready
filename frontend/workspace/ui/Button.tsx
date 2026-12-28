import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
}

const variantClasses: Record<Variant, string> = {
  primary:
    'bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent-hover)] disabled:bg-[var(--border)] disabled:text-[var(--muted)]',
  secondary:
    'border border-[var(--border)] bg-[var(--raised)] text-[var(--text)] hover:bg-[var(--panel)] disabled:opacity-50',
  ghost:
    'bg-transparent text-[var(--muted)] hover:bg-[var(--panel)] hover:text-[var(--text)] disabled:opacity-50',
  danger:
    'border border-[color-mix(in_srgb,var(--conflict)_35%,transparent)] bg-[var(--raised)] text-[var(--conflict)] hover:bg-[var(--conflict-tint)] disabled:opacity-50',
};

const sizeClasses: Record<Size, string> = {
  sm: 'min-h-[44px] sm:min-h-[34px] px-3 py-1.5 text-[13px] gap-1.5',
  md: 'min-h-[44px] sm:min-h-[40px] px-4 py-2 text-[14px] gap-2',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-[7px] font-[560] transition-[background-color,color,transform] duration-200 active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--page)] disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
