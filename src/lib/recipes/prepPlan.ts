import { scaleAmount } from "@/features/Recipe/scaleAmount";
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

/**
 * Where a group's food goes once it's cut, as an instruction. A bare container
 * name above a chopping job reads as "chop inside the bowl". Food left on the
 * board has to make room when there is more prep after it.
 */
export function prepPlaceLine(group: PrepGroup, plan: PrepGroup[]): string | undefined {
  if (!group.bowl) return undefined;
  const name = group.bowl.charAt(0).toLowerCase() + group.bowl.slice(1);
  if (/board/i.test(name)) {
    const last = group.tasks[group.tasks.length - 1].index;
    const more = plan.some((other) => other.tasks.some((task) => task.index > last));
    // Permission, not an order: a bowl is fine too.
    return `No bowl needed, ${more ? "push it to one side of the board" : "can stay on the board"}`;
  }
  const preposition = /plate|tray|rack/i.test(name) ? "on" : "in";
  // "small bowl 2" is a name; a pot or serving dish is the one already in mind.
  const article = /\d$/.test(name)
    ? ""
    : /\b(pot|pan|wok|cooker|blender|serving)\b/i.test(name)
      ? "the "
      : /^[aeiou]/i.test(name)
        ? "an "
        : "a ";
  return `Then put ${preposition} ${article}${name}`;
}

// Words just before an ingredient that mean "not all of it", e.g. "half the
// ginger", "a splash of water". A written number already says how much. These
// stop at "and", a comma or a semicolon, so they never reach the next ingredient.
const PARTIAL_BEFORE =
  /(\d|[¼½¾⅓⅔]|\b(half|quarter|third|some|most|rest|remaining|reserved|little|bit|pinch|splash|dash|drizzle|knob|(a|an|one|two|three|few) \w+ of)\b)(?:(?!\band\b)[^,;]){0,20}$/i;
const FRACTION_BEFORE = /\b(half|a quarter|quarter|a third|third)( of)? the (?:(?!\band\b)[^,;]){0,20}$/i;
const REST_BEFORE = /\b(the )?(rest|remaining|remainder)( of)?( the)? (?:(?!\band\b)[^,;]){0,20}$/i;
const FRACTIONS: Record<string, number> = { half: 1 / 2, quarter: 1 / 4, third: 1 / 3 };

const fractionBefore = (before: string) => {
  const word = FRACTION_BEFORE.exec(before)?.[1].replace(/^a /i, "").toLowerCase();
  return word ? FRACTIONS[word] : undefined;
};

function toNumber(amount: string): number | undefined {
  const s = amount.trim();
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(s);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = /^(\d+)\/(\d+)$/.exec(s);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : undefined;
}

// A share of the total, kept as a plain number so servings scaling still works.
function share(total: RecipeStepUse, fraction: number): RecipeStepUse[] {
  const value = total.amount ? toNumber(total.amount) : undefined;
  if (value === undefined || fraction <= 0 || fraction >= 1) return [];
  return [{ ...total, amount: String(Math.round(value * fraction * 100) / 100) }];
}

const MIXING = /^\W*(mix|whisk|stir|combine|blend|beat|pound|marinate|season|toss|rub|dissolve)\b/i;

const mention = (text: string, name: string) =>
  new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").exec(text);

/**
 * The amounts that are safe to print beside a prep task. A wrong amount ruins
 * the dish, so anything ambiguous is left out:
 *
 * - An ingredient only this task and one step touch, or that is chopped and then
 *   goes into a single mix: its total.
 * - "Half the ginger": half the total; "the rest of the ginger": the remainder.
 * - Otherwise, the amount its step says goes in there (`uses`), when no other
 *   task for that step shares it. If a chopping task is the only prep for an
 *   ingredient split across steps, neither number is right, so show none.
 */
