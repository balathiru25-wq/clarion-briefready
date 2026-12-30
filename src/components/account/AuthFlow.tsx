"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserRound } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { emailProblem, passwordProblem } from "@/lib/account/errors";
import { resendIn } from "@/lib/account/resend";
import { refreshUser, reloadProfile, returnPath, signOut, updateProfile, useAccount, type Account } from "@/lib/account/session";
import { firebaseConfig } from "@/lib/firebase/config";
import { useTask } from "./useTask";

export type AuthMode = "sign-in" | "sign-up" | "forgot";
const auth = () => import("@/lib/account/auth");
const textLink = "inline-flex min-h-11 items-center font-medium text-accent-ink underline-offset-4 hover:underline sm:min-h-8";
const fullButton = "w-full sm:min-h-11";

/** One flow for every way in. What it shows follows the account, so a reload lands on the right step. */
export function AuthFlow({ mode }: { mode: AuthMode }) {
  const account = useAccount();
  const router = useRouter();
  const [unsent, setUnsent] = useState(false); // the account was made, but the email did not go out
  const done = account.status === "member" && account.profileState === "ready" && account.profile.onboarded;
  useEffect(() => {
    if (done) router.replace(returnPath());
  }, [done, router]);

  if (account.status === "off") {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">Accounts are not set up yet</h1>
        <p className="mt-3 text-base leading-relaxed text-muted">
          This copy of Brief Ready has no Firebase settings. The steps are in <code className="text-ink">docs/FIREBASE_SETUP.md</code>. Until then you can use everything as a guest, and your projects stay in this browser.
        </p>
        <GuestWay />
      </>
    );
  }
  if (account.status === "loading" || done) return <Wait>Checking your sign-in</Wait>;
  if (account.status === "unverified") return <Verify uid={account.user!.uid} email={account.user!.email} unsent={unsent} onSent={() => setUnsent(false)} />;
  if (account.status === "member") {
    if (account.profileState === "loading") return <Wait>Opening your account</Wait>;
    if (account.profileState === "failed") return <ProfileFailed />;
    return <Welcome account={account} />;
  }
  return mode === "forgot" ? <Forgot /> : <Credentials key={mode} mode={mode} onUnsent={() => setUnsent(true)} />;
}

/** Work without an account, said as plainly as the other ways in. */
function GuestWay({ children = "No account required. Your projects are saved in this browser, and move with you if you create an account later." }: { children?: string }) {
  return (
    <div className="mt-6 border-t border-line pt-6">
      <Link href="/workspace" className={`${buttonClass()} ${fullButton}`}><UserRound className="size-4" aria-hidden /> Continue as Guest</Link>
      <p className="mt-2 text-sm leading-relaxed text-muted">{children}</p>
    </div>
  );
}

const SLOW = 7_000;
/** Nobody is left waiting without a way on. */
function Wait({ children }: { children: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <p role="status" className="text-[15px] text-muted">{slow ? "This is taking longer than usual. Your work is safe in this browser." : children}</p>
      {slow && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => window.location.reload()}>Try again</Button>
          <Link href="/workspace" className={buttonClass()}>Go to my workspace</Link>
        </div>
      )}
    </>
  );
}

export function ErrorNote({ children }: { children: string }) {
  return <div role="alert">{children && <p className="rounded-lg bg-bad-tint px-3 py-2.5 text-sm text-bad">{children}</p>}</div>;
}

export function ProfileFailed() {
  return (
    <div className="space-y-4">
      <ErrorNote>Your profile could not be loaded. Check your connection and try again. Your projects are not affected.</ErrorNote>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button onClick={() => void reloadProfile()}>Try again</Button>
        <Link href="/workspace" className={textLink}>Go to my workspace</Link>
      </div>
    </div>
  );
}

