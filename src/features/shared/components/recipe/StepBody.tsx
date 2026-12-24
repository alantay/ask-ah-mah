"use client";

import { useState } from "react";
import type { ReactNode } from "react";

import type { RecipeStepUse } from "@/lib/recipes/schemas";
import { scaleAmount } from "@/features/Recipe/scaleAmount";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * A step's prose `body`, with any word/phrase that names a Step Use (see
 * CONTEXT.md, ADR-0021) turned into an interactive hint: hover or tap shows
 * the quantity consumed at this step, scaled by `ratio` the same way the
 * master ingredient list scales. Cooking mode opts into visible, dynamically
 * scaled parenthetical quantities via `quantityDisplay="inline"`.
 *
 * `paragraphs` is for reading at the stove: one paragraph per sentence, with
 * times and temperatures in bold.
 *
 * Matching is best-effort and silent: a `use` whose `name` doesn't literally
 * appear in `body` (e.g. a later reference like "stir it in") just renders no
 * hint for that entry — no fallback chip, per ADR-0021's existing philosophy
 * that a missed quantity is a smaller failure than cluttering the prose.
 */
export function StepBody({
  body,
  uses,
  ratio = 1,
  quantityDisplay = "hint",
  paragraphs = false,
}: {
  body: string;
  uses?: RecipeStepUse[];
  ratio?: number;
  quantityDisplay?: "hint" | "inline";
  paragraphs?: boolean;
}) {
  const inline = quantityDisplay === "inline";
  const matches = findMatches(body, uses ?? []);

  const renderMatch = (match: Match) => {
    const name = body.slice(match.start, match.end);
    const label = formatUseLabel(match.use, ratio);
    if (!label) return name;
    if (!inline) return <UseHint key={match.start} label={label}>{name}</UseHint>;
    // "(1 piece)" tells the cook nothing; "egg (2 pieces)" is just "egg (2)".
    const count = /^pieces?$/i.test(match.use.unit ?? "") ? label.slice(0, label.lastIndexOf(" ")) : undefined;
    if (count === "1") return name;
    const amountFirst = /^water$/i.test(name) && READS_BEFORE_WATER.test(body.slice(0, match.start));
    return <span key={match.start}>{amountFirst ? `${label} ${name}` : `${name} (${count ?? label})`}</span>;
  };

  const renderRange = (from: number, to: number) => {
    const nodes: ReactNode[] = [];
    let cursor = from;
    const pushText = (end: number) => {
      const text = body.slice(cursor, end);
      if (!paragraphs) return nodes.push(text);
      text.split(TIME_OR_TEMPERATURE).forEach((part, i) => {
        // split() with a capture group puts the matches at the odd positions.
        if (part) nodes.push(i % 2 ? <strong key={`${cursor}-${i}`}>{part}</strong> : part);
      });
    };
    for (const match of matches) {
      if (match.start < from || match.start >= to) continue;
      pushText(match.start);
      nodes.push(renderMatch(match));
      cursor = match.end;
    }
    pushText(to);
    return nodes;
  };

  if (!paragraphs) return <>{renderRange(0, body.length)}</>;

  const breaks = [...body.matchAll(SENTENCE_BREAK)];
  const starts = [0, ...breaks.map((b) => b.index + b[0].length)];
  return (
    <>
      {starts.map((start, i) => (
        <p key={start} className="mb-4 last:mb-0">
          {renderRange(start, breaks[i]?.index ?? body.length)}
        </p>
      ))}
    </>
  );
}

const SENTENCE_BREAK = /(?<=[.!?])\s+(?=[A-Z])/g;
const TIME_OR_TEMPERATURE =
  /\b(\d+(?:\.\d+)?(?:(?:\s?[–-]\s?|\s+to\s+)\d+(?:\.\d+)?)?\s?(?:°\s?[CF]\b|(?:seconds?|secs?|minutes?|mins?|hours?|hrs?)\b))/g;
// Where "3 l water" still reads as English; "hot 3 l water" does not.
const READS_BEFORE_WATER = /(^|[,;:]\s*|\b(and|with|add|the|of)\s+)$/i;

function formatUseLabel(use: RecipeStepUse, ratio: number): string {
  if (use.amount) {
    return `${scaleAmount(use.amount, ratio)}${use.unit ? ` ${use.unit}` : ""}`;
  }
  return use.text ?? "";
}

type Match = { start: number; end: number; use: RecipeStepUse };

// First-fit, non-overlapping: each `use` claims the earliest occurrence of
// its `name` in `body` that no earlier use has already claimed.
function findMatches(body: string, uses: RecipeStepUse[]): Match[] {
  const claimed: Array<[number, number]> = [];
  const matches: Match[] = [];

  for (const use of uses) {
    if (!use.name) continue;
    const re = new RegExp(`\\b${escapeRegExp(use.name)}\\b`, "gi");
    let m: RegExpExecArray | null;
    while ((m = re.exec(body))) {
      const start = m.index;
      const end = start + m[0].length;
      const overlaps = claimed.some(([s, e]) => start < e && end > s);
      if (!overlaps) {
        matches.push({ start, end, use });
        claimed.push([start, end]);
        break;
      }
    }
  }

  return matches.sort((a, b) => a.start - b.start);
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function UseHint({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => setOpen(false)}
          onClick={(e) => {
            e.stopPropagation();
            setOpen((o) => !o);
          }}
          className="underline decoration-dotted decoration-muted-foreground/70 underline-offset-4 font-medium cursor-help"
        >
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="center"
        sideOffset={6}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="w-auto px-2.5 py-1 font-mono text-micro font-medium tabular-nums"
      >
        {label}
      </PopoverContent>
    </Popover>
  );
}
