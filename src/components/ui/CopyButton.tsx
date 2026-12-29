"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { copyText } from "@/lib/export/text";
import { actions } from "@/lib/store/store";
import { Button } from "./Button";

export function CopyButton({ text, children }: { text: () => string; children: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      onClick={async () => {
        if (!(await copyText(text()))) return actions.notify("This browser blocked copying. Select the text and copy it by hand.");
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? <Check className="size-4 text-good" /> : <Copy className="size-4" />} <span aria-live="polite">{copied ? "Copied" : children}</span>
    </Button>
  );
}
