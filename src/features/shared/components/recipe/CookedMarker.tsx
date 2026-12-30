"use client";

import type { CookNoteEdit } from "@/lib/cookNotes/schemas";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useSWRConfig } from "swr";
import { CookedCheckbox } from "./CookedCheckbox";
import { CookNoteForm } from "./CookNoteForm";

const EMPTY: CookNoteEdit = { tags: [], text: "" };

/**
 * The "I made this" checkbox and the optional cook note it opens. The note
 * never ticks or unticks the marker (ADR-0020).
 */
export function CookedMarker({
  cooked,
  onChange,
  dish,
  recipeId,
  className,
}: {
  cooked: boolean;
  onChange: (cooked: boolean) => void;
  dish: string;
  recipeId?: string;
  className?: string;
}) {
  const { mutate } = useSWRConfig();
  const [asking, setAsking] = useState(false);
  const [draft, setDraft] = useState<CookNoteEdit>(EMPTY);
  const [saving, setSaving] = useState(false);
  // What the user has stated but not yet saved. Cleared by save, skip and untick.
  const pending = useRef<CookNoteEdit>(EMPTY);

  const update = (next: CookNoteEdit) => {
    pending.current = next;
    setDraft(next);
  };

  const post = async (note: CookNoteEdit) => {
    try {
      const res = await fetch("/api/cook-note", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dish, recipeId, tags: note.tags, text: note.text.trim() }),
      });
      if (!res.ok) throw new Error("Save failed");
      mutate((key) => typeof key === "string" && key.startsWith("/api/cook-note"));
      return true;
    } catch (err) {
      console.error("[CookedMarker] save error:", err);
      toast.error("Couldn't save that note. Try again?");
      return false;
    }
  };

  // Closing the screen ("Done", exit) must not lose what was typed.
  const postRef = useRef(post);
  postRef.current = post;
  useEffect(
    () => () => {
      const { tags, text } = pending.current;
      if (tags.length || text.trim()) void postRef.current(pending.current);
    },
    [],
  );

  const close = () => {
    update(EMPTY);
    setAsking(false);
  };

  const save = async () => {
    const note = pending.current;
    pending.current = EMPTY; // in flight: unmounting now mustn't send it twice
    setSaving(true);
    if (await post(note)) close();
    else pending.current = note;
    setSaving(false);
  };

  return (
    <div className={className}>
      <CookedCheckbox
        cooked={cooked}
        onChange={(next) => {
          onChange(next);
          if (next) setAsking(true);
          else close();
        }}
      />
      {asking && (
        <div role="group" aria-label="How did it go?" className="mt-3">
          <p className="mb-2 font-sans text-sm font-semibold text-foreground">How did it go?</p>
          <CookNoteForm
            value={draft}
            onChange={update}
            onSave={save}
            onCancel={close}
            cancelLabel="Skip"
            saving={saving}
          />
        </div>
      )}
    </div>
  );
}
