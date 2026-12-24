import { extractRecipeBlocks } from "@/lib/recipes/parseBlocks";
import { PROMPT_FRAGMENTS } from "@/lib/prompts/fragments";
import {
  ClarifyBlockSchema,
  RecipeBlockSchema,
} from "@/lib/recipes/schemas";
import { CHAT_SYSTEM_PROMPT } from "./constants";

// The system prompt carries a worked `recipe` example the model mirrors. If a
// prompt edit (e.g. the step-depth guidance, ADR-0011) drifts that example out
// of `RecipeBlockSchema`, the model is being shown an invalid shape — catch it
// here rather than in production.
describe("CHAT_SYSTEM_PROMPT recipe example", () => {
  it("still parses against RecipeBlockSchema", () => {
    const blocks = extractRecipeBlocks(CHAT_SYSTEM_PROMPT);
    const recipe = blocks.find((b) => b.kind === "recipe");

    expect(recipe).toBeDefined();
    expect(RecipeBlockSchema.safeParse(recipe!.payload).success).toBe(true);
  });

  it("keeps marinating in prep rather than repeating it in Method", () => {
    const blocks = extractRecipeBlocks(CHAT_SYSTEM_PROMPT);
    const recipe = blocks.find((b) => b.kind === "recipe");
    const parsed = RecipeBlockSchema.parse(recipe!.payload);

    expect(parsed.prep).toEqual(expect.arrayContaining([expect.stringMatching(/marinate/i)]));
    expect(parsed.steps.some((step) => /^marinate\b/i.test(step.title))).toBe(false);
  });

  it("retains the step-depth and no-quantity-in-step-bodies guidance", () => {
    // Cheap guard that the depth guidance survived future edits — both clauses
    // the issue requires must remain in the prompt.
    expect(CHAT_SYSTEM_PROMPT).toContain("Step depth is earned");
    expect(CHAT_SYSTEM_PROMPT).toContain("Never echo absolute quantities into step bodies");
    expect(CHAT_SYSTEM_PROMPT).toContain("Give each action exactly one home");
  });

  it("carries the shared comprehensible-voice fragment", () => {
    expect(CHAT_SYSTEM_PROMPT).toContain(PROMPT_FRAGMENTS.comprehensibleVoice);
  });

  it("carries the diagnostic balance-check fragment", () => {
    expect(CHAT_SYSTEM_PROMPT).toContain(PROMPT_FRAGMENTS.balanceCheck);
  });

  it("carries the distilled voice-stance fragment", () => {
    expect(CHAT_SYSTEM_PROMPT).toContain(PROMPT_FRAGMENTS.voiceStance);
  });

  it("routes makeable components and basics (not only plated dishes) to a recipe", () => {
    // "how to make mayonnaise?" must emit a `recipe` block, not fall through to
    // prose as a general question. Guards the Mode 2 broadening clause.
    expect(CHAT_SYSTEM_PROMPT).toContain("any concrete edible");
    expect(CHAT_SYSTEM_PROMPT).toMatch(/mayonnaise/i);
  });
});

// Mode 4 (clarify) reopened "never ask" — the model may now ask one tappable
// clarifying question. These guard the worked example's shape and the two
// boundaries that keep the reopening bounded (ADR-0024).
describe("CHAT_SYSTEM_PROMPT clarify mode", () => {
  it("carries a clarify example that parses against ClarifyBlockSchema", () => {
    const blocks = extractRecipeBlocks(CHAT_SYSTEM_PROMPT);
    const clarify = blocks.find((b) => b.kind === "clarify");

    expect(clarify).toBeDefined();
    expect(ClarifyBlockSchema.safeParse(clarify!.payload).success).toBe(true);
  });

  it("retains the dish-vs-parameter governing rule", () => {
    // The line that keeps clarify from stealing suggestions' job: clarify picks
    // a parameter, suggestions picks a dish.
    expect(CHAT_SYSTEM_PROMPT).toContain("parameter");
    expect(CHAT_SYSTEM_PROMPT).toMatch(/clarify picks a \*\*parameter\*\*/i);
  });

  it("keeps the shelf-life / freshness question off-limits (ADR-0008)", () => {
    // Clarify narrows the request, never audits the user's perishables.
    expect(CHAT_SYSTEM_PROMPT).toContain("ADR-0008");
    expect(CHAT_SYSTEM_PROMPT).toMatch(/never.*freshness|freshness.*never/i);
  });
});