function Credentials({ mode, onUnsent }: { mode: "sign-in" | "sign-up"; onUnsent: () => void }) {
  const creating = mode === "sign-up";
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [checked, setChecked] = useState(false);
  const { busy, error, run } = useTask();
  // Browsers block the Google window if it opens long after the click, so its code is fetched beforehand.
  useEffect(() => void auth().catch(() => undefined), []);
  const problems = {
    name: creating && !form.name.trim() ? "Enter your name." : "",
    email: emailProblem(form.email),
    password: creating ? passwordProblem(form.password) : form.password ? "" : "Enter your password.",
  };
  const field = (name: keyof typeof form) => ({
    name,
    value: form[name],
    disabled: busy,
    error: checked ? problems[name] : "",
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }),
  });

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setChecked(true);
    const first = (["name", "email", "password"] as const).find((f) => problems[f]);
    if (first) return void (e.currentTarget.elements.namedItem(first) as HTMLInputElement | null)?.focus();
    void run(async () => {
      const a = await auth();
      if (!creating) return a.signIn(form.email, form.password);
      if (!(await a.register(form.name, form.email, form.password))) onUnsent();
      await refreshUser(); // picks up the name that was just added
    });
  };

  return (
    <>
      <h1 className="text-[26px] leading-tight font-semibold tracking-tight">{creating ? "Create your account" : "Sign in"}</h1>
      <p className="mt-2 mb-7 text-base leading-relaxed text-muted">
        {creating ? "Your projects are saved to your account and open on any device." : "Projects you started as a guest come with you."}
      </p>
      <Button disabled={busy} className={fullButton} onClick={() => void run(async () => (await auth()).signInWithGoogle())}>
        <GoogleMark /> Continue with Google
      </Button>
      <p className="my-5 text-center text-sm text-muted">or use your email</p>
      <form noValidate onSubmit={submit} className="space-y-4">
        {creating && <Field label="Full name" autoComplete="name" maxLength={80} {...field("name")} />}
        <Field label="Email" type="email" autoComplete="email" inputMode="email" {...field("email")} />
        <Field label="Password" type="password" autoComplete={creating ? "new-password" : "current-password"} hint={creating ? "At least 8 characters" : undefined} {...field("password")} />
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" variant="primary" disabled={busy} className={fullButton}>
          {busy ? (creating ? "Creating your account" : "Signing in") : creating ? "Create account" : "Sign in"}
        </Button>
      </form>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 text-sm">
        {creating ? (
          <span className="text-muted">Have an account? <Link href="/sign-in" className={textLink}>Sign in</Link></span>
        ) : (
          <>
            <span className="text-muted">New here? <Link href="/sign-up" className={textLink}>Create an account</Link></span>
            <Link href="/forgot-password" className={textLink}>Forgot password?</Link>
          </>
        )}
      </div>
      <GuestWay />
    </>
  );
}

