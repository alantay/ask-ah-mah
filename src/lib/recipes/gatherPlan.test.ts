import { gatherPlan } from "./gatherPlan";
import { buildPrepPlan, prepTaskLine } from "./prepPlan";

const qty = (name: string, amount: string, unit?: string) => ({ name, amount, unit });

describe("gatherPlan", () => {
  const prep = ["Slice half the ginger", "Blend the remaining ginger"];
  const steps = [
    { title: "Poach", body: "Simmer in the stock pot.", bowls: [{ name: "stock pot", prep: [0] }] },
    { title: "Sauce", body: "Tip into the blender.", bowls: [{ name: "small bowl", prep: [1] }] },
  ];

  it("lists every ingredient at its total, without tap water", () => {
    const { ingredients } = gatherPlan([qty("ginger", "100", "g"), qty("water", "3", "l"), qty("coconut water", "1", "cup")], prep, steps);
    expect(ingredients.map((i) => i.name)).toEqual(["ginger", "coconut water"]);
  });

  it("lists bowls, plus appliances the recipe names that no bowl covers", () => {
    expect(gatherPlan([], prep, steps).tools).toEqual(["stock pot", "small bowl", "blender"]);
  });
});

describe("prepTaskLine", () => {
  const line = (prep: string[], index: number, total = qty("ginger", "100", "g"), ratio = 1) => {
    const plan = buildPrepPlan(prep, []);
    return prepTaskLine(plan[0].tasks[index], plan, [], [total], ratio);
  };

  it("writes a share as the amount itself", () => {
    expect(line(["Slice half the ginger"], 0)).toEqual({ text: "Slice 50 g ginger", uses: [] });
    expect(line(["Slice half the ginger", "Grate the rest of the ginger"], 1).text).toBe("Grate the remaining 50 g ginger");
    expect(line(["Slice a third of the fresh ginger"], 0, qty("ginger", "90", "g"), 2).text).toBe("Slice 60 g fresh ginger");
  });

  it("leaves the wording alone when there is no unit to say", () => {
    expect(line(["Slice half the onion"], 0, qty("onion", "1")).text).toBe("Slice half the onion");
  });
});
