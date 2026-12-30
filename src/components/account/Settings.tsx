"use client";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Field, SelectField, TextField } from "@/components/ui/Field";
import { shrinkPhoto } from "@/lib/account/photo";
import { AUTONOMY, CLARIFICATION, MAX_MEMORIES, MAX_MEMORY_LENGTH, TONES, type Profile } from "@/lib/account/profile";
import { deleteAccount, forget, remember, signOut, updateProfile, useAccount, type Account } from "@/lib/account/session";
import { redactPii } from "@/lib/ai/redact";
import { ErrorNote, ProfileFailed } from "./AuthFlow";
import { Avatar } from "./Avatar";
import { useTask } from "./useTask";

const SECTIONS = { personal: "Personal", professional: "Professional", ai: "AI preferences", memory: "Remembered", account: "Account" };
const linkClass = "inline-flex min-h-11 items-center font-medium text-accent-ink underline-offset-4 hover:underline";

export function Settings() {
  const account = useAccount();
  if (account.status === "loading" || (account.status === "member" && account.profileState === "loading")) return <p role="status" className="text-[15px] text-muted">Opening your settings</p>;
  if (account.status !== "member") {
    return (
      <>
        <h2 className="mt-8 border-t border-line pt-6 text-lg font-semibold">Account</h2>
        <p className="mt-2 text-[15px] text-muted">{account.status === "unverified" ? "Confirm your email to open your settings." : "Sign in to see your profile and AI preferences."}</p>
        <Link href="/sign-in" className={linkClass}>{account.status === "unverified" ? "Confirm email" : "Sign in"}</Link>
      </>
    );
  }
  if (account.profileState === "failed") return <ProfileFailed />;
  return (
    <>
      <nav aria-label="Account settings" className="mt-8 flex flex-wrap gap-x-5">
        {Object.entries(SECTIONS).map(([id, label]) => <a key={id} href={`#${id}`} className={`${linkClass} text-sm`}>{label}</a>)}
      </nav>
      <Personal account={account} />
      <Professional profile={account.profile} />
      <AiSettings profile={account.profile} />
      <MemorySettings account={account} />
      <AccountSettings account={account} />
    </>
  );
}

function Section({ id, intro, children }: { id: keyof typeof SECTIONS; intro?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mt-8 scroll-mt-20 border-t border-line pt-7">
      <h2 id={`${id}-title`} className="text-lg font-semibold">{SECTIONS[id]}</h2>
      {intro && <p className="mt-1 max-w-[60ch] text-[15px] leading-relaxed text-muted">{intro}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

/** A form that saves one part of the profile and says so. */
function ProfileForm({ changes, problem = "", children }: { changes: () => Partial<Profile>; problem?: string; children: ReactNode }) {
  const { busy, error, setError, run } = useTask();
  const [saved, setSaved] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    if (problem) return setError(problem);
    void run(() => updateProfile(changes())).then(setSaved);
  };
  return (
    <form onSubmit={submit} onChange={() => setSaved(false)} className="space-y-5">
      {children}
      <ErrorNote>{error}</ErrorNote>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving" : "Save"}</Button>
        <span role="status" className="text-sm text-good">{saved && "Saved"}</span>
      </div>
    </form>
  );
}

function Personal({ account }: { account: Account }) {
  const { profile, user } = account;
  const [form, setForm] = useState({ name: profile.name, role: profile.role, language: profile.language });
  const photo = useTask();
  const file = useRef<HTMLInputElement>(null);
  const choose = (picked?: File) => {
    if (!picked) return;
    void shrinkPhoto(picked).then(
      (small) => photo.run(() => updateProfile({ photo: small })),
      () => photo.setError("That file could not be read as a picture. Choose a JPG, PNG or WebP."),
    );
  };
  return (
    <Section id="personal">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar account={account} className="size-16 text-xl" />
        <div className="flex flex-wrap gap-2">
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Choose a profile picture" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
          <Button disabled={photo.busy} onClick={() => file.current?.click()}>{photo.busy ? "Saving" : "Change picture"}</Button>
          {profile.photo && <Button variant="ghost" disabled={photo.busy} onClick={() => void photo.run(() => updateProfile({ photo: "" }))}>Remove</Button>}
        </div>
      </div>
      <ErrorNote>{photo.error}</ErrorNote>
      <ProfileForm changes={() => ({ name: form.name.trim(), role: form.role.trim(), language: form.language.trim() })}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" autoComplete="name" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Field label="Email" value={user!.email} readOnly className="text-muted" />
          <Field label="Professional role" maxLength={80} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} />
          <Field label="Preferred language" maxLength={40} placeholder="English" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} />
        </div>
      </ProfileForm>
    </Section>
  );
}