export function prepTaskUses(
  task: PrepTask,
  plan: PrepGroup[],
  steps: RecipeStep[],
  totals: RecipeStepUse[],
): RecipeStepUse[] {
  const stepIndex = plan.find((group) => group.tasks.includes(task))?.step;

  return totals.flatMap((total) => {
    const { name } = total;
    const found = mention(task.text, name);
    if (!found) return [];
    // "Rinse until the water runs clear" is not an amount of water.
    if (/\bwater\b/i.test(name) && !MIXING.test(task.text)) return [];
    const sameName = (use: RecipeStepUse) => use.name.toLowerCase() === name.toLowerCase();
    const sharing = plan.filter((group) => group.tasks.some((t) => mention(t.text, name)));
    const tasks = sharing.flatMap((group) => group.tasks.filter((t) => mention(t.text, name)));
    const before = (t: PrepTask) => t.text.slice(0, mention(t.text, name)!.index);

    // "Slice half the ginger": half of the listed total. "Grate the rest of the
    // ginger": what the other task leaves, when exactly one other task took a share.
    const fraction = fractionBefore(before(task));
    if (fraction) return share(total, fraction);
    if (REST_BEFORE.test(before(task))) {
      const others = tasks.filter((t) => t !== task).map((t) => fractionBefore(before(t)));
      return others.length === 1 && others[0] ? share(total, 1 - others[0]) : [];
    }
    if (PARTIAL_BEFORE.test(before(task))) return [];
    const stepsUsing = steps.filter((step) => step.uses?.some(sameName)).length;

    // Salt and water are also added along the way, so a step that mentions them
    // takes a share of the total even when it doesn't list an amount.
    const addedLater =
      /\b(salt|water)\b/i.test(name) &&
      steps.some((step) => mention(step.body, name) || step.uses?.some(sameName));
    if (tasks.length === 1 && stepsUsing <= 1 && !addedLater) return [total];

    // Chopped (soaked, drained…) and then mixed into one paste: every one of
    // those jobs handles all of it. The chopping may have no bowl of its own.
    const intoOneMix =
      new Set(sharing.map((group) => group.step).filter((step) => step !== undefined)).size === 1 &&
      tasks.filter((t) => MIXING.test(t.text)).length === 1 &&
      tasks.every((t) => !PARTIAL_BEFORE.test(before(t)));
    if (intoOneMix && stepsUsing <= 1 && !addedLater) return [total];

    if (stepIndex === undefined) return [];
    const inThisStep = sharing
      .filter((group) => group.step === stepIndex)
      .flatMap((group) => group.tasks.filter((t) => mention(t.text, name)));
    if (inThisStep.length !== 1) return [];
    if (tasks.length === 1 && !MIXING.test(task.text)) return [];
    const use = steps[stepIndex].uses?.find(sameName);
    return use ? [use] : [];
  });
}

/**
 * A prep task as printed. A share of something measured is written as the
 * amount itself ("Slice 50 g ginger"), because "half the ginger (50 g)" reads
 * as if 50 g were the whole lot.
 */
export function prepTaskLine(
  task: PrepTask,
  plan: PrepGroup[],
  steps: RecipeStep[],
  totals: RecipeStepUse[],
  ratio: number,
): { text: string; uses: RecipeStepUse[] } {
  let text = task.text;
  const uses = prepTaskUses(task, plan, steps, totals).filter((use) => {
    const found = use.unit && use.amount ? mention(text, use.name) : null;
    if (!found) return true;
    const before = text.slice(0, found.index);
    const phrase = FRACTION_BEFORE.exec(before) ?? REST_BEFORE.exec(before);
    if (!phrase) return true;

    const amount = `${scaleAmount(use.amount, ratio)} ${use.unit}`;
    const words = REST_BEFORE.test(phrase[0]) ? `the remaining ${amount} ` : `${amount} `;
    // Only the share words go; an adjective such as "fresh" stays.
    const rewritten = phrase[0].replace(
      /^(the )?(half|a quarter|quarter|a third|third|rest|remaining|remainder)( of)?( the)? /i,
      words,
    );
    text = text.slice(0, phrase.index) + rewritten + text.slice(found.index);
    if (phrase.index === 0) text = text[0].toUpperCase() + text.slice(1);
    return false;
  });
  return { text, uses };
}