describe("CHAT_SYSTEM_PROMPT pantry rules", () => {
  it("cooks the real named dish without asking about the pantry first", () => {
    expect(CHAT_SYSTEM_PROMPT).toContain("four output modes");
    expect(CHAT_SYSTEM_PROMPT).toContain("never quietly bend a named dish");
    expect(CHAT_SYSTEM_PROMPT).not.toMatch(/Mode 5|checklist block/i);
  });

  it("keeps the prose 'do you have X?' ban intact", () => {
    expect(CHAT_SYSTEM_PROMPT).toContain('Never ask "do you have X?" in prose');
  });
  it("routes a named-ingredient substitute ask through getInventory", () => {
    // #492: the pantry IS the answer to "what do I use instead of X". A
    // generic swap list while a cover sits on the shelf inverts ADR-0006.
    expect(CHAT_SYSTEM_PROMPT).toMatch(
      /what to use \*\*instead of\*\* a named ingredient/i,
    );
    expect(CHAT_SYSTEM_PROMPT).toMatch(/Lead with what the pantry already covers/i);
  });

  it("no longer files substitutions under pantry-free knowledge questions", () => {
    // The old row classified a substitution as a knowledge question, and the
    // tool description barred getInventory for those. That pair is what
    // suppressed the call — it must not come back.
    expect(CHAT_SYSTEM_PROMPT).not.toMatch(
      /a comparison \("baking soda vs baking powder"\), a substitution/,
    );
    expect(CHAT_SYSTEM_PROMPT).toMatch(
      /no single thing to make and nothing to replace/i,
    );
  });

  it("lists substitute asks among getInventory's triggers", () => {
    expect(CHAT_SYSTEM_PROMPT).toMatch(
      /call this before suggesting recipes, answering "what can I cook", or saying what to use \*\*instead of\*\* a named ingredient/,
    );
  });

  it("carves substitute asks out of the knowledge-question tool ban", () => {
    // Without this clause the tool description still reads as a prohibition
    // and fights the new routing row.
    expect(CHAT_SYSTEM_PROMPT).toMatch(
      /a substitute ask is not one of those: the pantry IS the answer there/i,
    );
  });

  it("carries the pantry-first substitution behavior rule", () => {
    expect(CHAT_SYSTEM_PROMPT).toContain("Substitutions start on their shelf");
    expect(CHAT_SYSTEM_PROMPT).toMatch(/lead with what they already have/i);
    // "Lead with the pantry" without the ratio is half an answer — knowing you
    // own dry sherry does not tell you how much to pour. Both the Behavior
    // rule and its worked example must keep it.
    expect(CHAT_SYSTEM_PROMPT).toMatch(/name it and give the ratio/i);
    expect(CHAT_SYSTEM_PROMPT).toContain("1:1 for the shaoxing");
  });

  it("orders the substitution row above the knowledge row", () => {
    // Routing precedence is load-bearing, not cosmetic: the knowledge row also
    // matches a substitute ask on its face, so the narrower rule has to be read
    // first. Swap the two and #492 comes straight back with every string guard
    // above still green.
    const substitution = CHAT_SYSTEM_PROMPT.indexOf(
      "| User asks what to use **instead of** a named ingredient",
    );
    const knowledge = CHAT_SYSTEM_PROMPT.indexOf(
      "| General cooking *knowledge* question with no single thing to make",
    );
    expect(substitution).toBeGreaterThan(-1);
    expect(knowledge).toBeGreaterThan(-1);
    expect(substitution).toBeLessThan(knowledge);
  });
});

it("asks for step bodies with one action per sentence", () => {
  expect(CHAT_SYSTEM_PROMPT).toContain("one sentence is one thing to do");
});
