"use client";
import { NoticePreferences } from "@/components/shell/Notifications";
import { ThemePicker } from "@/components/shell/TopNav";
import { Page } from "@/components/ui/Page";
import { Settings } from "./Settings";

export function SettingsPage() {
  return (
    <Page title="Settings" width="text">
      <section aria-labelledby="appearance" className="border-t border-line pt-6">
        <h2 id="appearance" className="mb-4 text-lg font-semibold">Appearance</h2>
        <div className="max-w-sm"><ThemePicker /></div>
      </section>
      <section id="notifications" aria-labelledby="notifications-title" className="mt-8 scroll-mt-20 border-t border-line pt-6">
        <h2 id="notifications-title" className="text-lg font-semibold">Notifications</h2>
        <div className="-mx-4 mt-2"><NoticePreferences /></div>
      </section>
      <Settings />
    </Page>
  );
}
