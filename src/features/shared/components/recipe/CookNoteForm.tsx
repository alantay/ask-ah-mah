"use client";

import { Button } from "@/components/ui/button";
import { COOK_NOTE_MAX_TEXT, COOK_NOTE_TAGS, type CookNoteEdit } from "@/lib/cookNotes/schemas";
import { cn } from "@/lib/utils";

const TAG_CLASS =
  "min-h-9 px-3 rounded-full border font-sans text-xs font-semibold cursor-pointer transition-colors";

/** One-tap tags plus free text, for writing or editing a cook note. */
export function CookNoteForm({
  value,
  onChange,
  onSave,
  onCancel,
  cancelLabel,
  saving = false,
}: {
  value: CookNoteEdit;
  onChange: (value: CookNoteEdit) => void;
  onSave: () => void;
  onCancel: () => void;
  cancelLabel: string;
  saving?: boolean;
}) {
  const toggle = (tag: CookNoteEdit["tags"][number]) =>
    onChange({
      ...value,
      tags: value.tags.includes(tag)
        ? value.tags.filter((t) => t !== tag)
        : [...value.tags, tag],
    });
  const empty = value.tags.length === 0 && !value.text.trim();

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap gap-1.5">
        {COOK_NOTE_TAGS.map((tag) => {
          const on = value.tags.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(tag)}
              className={cn(
                TAG_CLASS,
                on
                  ? "bg-jade border-jade text-white"
                  : "bg-card border-border text-foreground hover:bg-muted/50",
              )}
            >
              {tag}
            </button>
          );
        })}
      </div>
      <textarea
        value={value.text}
        onChange={(e) => onChange({ ...value, text: e.target.value })}
        maxLength={COOK_NOTE_MAX_TEXT}
        rows={2}
        aria-label="Anything to remember next time?"
        placeholder="Anything to remember next time?"
        className="w-full rounded-lg border border-border bg-card px-3 py-2 font-sans text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
      />
      <div className="flex items-center gap-2">
        <Button type="button" variant="ctaDeep" size="sm" onClick={onSave} disabled={empty || saving}>
          Save note
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {cancelLabel}
        </Button>
      </div>
    </div>
  );
}