const toList = (text: string) => [...new Set(text.split(",").map((s) => s.trim().slice(0, 60)).filter(Boolean))].slice(0, 20);

function Professional({ profile }: { profile: Profile }) {
  const [form, setForm] = useState({ expertise: profile.expertise, services: profile.services.join(", "), stack: profile.stack.join(", ") });
  return (
    <Section id="professional" intro="All optional. Services and tools help the AI choose what suits your work.">
      <ProfileForm
        changes={() => ({ expertise: form.expertise.trim(), services: toList(form.services), stack: toList(form.stack) })}
      >
        <TextField label="Expertise" maxLength={300} value={form.expertise} onChange={(e) => setForm({ ...form, expertise: e.target.value })} />
        <Field label="Services" hint="Separate with commas" placeholder="Websites, branding" value={form.services} onChange={(e) => setForm({ ...form, services: e.target.value })} />
        <Field label="Preferred tools and technology" hint="Separate with commas" placeholder="Next.js, Figma" value={form.stack} onChange={(e) => setForm({ ...form, stack: e.target.value })} />
      </ProfileForm>
    </Section>
  );
}

function AiSettings({ profile }: { profile: Profile }) {
  const [ai, setAi] = useState(profile.ai);
  const pick = (name: "tone" | "clarification" | "autonomy") => ({ value: ai[name], onChange: (e: { target: { value: string } }) => setAi({ ...ai, [name]: e.target.value }) });
  return (
    <Section id="ai" intro="All optional. The client's own words always come first.">
      <ProfileForm changes={() => ({ ai: { ...ai, language: ai.language.trim(), design: ai.design.trim() } })}>
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField label="Tone of client messages" options={TONES} {...pick("tone")} />
          <Field label="Language of notes to you" maxLength={40} placeholder={profile.language || "English"} value={ai.language} hint="Client messages stay in the client's language" onChange={(e) => setAi({ ...ai, language: e.target.value })} />
          <SelectField label="Questions to the client" options={CLARIFICATION} {...pick("clarification")} />
          <SelectField label="How much the AI decides" options={AUTONOMY} hint="Budget, dates and goals are always the client's" {...pick("autonomy")} />
        </div>
        <TextField label="Design taste" maxLength={300} placeholder="Plain layouts, large type, few colours" value={ai.design} onChange={(e) => setAi({ ...ai, design: e.target.value })} />
      </ProfileForm>
    </Section>
  );
}

const memoryProblem = (text: string) => (redactPii(text) !== text ? "Leave out phone numbers and email addresses. This is used in every project." : "");

function MemorySettings({ account }: { account: Account }) {
  const [text, setText] = useState("");
  const { busy, error, setError, run } = useTask();
  const full = account.memories.length >= MAX_MEMORIES;
  return (
    <Section id="memory" intro="The AI uses these in every project. Write how you like to work, never details about a client.">
      {account.memories.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {account.memories.map((m) => <MemoryRow key={m.id} id={m.id} text={m.text} />)}
        </ul>
      )}
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const problem = memoryProblem(text);
          if (problem) return setError(problem);
          if (text.trim()) void run(() => remember(text, "written")).then((ok) => ok && setText(""));
        }}
      >
        <TextField label="Add a preference" maxLength={MAX_MEMORY_LENGTH} disabled={busy || full} placeholder="I always include one round of changes" value={text} onChange={(e) => setText(e.target.value)} hint={full ? `You have reached ${MAX_MEMORIES}. Delete one to add another.` : undefined} />
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" disabled={busy || full || !text.trim()}>Remember this</Button>
      </form>
    </Section>
  );
}

