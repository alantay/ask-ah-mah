"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { InventoryItem, KITCHEN_NOTE_MAX } from "@/lib/inventory/schemas";
import { Pencil } from "lucide-react";
import { useState } from "react";

interface InventoryItemRowProps {
  item: InventoryItem;
  onRemove: (itemName: string) => void;
  selectionMode?: boolean;
  selected?: boolean;
  onToggle?: (itemId: string) => void;
  /** Resolves false when the save failed, so the typed note stays open. */
  onSaveNote?: (itemId: string, note: string) => Promise<boolean>;
}

const ICON_BUTTON =
  "shrink-0 w-11 h-11 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 focus-visible:outline-2 focus-visible:outline-ring transition-opacity cursor-pointer";

export function InventoryItemRow({
  item,
  onRemove,
  selectionMode = false,
  selected = false,
  onToggle,
  onSaveNote,
}: InventoryItemRowProps) {
  // null = not editing
  const [draft, setDraft] = useState<string | null>(null);
  const noteable = item.type === "kitchenware" && !!onSaveNote;

  const saveNote = async () => {
    if (draft !== null && (await onSaveNote?.(item.id, draft))) setDraft(null);
  };

  const qty =
    item.quantity && item.unit
      ? `${item.quantity} ${item.unit}`
      : item.quantity
        ? `${item.quantity}`
        : item.unit
          ? item.unit
          : "";

  if (selectionMode) {
    return (
      <li
        role="checkbox"
        aria-checked={selected}
        tabIndex={0}
        onClick={() => onToggle?.(item.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle?.(item.id);
          }
        }}
        className={cn(
          "flex items-center gap-2.5 py-1.5 border-b border-dotted border-border last:border-0 cursor-pointer select-none transition-colors focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2",
          selected && "text-foreground",
        )}
      >
        <span
          className={cn(
            "shrink-0 w-4 h-4 rounded border flex items-center justify-center transition-colors",
            selected
              ? "bg-primary border-primary text-primary-foreground"
              : "border-border bg-transparent",
          )}
        >
          {selected && (
            <svg width="9" height="9" viewBox="0 0 10 10" fill="none">
              <path
                d="M1.5 5L4 7.5L8.5 2.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </span>
        <span className="font-display text-emphasis leading-snug flex items-baseline gap-1.5 min-w-0 flex-1">
          <span className="truncate">{item.name}</span>
        </span>
        {qty && (
          <span className="font-mono text-micro text-ink-faint tabular-nums shrink-0">
            {qty}
          </span>
        )}
      </li>
    );
  }

  return (
    <li className="group flex items-baseline gap-2 py-1.5 border-b border-dotted border-border last:border-0">
      <div className="min-w-0 flex-1">
        <span className="block font-display text-emphasis text-foreground leading-snug break-words">
          {item.name}
        </span>
        {draft === null ? (
          item.note && (
            <span className="block text-xs text-muted-foreground break-words">
              {item.note}
            </span>
          )
        ) : (
          <form
            className="mt-1 flex flex-wrap justify-end gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              saveNote();
            }}
          >
            <input
              autoFocus
              aria-label={`Kitchen note for ${item.name}`}
              value={draft}
              maxLength={KITCHEN_NOTE_MAX}
              placeholder="e.g. runs hot even on low"
              onChange={(e) => setDraft(e.target.value)}
              className="w-full rounded-md border border-input bg-transparent px-2 py-1.5 text-base md:text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Save
            </Button>
          </form>
        )}
      </div>
      {qty && (
        <span className="font-mono text-micro text-ink-faint tabular-nums shrink-0 group-hover:opacity-30 sm:group-hover:opacity-30 transition-opacity">
          {qty}
        </span>
      )}
      {noteable && (
        <button
          onClick={() => setDraft(item.note ?? "")}
          aria-label={`Note for ${item.name}`}
          className={ICON_BUTTON}
        >
          <Pencil className="size-3" />
        </button>
      )}
      <button
        onClick={() => onRemove(item.name)}
        aria-label={`Remove ${item.name}`}
        className={cn(ICON_BUTTON, "-mr-1")}
      >
        <svg width="11" height="11" viewBox="0 0 16 16" fill="none">
          <path
            d="M3 3l10 10M13 3L3 13"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </li>
  );
}
