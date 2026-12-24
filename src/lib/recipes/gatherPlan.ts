import { buildPrepPlan } from "./prepPlan";
import type { RecipeStep, RecipeStepUse } from "./schemas";

// Tap water isn't something to put on the table; water chestnuts are.
const TAP_WATER = /^((tap|hot|cold|warm|boiling|iced?)\s+)*water\b(?!\s+(chestnut|spinach|cress))/i;
const APPLIANCES = ["ninja foodi", "pressure cooker", "rice cooker", "air fryer", "food processor", "mortar", "blender", "steamer", "oven", "wok", "pot", "pan"];
const VESSEL = /\b(pot|pan|wok|cooker)\b/i;

/**
 * What to put on the table before touching anything: every ingredient, then the
 * tools. Recipes have no equipment field, so tools are the bowls the steps name
 * plus any appliance the text mentions.
 */
export function gatherPlan(totals: RecipeStepUse[], prep: string[], steps: RecipeStep[]) {
  const ingredients = totals.filter((use) => !TAP_WATER.test(use.name));
  const tools = [...new Set(buildPrepPlan(prep, steps).flatMap((group) => group.bowl ?? []))];
  const text = [...prep, ...steps.map((step) => step.body)].join("\n");
  for (const name of APPLIANCES) {
    if (!new RegExp(`\\b${name}\\b`, "i").test(text)) continue;
    // "the pot" or "the pan" is usually the one already listed.
    const covered = name === "pot" || name === "pan"
      ? tools.some((tool) => VESSEL.test(tool))
      : tools.some((tool) => tool.toLowerCase().includes(name));
    if (!covered) tools.push(name);
  }
  return { ingredients, tools };
}
