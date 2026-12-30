"use client";

import { CookNoteForm, SectionHeading } from "@/features/shared/components/recipe";
import type { CookNoteEdit, CookNoteView } from "@/lib/cookNotes/schemas";
import { cookNoteKey } from "@/lib/swr/keys";
import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import useSWR from "swr";

const ICON_BUTTON_CLASS =
  "inline-flex items-center justify-center size-9 rounded-md cursor-pointer text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring";

const fetchNotes = async (url: string): Promise<CookNoteView[]> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Couldn't load cook notes");
  return res.json();
};

/** The dish's cook notes on its recipe page, newest first. Owner-only. */
export function CookNotes({
  userId,
  dish,
  recipeId,
}: {
  userId: string;
  dish: string;
  recipeId: string;
}) {
  const { data: notes, mutate } = useSWR(cookNoteKey(userId, dish, recipeId), fetchNotes);
  const [editing, setEditing] = useState<(CookNoteEdit & { id: string }) | null>(null);

  if (!notes?.length) return null;

  const send = async (id: string, init: RequestInit) => {
    try {
      const res = await fetch(`/api/cook-note/${id}`, init);
      if (!res.ok) throw new Error("Request failed");
      await mutate();
      return true;
    } catch (err) {
      console.error("[CookNotes] change error:", err);
      toast.error("Couldn't change that note. Try again?");
      return false;
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    const ok = await send(editing.id, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tags: editing.tags, text: editing.text.trim() }),
    });
    if (ok) setEditing(null);
  };

  return (
    <section className="mt-9">
      <SectionHeading className="mb-4">Your cook notes</SectionHeading>
      <ul className="list-none p-0 border-t border-border">
        {notes.map((note) => (
          <li key={note.id} className="py-3 border-b border-dashed border-border">
            {editing?.id === note.id ? (
              <CookNoteForm
                value={editing}
                onChange={(value) => setEditing({ ...value, id: note.id })}
                onSave={saveEdit}
                onCancel={() => setEditing(null)}
                cancelLabel="Cancel"
              />
            ) : (
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  {note.tags.length > 0 && (
                    <p className="font-sans text-xs font-semibold text-muted-foreground">
                      {note.tags.join(" · ")}
                    </p>
                  )}
                  {note.text && (
                    <p className="font-display text-emphasis text-foreground break-words">
                      {note.text}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Edit note"
                  onClick={() => setEditing({ id: note.id, tags: note.tags, text: note.text })}
                  className={ICON_BUTTON_CLASS}
                >
                  <Pencil className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label="Delete note"
                  onClick={() => send(note.id, { method: "DELETE" })}
                  className={ICON_BUTTON_CLASS}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
