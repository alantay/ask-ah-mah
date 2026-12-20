import { z } from "zod";
import { CategorySchema } from "@/lib/inventory/schemas";

export const RecipeIngredientSchema = z.object({
  name: z.string().min(1),
  category: CategorySchema,
  amount: z.number().positive().optional(),
  unit: z.string().optional(),
  note: z.string().optional(),
});

export type RecipeIngredient = z.infer<typeof RecipeIngredientSchema>;

// A single ingredient's *partial* quantity consumed at one step (Step Uses —
// see CONTEXT.md). Not a link to the master ingredient row: a split-use
// ingredient (e.g. a slurry added at two steps) carries the amount used at
// THIS step only, never the master total. `amount`/`unit` scale with
// servings like the master list; `text` is a free-text fallback ("remaining",
// "to taste") rendered as-is, unscaled.
export const RecipeStepUseSchema = z.object({
  name: z.string(),
  amount: z.string().optional(),
  unit: z.string().optional(),
  text: z.string().optional(),
});
export type RecipeStepUse = z.infer<typeof RecipeStepUseSchema>;

// Prepped items that go into the pan together, so they can share one bowl.
// `prep` holds 0-based indices into the recipe's `prep` array.
export const RecipeBowlSchema = z.object({
  name: z.string(),
  prep: z.array(z.number()),
});

// Step in a structured recipe
export const RecipeStepSchema = z.object({
  title: z.string(),
  body: z.string(),
  tip: z.string().optional(),
  uses: z.array(RecipeStepUseSchema).optional(),
  // Both are presentational: a malformed value falls back to "absent" rather
  // than discarding the whole recipe.
  bowls: z.array(RecipeBowlSchema).optional().catch(undefined),
  fast: z.boolean().optional().catch(undefined), // no time to chop once it starts
});
export type RecipeStep = z.infer<typeof RecipeStepSchema>;

// Ingredient as emitted by the model (amounts as strings for scaling)
export const RecipeIngredientModelSchema = z.object({
  name: z.string(),
  // The model sometimes invents a category ("Dairy", "Seafood"). Treat it as
  // unset (saved as Misc) rather than losing the whole recipe card.
  category: CategorySchema.nullish().transform((v) => v ?? undefined).optional().catch(undefined),
  amount: z.string().nullish().transform((v) => v ?? undefined).optional(),   // string so "1 1/2" works
  unit: z.string().nullish().transform((v) => v ?? undefined).optional(),
  note: z.string().nullish().transform((v) => v ?? undefined).optional(),
});
export type RecipeIngredientModel = z.infer<typeof RecipeIngredientModelSchema>;

// Full structured recipe block (```recipe fenced JSON)
export const RecipeBlockSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
  totalTimeMinutes: z.number().optional(),
  baseServings: z.number(),
  ingredients: z.array(RecipeIngredientModelSchema),
  prep: z.array(z.string()).optional(),
  steps: z.array(RecipeStepSchema),
  // Whole-dish asides (make-ahead, storage, serving, pantry-independent
  // technique fallbacks). NOT pantry substitutions — those live on the
  // ingredient `note` and the "Ask Ah Mah for substitutions" affordance.
  notes: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  // Set by the model in Cook With What You Have (Mode 3) responses only.
  // "close" = 0–2 additions (UI: "Right now"); "stretch" = 3–4 additions (UI: "Worth a small trip").
  closeness: z.enum(["close", "stretch"]).optional(),
  // Explicit "I made this" marker (ADR-0020) — a recall flag, never inferred or scored.
  // Carried here only so saved recipes round-trip through updates; the create
  // path (saveRecipeFromBlock) ignores it, so a model-streamed block can never
  // stamp a recipe.
  cooked: z.boolean().optional(),
});
export type RecipeBlock = z.infer<typeof RecipeBlockSchema>;

// One option inside a ```suggestions block
export const SuggestionOptionSchema = z.object({
  id: z.string(),
  title: z.string(),
  blurb: z.string(),
  time: z.string(),
  tags: z.array(z.string()),
  keyIngredients: z.array(z.string()),
  note: z.string().optional(),
});
export type SuggestionOption = z.infer<typeof SuggestionOptionSchema>;

// Full ```suggestions block
export const SuggestionsBlockSchema = z.object({
  intro: z.string(),
  options: z.array(SuggestionOptionSchema),
});
export type SuggestionsBlockData = z.infer<typeof SuggestionsBlockSchema>;

// One option inside a ```clarify block. Single-select: tapping sends `label`
// back as the user's reply. `hint` is optional supporting text.
export const ClarifyOptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  hint: z.string().optional(),
});
export type ClarifyOption = z.infer<typeof ClarifyOptionSchema>;

// Full ```clarify block — Ah Mah asks one question, offers tappable options.
export const ClarifyBlockSchema = z.object({
  question: z.string(),
  options: z.array(ClarifyOptionSchema),
});
export type ClarifyBlockData = z.infer<typeof ClarifyBlockSchema>;

// ```gate block
export const GateSchema = z.object({
  recipeId: z.string(),
  title: z.string(),
  keyIngredients: z.array(z.string()),
});
export type GateData = z.infer<typeof GateSchema>;

