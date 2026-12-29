import type { ComponentProps } from "react";

const variants = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover disabled:bg-panel disabled:text-muted",
  secondary: "border border-line bg-raised text-ink hover:border-muted/50 hover:bg-panel disabled:text-muted disabled:opacity-60",
  ghost: "text-muted hover:bg-panel hover:text-ink disabled:opacity-60",
};
export const buttonClass = (variant: keyof typeof variants = "secondary") =>
  `inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-[background-color,border-color,color,scale] active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 sm:min-h-9 ${variants[variant]}`;

export function Button({ variant = "secondary", className = "", ...rest }: ComponentProps<"button"> & { variant?: keyof typeof variants }) {
  return <button type="button" className={`${buttonClass(variant)} ${className}`} {...rest} />;
}

export function IconButton({ label, className = "", ...rest }: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`relative inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-panel hover:text-ink disabled:opacity-50 sm:size-9 ${className}`}
      {...rest}
    />
  );
}
