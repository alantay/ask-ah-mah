"use client";

import type { RecipeStepUse } from "@/lib/recipes/schemas";
import { scaleAmount } from "./scaleAmount";
import { TickRow } from "./TickRow";

interface GatherScreenProps {
  ingredients: RecipeStepUse[];
  tools: string[];
  ratio: number;
  /** Ticked positions, counting ingredients first and then tools. */
  done: number[];
  onToggle: (index: number) => void;
}

const CARD_CLASS = "rounded-xl border border-border bg-card px-4 pt-3 pb-1 shadow-[0_1px_0_var(--border-soft)]";
const CARD_HEADING_CLASS = "border-b border-dashed border-border pb-2 font-display text-lg font-semibold leading-tight text-foreground";

/** Everything to put on the table before any chopping. */
export function GatherScreen({ ingredients, tools, ratio, done, onToggle }: GatherScreenProps) {
  const sections = [
    {
      title: "Ingredients",
      rows: ingredients.map((use) => ({
        name: use.name,
        amount: use.amount ? `${scaleAmount(use.amount, ratio)}${use.unit ? ` ${use.unit}` : ""}` : use.text,
      })),
      offset: 0,
    },
    { title: "Tools", rows: tools.map((name) => ({ name, amount: undefined })), offset: ingredients.length },
  ];

  return (
    <div className="flex flex-col gap-4">
      {sections.map(({ title, rows, offset }) =>
        rows.length === 0 ? null : (
          <section key={title} className={CARD_CLASS}>
            <h3 className={CARD_HEADING_CLASS}>{title}</h3>
            <ul className="m-0 list-none p-0">
              {rows.map((row, i) => (
                <TickRow key={offset + i} checked={done.includes(offset + i)} onToggle={() => onToggle(offset + i)}>
                  <span className="flex justify-between gap-3">
                    <span className="first-letter:uppercase">{row.name}</span>{" "}
                    {row.amount && <span className="shrink-0 tabular-nums">{row.amount}</span>}
                  </span>
                </TickRow>
              ))}
            </ul>
          </section>
        ),
      )}
    </div>
  );
}
