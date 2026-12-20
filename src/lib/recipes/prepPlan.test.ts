import { buildPrepPlan, wholeAmountUses } from "./prepPlan";

const prep = ["Mince the garlic", "Slice the chilli", "Cut the chicken"];

describe("buildPrepPlan", () => {
  it("puts tasks that share a bowl together, in work order", () => {
    const plan = buildPrepPlan(prep, [
      { title: "Sear", body: "", bowls: [{ name: "plate", prep: [2] }] },
      { title: "Fry", body: "", bowls: [{ name: "small bowl", prep: [1, 0] }] },
    ]);
    expect(plan.map((g) => [g.bowl, g.step, g.tasks.map((t) => t.index)])).toEqual([
      ["small bowl", 1, [0, 1]],
      ["plate", 0, [2]],
    ]);
  });

  it("returns one plain group for recipes without bowls", () => {
    const plan = buildPrepPlan(prep, [{ title: "Fry", body: "" }]);
    expect(plan).toHaveLength(1);
    expect(plan[0].bowl).toBeUndefined();
    expect(plan[0].tasks).toHaveLength(3);
  });

  it("shows every task exactly once when pointers are wrong or repeated", () => {
    const plan = buildPrepPlan(prep, [
      { title: "Fry", body: "", bowls: [{ name: "bowl", prep: [0, 0, 9] }, { name: "plate", prep: [0] }] },
    ]);
    expect(plan.flatMap((g) => g.tasks.map((t) => t.index)).sort()).toEqual([0, 1, 2]);
  });

  it("numbers repeated bowls but not a reused board", () => {
    const plan = buildPrepPlan(["a", "b", "c", "d"], [
      { title: "", body: "", bowls: [{ name: "small bowl", prep: [0] }, { name: "chopping board", prep: [1] }] },
      { title: "", body: "", bowls: [{ name: "small bowl", prep: [2] }, { name: "chopping board", prep: [3] }] },
    ]);
    expect(plan.map((g) => g.bowl)).toEqual(["small bowl", "chopping board", "small bowl 2", "chopping board"]);
  });
});

describe("wholeAmountUses", () => {
  const totals = ["ginger", "garlic", "cucumber", "salt", "water", "soy sauce"].map((name) => ({ name, amount: "1" }));
  const tasks = [
    "Rinse the rice until the water runs clear",
    "Slice the cucumber",
    "Mince the garlic",
    "Blend half the ginger, a clove of garlic, salt and a splash of water",
    "Rub the chicken with salt",
    "Mix the soy sauce",
  ];
  const steps = [
    { title: "", body: "", uses: [{ name: "soy sauce", amount: "1" }] },
    { title: "", body: "", uses: [{ name: "Soy sauce", amount: "1" }] },
  ];
  const shown = (task: string) => wholeAmountUses(task, tasks, steps, totals).map((u) => u.name);

  it("shows a total only when the task uses all of it", () => {
    expect(tasks.map(shown)).toEqual([[], ["cucumber"], [], [], [], []]);
  });
});
