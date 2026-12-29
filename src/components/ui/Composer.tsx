"use client";
import { useId, useState, type ReactNode } from "react";
import { MAX_MESSAGE_LENGTH } from "@/lib/state/project";
import { useDraft } from "@/lib/store/drafts";
import { Button } from "./Button";

interface Props {
  label: string;
  hideLabel?: boolean;
  placeholder: string;
  submitLabel: string;
  hint?: ReactNode;
  initial?: string;
  rows?: number;
  max?: number;
  disabled?: boolean;
  keepText?: boolean; // for text that stays editable after it is submitted
  chat?: boolean; // Enter sends, Shift and Enter starts a new line
  draftKey?: string; // keeps unsent text across reloads and screens
  onSubmit: (text: string) => unknown; // false keeps the text, because nothing was done with it
}

export function Composer({ draftKey, ...rest }: Props) {
  return draftKey ? <Drafted draftKey={draftKey} {...rest} /> : <Plain {...rest} />;
}
function Drafted({ draftKey, ...rest }: Props & { draftKey: string }) {
  const [draft, setText] = useDraft(draftKey);
  const [edited, setEdited] = useState(false); // so that clearing the box does not bring the saved text back
  return (
    <Box
      {...rest}
      text={draft || (rest.keepText && !edited ? (rest.initial ?? "") : "")}
      setText={(text) => {
        setEdited(true);
        setText(text);
      }}
    />
  );
}
function Plain(props: Props) {
  const [text, setText] = useState(props.initial ?? "");
  return <Box {...props} text={text} setText={setText} />;
}

function Box({ label, hideLabel, placeholder, submitLabel, hint, initial = "", rows = 4, max = MAX_MESSAGE_LENGTH, disabled, keepText, chat, onSubmit, text, setText }: Omit<Props, "draftKey"> & { text: string; setText: (text: string) => void }) {
  const id = useId();
  const clean = text.trim();
  const blocked = disabled || !clean || (keepText && clean === initial.trim());

  const submit = () => {
    if (blocked) return;
    if (onSubmit(clean) !== false && !keepText) setText("");
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-2 block text-sm font-medium"}>
        {label}
      </label>
      <div className="rounded-xl border border-line bg-raised transition-[border-color,box-shadow] focus-within:border-accent-ink focus-within:ring-3 focus-within:ring-accent/15">
        <textarea
          id={id}
          value={text}
          rows={rows}
          maxLength={max}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            // On a touch keyboard Enter is the only way to start a new line.
            if (e.ctrlKey || e.metaKey || (chat && !e.shiftKey && !matchMedia("(pointer: coarse)").matches)) {
              e.preventDefault();
              submit();
            }
          }}
          className="field-sizing-content block max-h-[45dvh] w-full resize-none bg-transparent px-4 pt-3 pb-2 text-base leading-relaxed outline-none placeholder:text-muted sm:text-[15px]"
          style={{ minHeight: `${rows * 1.6 + 1.25}em` }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-3">
          <span className="text-[13px] text-muted">{text.length > max * 0.8 ? `${text.length} of ${max} characters` : hint}</span>
          <Button type="submit" variant="primary" disabled={blocked}>
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
