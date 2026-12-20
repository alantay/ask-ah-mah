import type { RecipeStep, RecipeStepUse } from "./schemas";

export type PrepTask = { index: number; text: string };

export type PrepGroup = {
  /** Where the tasks end up. Absent when the recipe doesn't say. */
  bowl?: string;
  /** 0-based step the bowl goes in at. */
  step?: number;
  tasks: PrepTask[];
};

/**
 * Groups the flat prep list by what goes into the pan together. `prep` stays
 * the source of truth in work order; steps only point at it (`bowls[].prep`).
 * A task no bowl claims is still shown, so a bad or missing pointer can never
 * hide work. Recipes saved before bowls existed come back as one plain group.
 */
export function buildPrepPlan(prep: string[], steps: RecipeStep[]): PrepGroup[] {
  const claimed = new Set<number>();
  const groups: PrepGroup[] = [];

  steps.forEach((step, stepIndex) => {
    for (const bowl of step.bowls ?? []) {
      const indices = [...new Set(bowl.prep)]
        .filter((i) => prep[i] !== undefined && !claimed.has(i))
        .sort((a, b) => a - b);
      if (indices.length === 0) continue;
      indices.forEach((i) => claimed.add(i));
      groups.push({
        bowl: bowl.name,
        step: stepIndex,
        tasks: indices.map((index) => ({ index, text: prep[index] })),
      });
    }
  });

  const loose = prep
    .map((text, index) => ({ index, text }))
    .filter((task) => !claimed.has(task.index));
  if (loose.length > 0) groups.push({ tasks: loose });

  groups.sort((a, b) => a.tasks[0].index - b.tasks[0].index);

  // The model often calls several different bowls "small bowl". Number the
  // repeats so each can be told apart; a board or pot is the same one reused.
  const seen = new Map<string, number>();
  return groups.map((group) => {
    if (!group.bowl || !/bowl|plate/i.test(group.bowl)) return group;
    const key = group.bowl.toLowerCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return count > 1 ? { ...group, bowl: `${group.bowl} ${count}` } : group;
  });
}

const PARTIAL = /\d|[¼½¾⅓⅔]|\b(half|quarter|third|some|most|rest|remaining|reserved?|little|bit|pinch|splash|dash|drizzle|knob|(a|an|one|two|three|few) \w+ of)\b/i;

const mentions = (text: string, name: string) =>
  new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text);

/**
 * The ingredient totals that are safe to print beside a prep task. A total is
 * only right when the task uses the whole ingredient, so it is left out when
 * the task reads as partial, or the ingredient is used in another task or split
 * across steps. No amount beats a wrong one: the cook follows this while salting.
 */
export function wholeAmountUses(
  task: string,
  prep: string[],
  steps: RecipeStep[],
  totals: RecipeStepUse[],
): RecipeStepUse[] {
  if (PARTIAL.test(task)) return [];
  return totals.filter(({ name }) => {
    if (!mentions(task, name)) return false;
    if (/\b(water|salt)\b/i.test(name)) return false; // rinsing and seasoning: never the total
    const tasks = prep.filter((text) => mentions(text, name)).length;
    const stepsUsing = steps.filter((step) =>
      step.uses?.some((use) => use.name.toLowerCase() === name.toLowerCase()),
    ).length;
    return tasks === 1 && stepsUsing <= 1;
  });
}
