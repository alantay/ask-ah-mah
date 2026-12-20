"use client";

import { StepBody } from "@/features/shared/components/recipe";
import { wholeAmountUses, type PrepGroup } from "@/lib/recipes/prepPlan";
import type { RecipeStep, RecipeStepUse } from "@/lib/recipes/schemas";
import { cn } from "@/lib/utils";
import { Check, Zap } from "lucide-react";

interface PrepScreenProps {
  groups: PrepGroup[];
  steps: RecipeStep[];
  uses: RecipeStepUse[];
  ratio: number;
  done: number[];
  onToggle: (index: number) => void;
}

/** All prep on one page, grouped by what goes into the pan together. */
export function PrepScreen({ groups, steps, uses, ratio, done, onToggle }: PrepScreenProps) {
  const prep = groups.flatMap((group) => group.tasks.map((task) => task.text));
  const hasBowls = groups.some((group) => group.bowl);

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => {
        const step = group.step === undefined ? undefined : steps[group.step];
        return (
          <section
            key={group.tasks[0].index}
            className="rounded-xl border border-border bg-card px-4 pt-3 pb-1 shadow-[0_1px_0_var(--border-soft)]"
          >
            {hasBowls && (
              <header className="border-b border-dashed border-border pb-2">
                <h3 className="font-display text-lg font-semibold leading-tight text-foreground first-letter:uppercase">
                  {group.bowl ?? "No bowl needed"}
                </h3>
                {step && (
                  <p className="mt-0.5 font-sans text-xs text-muted-foreground">
                    Goes in at step {group.step! + 1}: {step.title}
                  </p>
                )}
                {step?.fast && (
                  <p className="mt-1 flex items-center gap-1 font-sans text-xs font-semibold text-primary">
                    <Zap className="size-3.5 shrink-0" aria-hidden />
                    No time to chop once this step starts
                  </p>
                )}
              </header>
            )}
            <ul className="m-0 list-none p-0">
              {group.tasks.map((task) => {
                const isDone = done.includes(task.index);
                return (
                  <li key={task.index} className="border-b border-dashed border-border last:border-none">
                    <label className="relative flex min-h-12 cursor-pointer select-none items-center gap-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={isDone}
                        onChange={() => onToggle(task.index)}
                        className="peer absolute inset-0 size-full cursor-pointer opacity-0"
                      />
                      <span
                        className={cn(
                          "flex size-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-jade/40",
                          isDone ? "border-jade bg-jade text-white" : "border-border bg-card text-transparent",
                        )}
                      >
                        <Check className="size-4" strokeWidth={3} aria-hidden />
                      </span>
                      <span
                        className={cn(
                          "font-display text-lg leading-snug",
                          isDone ? "text-muted-foreground line-through" : "text-foreground",
                        )}
                      >
                        <StepBody body={task.text} uses={wholeAmountUses(task.text, prep, steps, uses)} ratio={ratio} quantityDisplay="inline" />
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