export type Recipe = {
  userId: string;
  name: string;
  instructions: string;
  tags?: string[];
  recipeId?: string;
  baseServings: number;
  ingredients: RecipeIngredient[];
  prep?: string[];
  steps?: RecipeStep[];          // new: structured steps (null for legacy recipes)
  notes?: string[];              // whole-dish asides (make-ahead, storage, serving)
  description?: string;
  totalTimeMinutes?: number;
  createdAt?: Date;
  cooked?: boolean;
};

export type RecipeWithId = Recipe & {
  id: string;
};

// Structured change list returned by the tweak model alongside the updated recipe
export const ChangeKindSchema = z.enum([
  "title_updated",
  "description_updated",
  "tags_updated",
  "servings_updated",
  "time_updated",
  "ingredient_added",
  "ingredient_removed",
  "ingredient_changed",
  "step_added",
  "step_removed",
  "step_replaced",
  "prep_updated",
]);
export type ChangeKind = z.infer<typeof ChangeKindSchema>;

export const ChangeRefSchema = z.object({
  type: z.enum(["ingredient", "step"]),
  index: z.number().int().nonnegative(),
  basis: z.enum(["original", "workingDraft"]),
});
export type ChangeRef = z.infer<typeof ChangeRefSchema>;

export const ChangeEntrySchema = z.object({
  kind: ChangeKindSchema,
  // `ref` is a presentational locator (drives row highlighting for ingredient/step
  // changes only — prep and recipe-level changes have no highlight). The model
  // sometimes emits refs we don't model (e.g. `type: "prep"`); treat a malformed
  // ref as "no highlight" rather than discarding the entire valid tweak.
  ref: ChangeRefSchema.optional().catch(undefined),
  label: z.string(),
});
export type ChangeEntry = z.infer<typeof ChangeEntrySchema>;

// A Recipe Tweak returns a **patch** (ADR-0010), not the whole recipe: only the
// fields that changed, plus the change list. Every recipe field is optional;
// `changes` is always present. Presence is the signal — see `applyTweakPatch`.
export const TweakPatchSchema = z.strictObject({
  title: z.string().optional(),
  description: z.string().optional(),
  totalTimeMinutes: z.number().optional(),
  baseServings: z.number().optional(),
  ingredients: z.array(RecipeIngredientModelSchema).optional(),
  prep: z.array(z.string()).optional(),
  steps: z.array(RecipeStepSchema).optional(),
  tags: z.array(z.string()).optional(),
  closeness: z.enum(["close", "stretch"]).optional(),
  changes: z.array(ChangeEntrySchema),
});
export type TweakPatch = z.infer<typeof TweakPatchSchema>;

// Merge a Tweak Patch onto the working draft (pure). Presence-based:
//   key present  → replace that field (an empty array clears it)
//   key absent    → keep the working draft's value
// Arrays are replaced wholesale — the model returns the entire array if any
// element changed — so the client never applies indexed row ops (ADR-0010).
export function applyTweakPatch(workingDraft: RecipeBlock, patch: TweakPatch): RecipeBlock {
  const next: RecipeBlock = { ...workingDraft };
  if (patch.title !== undefined) next.title = patch.title;
  if (patch.description !== undefined) next.description = patch.description;
  if (patch.totalTimeMinutes !== undefined) next.totalTimeMinutes = patch.totalTimeMinutes;
  if (patch.baseServings !== undefined) next.baseServings = patch.baseServings;
  if (patch.ingredients !== undefined) next.ingredients = patch.ingredients;
  if (patch.prep !== undefined) next.prep = patch.prep;
  if (patch.steps !== undefined) next.steps = patch.steps;
  // Bowls point at prep by index, so new prep under old steps would mislabel them.
  else if (patch.prep !== undefined) next.steps = next.steps.map((s) => ({ ...s, bowls: undefined }));
  if (patch.tags !== undefined) next.tags = patch.tags;
  if (patch.closeness !== undefined) next.closeness = patch.closeness;
  return next;
}

const parseIngredientAmount = (amount: string | undefined) => {
  if (amount === undefined) return undefined;
  const parsed = parseFloat(amount);
  return Number.isNaN(parsed) ? undefined : parsed;
};

export function recipeBlockToRecipeWithId(block: RecipeBlock, base: RecipeWithId): RecipeWithId {
  return {
    ...base,
    name: block.title,
    description: block.description,
    totalTimeMinutes: block.totalTimeMinutes,
    baseServings: block.baseServings,
    ingredients: block.ingredients.map((i) => ({
      name: i.name,
      category: i.category ?? "Misc",
      amount: parseIngredientAmount(i.amount),
      unit: i.unit,
      note: i.note,
    })),
    prep: block.prep,
    steps: block.steps,
    notes: block.notes,
    tags: block.tags,
    cooked: block.cooked,
  };
}

export function recipeWithIdToBlock(r: RecipeWithId) {
  return {
    id: r.id,
    title: r.name,
    description: r.description ?? undefined,
    totalTimeMinutes: r.totalTimeMinutes ?? undefined,
    baseServings: r.baseServings,
    ingredients: r.ingredients.map((i) => ({
      name: i.name,
      category: i.category,
      amount: i.amount != null ? String(i.amount) : undefined,
      unit: i.unit,
      note: i.note,
    })),
    prep: r.prep,
    steps: r.steps ?? [],
    notes: r.notes,
    tags: r.tags,
    cooked: r.cooked,
  };
}
