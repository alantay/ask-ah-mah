"use client";

import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

/** A tappable checklist line for the screens read with wet hands. */
export function TickRow({ checked, onToggle, children }: { checked: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <li className="border-b border-dashed border-border last:border-none">
      <label className="relative flex min-h-12 cursor-pointer select-none items-center gap-3 py-2.5">
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          className="peer absolute inset-0 size-full cursor-pointer opacity-0"
        />
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-jade/40",
            checked ? "border-jade bg-jade text-white" : "border-border bg-card text-transparent",
          )}
        >
          <Check className="size-4" strokeWidth={3} aria-hidden />
        </span>
        <span
          className={cn(
            "flex-1 font-display text-lg leading-snug",
            checked ? "text-muted-foreground line-through" : "text-foreground",
          )}
        >
          {children}
        </span>
      </label>
    </li>
  );
}