function Forgot() {
  const [email, setEmail] = useState("");
  const [checked, setChecked] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const { busy, error, run } = useTask();
  const problem = emailProblem(email);
  if (sentTo) {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">Check your email</h1>
        <p role="status" className="mt-3 text-base leading-relaxed text-muted">
          If <span className="break-words text-ink">{sentTo}</span> has an account, a link to choose a new password is on its way. Look in spam too.
        </p>
        <Link href="/sign-in" className={`${textLink} mt-4`}>Back to sign in</Link>
      </>
    );
  }
  return (
    <>
      <h1 className="text-[26px] leading-tight font-semibold tracking-tight">Reset your password</h1>
      <p className="mt-2 mb-7 text-base leading-relaxed text-muted">Enter your email and we will send you a link to choose a new one.</p>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setChecked(true);
          if (!problem) void run(async () => (await auth()).requestPasswordReset(email)).then((ok) => ok && setSentTo(email.trim()));
        }}
      >
        <Field label="Email" type="email" autoComplete="email" inputMode="email" value={email} disabled={busy} error={checked ? problem : ""} onChange={(e) => setEmail(e.target.value)} />
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" variant="primary" disabled={busy} className={fullButton}>{busy ? "Sending" : "Send reset link"}</Button>
      </form>
      <Link href="/sign-in" className={`${textLink} mt-4 text-sm`}>Back to sign in</Link>
    </>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function Verify({ uid, email, unsent, onSent }: { uid: string; email: string; unsent: boolean; onSent: () => void }) {
  const { busy, error, setError, run } = useTask();
  const [note, setNote] = useState("");
  const [wait, setWait] = useState(0);
  useEffect(() => {
    const tick = () => setWait(resendIn(uid));
    const first = setTimeout(tick);
    const timer = setInterval(tick, 500);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [uid]);
  // Coming back from the email is the usual moment to check again.
  useEffect(() => {
    const check = () => void refreshUser().catch(() => undefined);
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, []);
  return (
    <>
      <h1 className="text-[26px] leading-tight font-semibold tracking-tight">Confirm your email</h1>
      <p className="mt-2 mb-6 text-base leading-relaxed text-muted">
        {unsent ? "The email could not be sent. Press “Send the link again” when it is available. It goes to" : "Open the link sent to"} <span className="break-words text-ink">{email}</span>. It comes from <span className="break-words text-ink">noreply@{firebaseConfig.projectId}.firebaseapp.com</span> and often lands in spam.
      </p>
      <div className="space-y-3">
        <ErrorNote>{error}</ErrorNote>
        <p role="status" className="text-sm text-good empty:hidden">{note}</p>
        <Button
          variant="primary"
          disabled={busy}
          className={fullButton}
          onClick={() => {
            setNote("");
            let verified = false;
            void run(async () => (verified = await refreshUser())).then((ok) => ok && !verified && setError("Your email is not confirmed yet. Open the link in the newest email, then press this again."));
          }}
        >
          I have confirmed it
        </Button>
        <Button disabled={busy || wait > 0} className={fullButton} onClick={() => void run(async () => (await auth()).sendVerification()).then((ok) => (setWait(resendIn(uid)), ok && onSent(), setNote(ok ? "A new link was sent. Use the newest email if you have several." : "")))}>
          {wait > 0 ? `Send the link again in ${clock(wait)}` : "Send the link again"}
        </Button>
        <Button variant="ghost" disabled={busy} className={fullButton} onClick={() => void run(() => signOut(true))}>Use a different account</Button>
      </div>
      <GuestWay>No need to wait for the email. Your projects are saved in this browser, and move to your account once it is confirmed.</GuestWay>
    </>
  );
}

const ROLES = ["Web developer", "Designer", "Photographer", "Video editor", "Writer", "Marketer"];

function Welcome({ account }: { account: Account }) {
  const [name, setName] = useState(account.profile.name);
  const [role, setRole] = useState(account.profile.role);
  const { busy, error, run } = useTask();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="text-[26px] leading-tight font-semibold tracking-tight outline-none">Welcome to Brief Ready</h1>
      <p className="mt-2 mb-7 text-base leading-relaxed text-muted">You are signed in as <span className="break-words text-ink">{account.user!.email}</span>.</p>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => updateProfile({ name: name.trim(), role: role.trim(), onboarded: true }));
        }}
      >
        <Field label="Full name" autoComplete="name" maxLength={80} value={name} disabled={busy} onChange={(e) => setName(e.target.value)} />
        <Field label="What do you do?" list="roles" maxLength={80} value={role} disabled={busy} placeholder="Web developer" onChange={(e) => setRole(e.target.value)} hint="Helps the AI make sensible choices for your kind of work" />
        <datalist id="roles">{ROLES.map((r) => <option key={r} value={r} />)}</datalist>
        <ErrorNote>{error}</ErrorNote>
        {error && <Link href="/workspace" className={textLink}>Go on without saving this</Link>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={busy} className="sm:min-h-11">Save and continue</Button>
          <Button variant="ghost" disabled={busy} className="sm:min-h-11" onClick={() => void run(() => updateProfile({ onboarded: true }))}>Skip</Button>
        </div>
      </form>
    </>
  );
}

const GoogleMark = () => (
  <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.500 5.500 0 0 1-2.400 3.600v3h3.900c2.300-2.100 3.500-5.200 3.500-8.800Z" />
    <path fill="#34A853" d="M12 24c3.200 0 6-1.100 8-2.900l-3.900-3c-1.100.7-2.500 1.200-4.100 1.200-3.100 0-5.800-2.100-6.700-5H1.300v3.100A12 12 0 0 0 12 24Z" />
    <path fill="#FBBC05" d="M5.300 14.300a7.200 7.200 0 0 1 0-4.600V6.600h-4a12 12 0 0 0 0 10.800l4-3.100Z" />
    <path fill="#EA4335" d="M12 4.800c1.800 0 3.300.6 4.600 1.800L20 3.200A12 12 0 0 0 1.300 6.600l4 3.100c.9-2.900 3.600-4.900 6.700-4.900Z" />
  </svg>
);
