'use client';

import { useState } from 'react';
import { addSource } from '@/shared/edits';
import { MAX_TEXT } from '@/shared/project';
import { useStore } from '@/frontend/store';
import { Button } from '@/frontend/ui/Button';

export function ReplyBox({ autoFocus, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const { busy, editAndRun } = useStore();
  const [text, setText] = useState('');
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!text.trim() || busy) return; editAndRun((p) => addSource(p, 'reply', text)); setText(''); onDone?.(); }}>
      <label htmlFor="reply" className="font-[600]">Client’s reply</label>
      <textarea id="reply" autoFocus={autoFocus} rows={5} maxLength={MAX_TEXT} value={text} disabled={Boolean(busy)} onChange={(e) => setText(e.target.value)} placeholder="Paste their answer exactly as they wrote it" className="field mt-2 resize-y" />
      <div className="mt-3 flex gap-2">
        <Button type="submit" variant="primary" disabled={!text.trim() || Boolean(busy)}>Update the project</Button>
        {onDone && <Button variant="ghost" onClick={onDone}>Cancel</Button>}
      </div>
    </form>
  );
}
