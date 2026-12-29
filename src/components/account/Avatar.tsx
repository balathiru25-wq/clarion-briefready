import type { Account } from "@/lib/account/session";

export function Avatar({ account, className = "size-7 text-xs" }: { account: Account; className?: string }) {
  const src = account.profile.photo || account.user?.photo;
  const name = account.profile.name || account.user?.name || account.user?.email || "?";
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- a small stored picture or Google's own avatar
    <img src={src} alt="" referrerPolicy="no-referrer" className={`shrink-0 rounded-full object-cover ${className}`} />
  ) : (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-accent-tint font-semibold text-accent-ink ${className}`}>{[...name][0].toUpperCase()}</span>
  );
}
