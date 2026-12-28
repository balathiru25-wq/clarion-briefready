"use client";

import { useState } from "react";
import { MAX_MESSAGE_LENGTH } from "@/shared/api";
import { bakerySample } from "@/shared/sample/bakery";

type Props = { loading: boolean; onSubmit: (message: string) => void };

export function RequestForm({ loading, onSubmit }: Props) {
  const [message, setMessage] = useState("");

  return (
    <form
      className="mt-8"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(message);
      }}
    >
      <label htmlFor="message" className="font-semibold">Client&apos;s message</label>
      <textarea
        id="message"
        rows={5}
        maxLength={MAX_MESSAGE_LENGTH}
        value={message}
        disabled={loading}
        onChange={(e) => setMessage(e.target.value)}
        className="mt-2 block w-full rounded border border-neutral-500 p-3"
      />
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="submit" disabled={loading || !message.trim()} className="rounded bg-neutral-900 px-4 py-2 text-white disabled:opacity-50">
          {loading ? "Reading..." : "Review message"}
        </button>
        <button type="button" disabled={loading} onClick={() => setMessage(bakerySample.originalMessage)} className="rounded border border-neutral-500 px-4 py-2 disabled:opacity-50">
          Use bakery sample
        </button>
      </div>
    </form>
  );
}