function MemoryRow({ id, text }: { id: string; text: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const { busy, error, setError, run } = useTask();
  return (
    <li className="space-y-2 py-3">
      {draft === null ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 basis-56 text-[15px] leading-relaxed break-words">{text}</p>
          <div className="flex gap-1">
            <Button variant="ghost" disabled={busy} aria-label={`Edit: ${text}`} onClick={() => setDraft(text)}>Edit</Button>
            <Button variant="ghost" disabled={busy} aria-label={`Delete: ${text}`} onClick={() => void run(() => forget(id))}>Delete</Button>
          </div>
        </div>
      ) : (
        <>
          <TextField label="Preference" maxLength={MAX_MEMORY_LENGTH} autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex gap-2">
            <Button
              variant="primary"
              disabled={busy || !draft.trim()}
              onClick={() => {
                const problem = memoryProblem(draft);
                if (problem) return setError(problem);
                void run(() => remember(draft, "written", id)).then((ok) => ok && setDraft(null));
              }}
            >
              Save
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => { setDraft(null); setError(""); }}>Cancel</Button>
          </div>
        </>
      )}
      <ErrorNote>{error}</ErrorNote>
    </li>
  );
}

function AccountSettings({ account }: { account: Account }) {
  const { hasPassword } = account.user!;
  return (
    <Section id="account">
      <SignOut />
      <DeleteAccount hasPassword={hasPassword} />
    </Section>
  );
}

function SignOut() {
  const router = useRouter();
  const { busy, error, run } = useTask();
  const [unsaved, setUnsaved] = useState(false);
  const leave = (evenIfUnsaved: boolean) => void run(async () => ((await signOut(evenIfUnsaved)) ? router.push("/workspace") : setUnsaved(true)));
  return (
    <div className="space-y-3">
      {unsaved ? (
        <div role="alert" className="rounded-lg bg-warn-tint p-3 text-sm text-warn">
          <p>Some changes have not reached your account yet. Signing out now loses them.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => leave(false)}>Try saving again</Button>
            <Button variant="ghost" disabled={busy} onClick={() => leave(true)}>Sign out and lose them</Button>
          </div>
        </div>
      ) : (
        <Button disabled={busy} onClick={() => leave(false)}>{busy ? "Saving your work" : "Sign out"}</Button>
      )}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

function DeleteAccount({ hasPassword }: { hasPassword: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const { busy, error, setError, run } = useTask();
  if (!open) {
    return (
      <div className="border-t border-line pt-5">
        <Button variant="ghost" className="-ml-3.5 text-bad! hover:text-bad!" onClick={() => setOpen(true)}>Delete account</Button>
      </div>
    );
  }
  return (
    <form
      noValidate
      className="space-y-4 rounded-lg bg-bad-tint p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (hasPassword && !password) return setError("Enter your password to confirm.");
        void run(() => deleteAccount(hasPassword ? password : null)).then((ok) => ok && router.push("/workspace"));
      }}
    >
      <div>
        <h3 className="font-semibold">Delete your account?</h3>
        <p className="mt-1 text-[15px] leading-relaxed">This removes all your projects, your profile and everything the AI remembers. It cannot be undone. Download any brief you want to keep first.</p>
      </div>
      {hasPassword ? (
        <Field label="Your password" type="password" autoComplete="current-password" autoFocus disabled={busy} value={password} onChange={(e) => setPassword(e.target.value)} />
      ) : (
        <p className="text-sm">Google will ask you to confirm that it is you.</p>
      )}
      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy} className="text-bad!">{busy ? "Deleting" : "Delete everything"}</Button>
        <Button variant="ghost" disabled={busy} onClick={() => { setOpen(false); setPassword(""); setError(""); }}>Keep my account</Button>
      </div>
    </form>
  );
}
