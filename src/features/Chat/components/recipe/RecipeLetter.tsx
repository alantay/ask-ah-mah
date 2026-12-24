"use client";


import { Button } from "@/components/ui/button";
import { ingredientsToUses } from "@/lib/recipes/ingredientUses";
import { RecipeBlock } from "@/lib/recipes/schemas";
import { cn } from "@/lib/utils";
import { TimerIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CookingMode, ServingsStepper } from "@/features/Recipe";
import { DottedList, Eyebrow, StepList } from "@/features/shared/components/recipe";
import { toast } from "sonner";
import { ScaledNum, scaleAmount, formatRecipeAsText } from "@/features/Recipe";

export interface RecipeLetterProps {
  // Partial during progressive reveal — fields fill in as the JSON streams.
  recipe: Partial<RecipeBlock>;
  onSave?: (recipe: RecipeBlock) => void;
  isSaved?: boolean;
  // Cooked marker for the last-step "I made this" checkbox in cooking mode (ADR-0020).
  cooked?: boolean;
  onCookedChange?: (cooked: boolean) => void;
  // While true the recipe is still streaming: arrays may be incomplete and all
  // interactivity (stepper, save, cook) is suppressed.
  isStreaming?: boolean;
}

export function RecipeLetter({
  recipe,
  onSave,
  isSaved,
  isStreaming = false,
  cooked,
  onCookedChange,
}: RecipeLetterProps) {
  // Streaming partials may be missing arrays entirely; default them so the
  // same render path serves both the live and the final view (ADR-0009).
  const title = recipe.title ?? "";
  const ingredients = recipe.ingredients ?? [];
  const prep = recipe.prep;
  const steps = recipe.steps ?? [];
  const baseServings = recipe.baseServings ?? 1;

  const [servings, setServings] = useState(baseServings);
  const [cooking, setCooking] = useState(false);
  const [cookingStep, setCookingStep] = useState(0);
  const [prepDone, setPrepDone] = useState<number[]>([]);
  const [gathered, setGathered] = useState<number[]>([]);
  const startCookingRef = useRef<HTMLButtonElement | null>(null);
  const wasCooking = useRef(false);
  useEffect(() => {
    if (wasCooking.current && !cooking) startCookingRef.current?.focus();
    wasCooking.current = cooking;
  }, [cooking]);
  // While streaming the stepper is hidden and baseServings may still be filling
  // in, so show amounts as authored (ratio 1) rather than briefly mis-scaling.
  const ratio = isStreaming ? 1 : servings / baseServings;

  const copyRecipe = () => {
    const text = formatRecipeAsText(
      {
        title,
        description: recipe.description,
        totalTimeMinutes: recipe.totalTimeMinutes,
        baseServings,
        ingredients,
        prep,
        steps,
        notes: recipe.notes,
      },
      servings,
    );
    navigator.clipboard.writeText(text).then(
      () => toast.success("Recipe copied — paste it anywhere."),
      () => toast.error("Aiyah, couldn't copy — try again?"),
    );
  };

  const timeLabel = recipe.totalTimeMinutes
    ? `${recipe.totalTimeMinutes} min`
    : null;

  const canCook = !isStreaming && steps.length > 0;

  // Shared shape for the lightweight secondary actions so copy/save
  // line up at one height and padding.
  const secondaryAction =
    "inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg font-sans text-xs font-semibold transition-colors cursor-pointer";

  if (cooking) {
    return (
      <CookingMode
        title={title}
        steps={steps}
        prep={prep}
        initialStep={cookingStep}
        onStepChange={setCookingStep}
        initialPrepDone={prepDone}
        onPrepDoneChange={setPrepDone}
        initialGathered={gathered}
        onGatheredChange={setGathered}
        onExit={() => setCooking(false)}
        onFinish={() => {
          setCookingStep(0);
          setPrepDone([]);
          setGathered([]);
          setCooking(false);
        }}
        cooked={cooked}
        onCookedChange={onCookedChange}
        servingsRatio={ratio}
        prepUses={ingredientsToUses(ingredients)}
      />
    );
  }

  const closenessLabel =
    recipe.closeness === "close"
      ? "Right now"
      : recipe.closeness === "stretch"
        ? "Worth a small trip"
        : null;

  return (
    <div className="border-y border-border-soft px-4 sm:px-[26px] pt-5 pb-[22px] relative">
      {/* Cook-With closeness caption */}
      {closenessLabel && (
        <div className="mb-3">
          <span className="inline-flex items-center gap-1 font-sans text-eyebrow font-bold tracking-eyebrow uppercase px-2 py-0.5 rounded-full border border-dashed border-primary/40 text-primary bg-primary/5">
            {recipe.closeness === "close" ? "✓" : "↗"} {closenessLabel}
          </span>
        </div>
      )}
      {/* Title */}
      <div className="font-display text-3xl font-semibold text-foreground leading-[1.05] tracking-tight mb-2">
        {title}
      </div>

      {/* Description */}
      {recipe.description && (
        <div className="font-display italic text-sm text-muted-foreground leading-relaxed mb-3">
          {recipe.description}
        </div>
      )}

      {timeLabel && (
        <div className="mb-4 pb-3 border-b border-dashed border-border text-muted-foreground">
          <span className="font-mono text-xs flex items-center gap-1">
            <TimerIcon className="w-3.5 h-3.5" />
            {timeLabel}
          </span>
        </div>
      )}

      {/* Ingredients — neat 2-column grid card */}
      {ingredients.length > 0 && (
        <div className="mb-5.5">
          <div className="flex items-center justify-between mb-2">
            <Eyebrow className="text-muted-foreground">What to gather</Eyebrow>
            {!isStreaming && (
              <div className="flex items-center gap-1.5">
                <Eyebrow>Servings</Eyebrow>
                <ServingsStepper
                  servings={servings}
                  onDecrement={() => setServings((s) => Math.max(1, s - 1))}
                  onIncrement={() => setServings((s) => s + 1)}
                />
              </div>
            )}
          </div>
          <div className="bg-card border border-border rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-4.5 gap-y-1 shadow-[0_1px_0_var(--border-soft)]">
            {ingredients.map((ing, i) => {
              const scaledAmt = ing.amount
                ? scaleAmount(ing.amount, ratio)
                : "";
              const amountLabel = scaledAmt
                ? `${scaledAmt}${ing.unit ? " " + ing.unit : ""}`
                : "";
              const isLastTwo = i >= ingredients.length - 2;
              return (
                <div
                  key={i}
                  className={cn(
                    "flex items-baseline gap-2 py-1.5 border-b border-dashed border-border",
                    isLastTwo && "border-none",
                  )}
                >
                  <span className="flex-[0_0_72px] font-mono text-dense font-semibold text-foreground text-right tabular-nums whitespace-nowrap">
                    {amountLabel ? <ScaledNum>{amountLabel}</ScaledNum> : ""}
                  </span>
                  <span className="flex-1 font-display text-emphasis text-foreground">
                    {ing.name}
                    {ing.note && (
                      <span className="text-muted-foreground italic text-xs">
                        , {ing.note}
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Before you start — mise en place */}
      {prep && prep.length > 0 && (
        <div className="mb-5">
          <Eyebrow className="text-muted-foreground block mb-2">Before you start</Eyebrow>
          <DottedList items={prep} uses={ingredientsToUses(ingredients)} ratio={ratio} />
        </div>
      )}

      {/* Steps — each step a conversational bubble with a numbered ink-stamp */}
      {steps.length > 0 && <StepList steps={steps} marker="stamp" ratio={ratio} />}

      {/* Notes — whole-dish asides (make-ahead, storage, serving) */}
      {recipe.notes && recipe.notes.length > 0 && (
        <div className="mt-5">
          <Eyebrow className="text-muted-foreground block mb-2">Notes</Eyebrow>
          <DottedList items={recipe.notes} />
        </div>
      )}

      {/* Action bar — utility + save on the left, the primary action on the right. */}
      {!isStreaming && (onSave || canCook) && (
        <div className="flex items-center gap-2 pt-3.5 mt-4.5 border-t border-dashed border-border">
          <button
            onClick={copyRecipe}
            aria-label="Copy recipe"
            title="Copy recipe"
            className={cn(
              secondaryAction,
              "w-9 px-0 text-muted-foreground border border-border bg-card shadow-[0_1px_0_var(--border-soft)] hover:bg-muted/50 hover:text-foreground",
            )}
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
              <rect x="5" y="2" width="9" height="12" rx="1.5" stroke="currentColor" strokeWidth="1.4"/>
              <path d="M5 4H3.5A1.5 1.5 0 0 0 2 5.5v9A1.5 1.5 0 0 0 3.5 16h7A1.5 1.5 0 0 0 12 14.5V13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
            </svg>
          </button>
          {onSave && (
            isSaved ? (
              <span
                className={cn(
                  secondaryAction,
                  "text-jade border border-border bg-card opacity-80 cursor-default",
                )}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2">
                  <path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-3-7 3z" />
                </svg>
                Saved
              </span>
            ) : (
              <button
                onClick={() => onSave(recipe as RecipeBlock)}
                className={cn(
                  secondaryAction,
                  "text-foreground border border-border bg-card shadow-[0_1px_0_var(--border-soft)] hover:bg-muted/50",
                )}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-3-7 3z" />
                </svg>
                Save to cookbook
              </button>
            )
          )}
          {canCook && (
            <Button
              variant="cta"
              ref={startCookingRef}
              onClick={() => setCooking(true)}
              className="ml-auto h-9 px-4 font-sans text-xs font-semibold gap-1.5"
            >
              <svg width="11" height="11" viewBox="0 0 16 16" fill="none" className="size-[11px]">
                <path d="M5 3l8 5-8 5V3z" fill="currentColor"/>
              </svg>
              Start cooking
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
