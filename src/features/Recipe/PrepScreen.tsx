"use client";

import { StepBody } from "@/features/shared/components/recipe";
import { prepPlaceLine, prepTaskLine, type PrepGroup } from "@/lib/recipes/prepPlan";
import type { RecipeStep, RecipeStepUse } from "@/lib/recipes/schemas";
import { CornerDownRight, Zap } from "lucide-react";
import { TickRow } from "./TickRow";

interface PrepScreenProps {
  groups: PrepGroup[];
  steps: RecipeStep[];
  uses: RecipeStepUse[];
  ratio: number;
  done: number[];
  onToggle: (index: number) => void;
}

/** All prep on one page, grouped by the step it goes into. */
export function PrepScreen({ groups, steps, uses, ratio, done, onToggle }: PrepScreenProps) {
  const hasBowls = groups.some((group) => group.bowl);

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => {
        const step = group.step === undefined ? undefined : steps[group.step];
        const place = prepPlaceLine(group, groups);
        return (
          <section
            key={group.tasks[0].index}
            className="rounded-xl border border-border bg-card px-4 pt-3 pb-1 shadow-[0_1px_0_var(--border-soft)]"
          >
            {hasBowls && (
              <header className="border-b border-dashed border-border pb-2">
                <h3 className="font-display text-lg font-semibold leading-tight text-foreground">
                  {step ? `For step ${group.step! + 1}: ${step.title}` : "Other prep"}
                </h3>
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
                const line = prepTaskLine(task, groups, steps, uses, ratio);
                return (
                  <TickRow key={task.index} checked={done.includes(task.index)} onToggle={() => onToggle(task.index)}>
                    <StepBody body={line.text} uses={line.uses} ratio={ratio} quantityDisplay="inline" />
                  </TickRow>
                );
              })}
            </ul>
            {place && (
              <p className="flex items-center gap-1.5 border-t border-dashed border-border pt-2 pb-1.5 font-sans text-sm font-semibold text-muted-foreground">
                <CornerDownRight className="size-4 shrink-0" aria-hidden />
                {place}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
