"use client";
import Link from "next/link";
import { Cloud, CloudOff, HardDrive, LogIn, MessageSquareText, Monitor, Moon, RefreshCw, Search, Sun, UserRound } from "lucide-react";
import { StorageNote } from "@/components/account/AccountStatus";
import { Avatar } from "@/components/account/Avatar";
import { Brand } from "@/components/ui/Brand";
import { menuItem, Popover } from "@/components/ui/Popover";
import { useAccount } from "@/lib/account/session";
import { actions, useStore } from "@/lib/store/store";
import { setTheme, THEMES, useTheme, type Theme } from "@/lib/store/theme";
import { setUi } from "@/lib/store/ui";
import { NavLink } from "./nav";
import { Bell } from "./Notifications";
import { isCurrent, MoreLinks, PAGES } from "./Shell";

const place = "hidden min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors md:flex";
const tone = (on: boolean) => (on ? "bg-accent-tint text-accent-ink" : "text-muted hover:bg-panel hover:text-ink");

export function TopNav({ path, assistant }: { path: string; assistant: boolean }) {
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-line bg-raised print:hidden">
      <div className="flex h-full items-center gap-1 px-3 sm:px-4">
        <NavLink href="/workspace" aria-label="Brief Ready, home" className="mr-1 rounded-md px-1 py-2 sm:mr-3"><Brand /></NavLink>
        <nav aria-label="Pages" className="flex items-center gap-1">
          {PAGES.slice(0, 2).map((p) => <NavLink key={p.href} href={p.href} aria-current={isCurrent(path, p.href) ? "page" : undefined} className={`${place} ${tone(isCurrent(path, p.href))}`}><p.icon className="size-4" aria-hidden /> {p.label}</NavLink>)}
          <button type="button" aria-pressed={assistant} title="Ask AI (Ctrl /)" onClick={() => setUi({ assistant: !assistant })} className={`${place} ${tone(assistant)}`}><MessageSquareText className="size-4" aria-hidden /> Ask AI</button>
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <SyncState />
          <button type="button" onClick={() => setUi({ palette: true })} aria-label="Search" className="flex size-11 items-center justify-center gap-2 rounded-lg text-sm text-muted transition-colors hover:bg-panel sm:size-9 lg:w-56 lg:justify-start lg:border lg:border-line lg:bg-page lg:px-3 lg:hover:border-muted/50">
            <Search className="size-4 shrink-0" />
            <span className="hidden lg:inline">Search</span>
            <kbd className="ml-auto hidden font-mono text-xs lg:inline">Ctrl K</kbd>
          </button>
          <Bell />
          <Profile path={path} />
        </div>
      </div>
    </header>
  );
}

/** Says where unsaved work is. Quiet while everything is fine. */
function SyncState() {
  const { status } = useAccount();
  const { sync, syncProblem, projects } = useStore();
  if (status !== "member" || projects.length === 0) return null;
  if (sync === "failed") {
    return (
      <button type="button" onClick={() => void actions.saveNow()} title={`${syncProblem} Press to try again.`} className="flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-warn hover:bg-warn-tint sm:min-h-9">
        <CloudOff className="size-4" /> <span className="hidden sm:inline">Not saved to your account</span>
      </button>
    );
  }
  return (
    <span title={sync === "saving" ? "Saving to your account" : "Saved to your account"} className="grid size-9 place-items-center text-muted">
      {sync === "saving" ? <RefreshCw className="size-4 animate-spin" aria-label="Saving" /> : <Cloud className="size-4" aria-label="Saved to your account" />}
    </span>
  );
}

const THEME_ICON = { light: Sun, dark: Moon, system: Monitor };

export function ThemePicker() {
  const theme = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-0.5 rounded-lg bg-panel p-0.5">
      {(Object.keys(THEMES) as Theme[]).map((t) => {
        const Icon = THEME_ICON[t];
        return (
          <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => setTheme(t)} className={`flex min-h-10 items-center justify-center gap-1.5 rounded-md px-2 text-[13px] font-medium sm:min-h-8 ${theme === t ? "bg-raised text-ink shadow-sm" : "text-muted hover:text-ink"}`}>
            <Icon className="size-3.5" aria-hidden /> {THEMES[t]}
          </button>
        );
      })}
    </div>
  );
}

function Profile({ path }: { path: string }) {
  const account = useAccount();
  const member = account.status === "member";
  return (
    <Popover
      label="Profile and settings"
      className="right-0 w-72 p-2"
      button={(p) =>
        member ? (
          <button type="button" aria-label="Profile and settings" className="grid size-11 place-items-center rounded-lg hover:bg-panel sm:size-9" {...p}><Avatar account={account} /></button>
        ) : (
          <button type="button" aria-label="Profile and settings" title="Your projects are saved in this browser" className="flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted transition-colors hover:bg-panel hover:text-ink sm:min-h-9 sm:border sm:border-line sm:px-2.5" {...p}><UserRound className="size-4" aria-hidden /> {account.status === "loading" ? <span className="sr-only">Account</span> : "Guest"}</button>
        )
      }
    >
      {(close) => (
        <div className="space-y-2">
          <div className="px-2.5 pt-1.5">
            {member && <p className="truncate font-medium">{account.profile.name || account.user?.email}</p>}
            {!member && <p className="flex items-center gap-2 font-medium"><HardDrive className="size-4 text-muted" aria-hidden /> You are a guest</p>}
            <div className="mt-1 text-sm leading-relaxed text-muted"><StorageNote /></div>
          </div>
          <ThemePicker />
          <div onClick={close}>
            <MoreLinks path={path} />
            {!member && account.status !== "off" && account.status !== "loading" && (
              <Link href="/sign-in" className={menuItem}><LogIn className="size-4 text-muted" /> {account.status === "unverified" ? "Confirm your email" : "Sign in or create an account"}</Link>
            )}
          </div>
        </div>
      )}
    </Popover>
  );
}

