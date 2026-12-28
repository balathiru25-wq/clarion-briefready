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
    'bg-[var(--br-violet-fill)] text-white hover:bg-[var(--br-violet-fill-hover)] disabled:bg-[var(--br-border)] disabled:text-[var(--br-muted)]',
  secondary:
    'border border-[var(--br-border)] bg-[var(--br-raised)] text-[var(--br-text)] hover:bg-[var(--br-panel)] disabled:opacity-50',
  ghost:
    'bg-transparent text-[var(--br-muted)] hover:bg-[var(--br-panel)] hover:text-[var(--br-text)] disabled:opacity-50',
  danger:
    'border border-[color-mix(in_srgb,var(--br-conflict)_35%,transparent)] bg-[var(--br-raised)] text-[var(--br-conflict)] hover:bg-[var(--br-conflict-tint)] disabled:opacity-50',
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
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-[8px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--br-page)] disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
