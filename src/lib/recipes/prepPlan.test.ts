import { buildPrepPlan, prepPlaceLine, prepTaskUses } from "./prepPlan";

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

describe("prepPlaceLine", () => {
  const plan = buildPrepPlan(["a", "b", "c", "d", "e"], [
    {
      title: "Fry",
      body: "",
      bowls: [
        { name: "chopping board", prep: [0] },
        { name: "small bowl", prep: [1] },
        { name: "small bowl", prep: [2] },
        { name: "serving plate", prep: [3] },
        { name: "Chopping board", prep: [4] },
      ],
    },
  ]);

  it("says where the food goes, and makes room on the board when more prep follows", () => {
    expect(plan.map((group) => prepPlaceLine(group, plan))).toEqual([
      "No bowl needed, push it to one side of the board",
      "Then put in a small bowl",
      "Then put in small bowl 2",
      "Then put on the serving plate",
      "No bowl needed, can stay on the board",
    ]);
  });
});

describe("prepTaskUses", () => {
  const prep = [
    "Rinse the rice until the water runs clear",
    "Slice half the ginger",
    "Mince the garlic",
    "Cut the spring onion",
    "Blend the red chilli, rice vinegar, garlic, salt, the remaining ginger and a splash of water",
    "Rub the chicken with salt",
  ];
  const qty = (name: string, amount: string, unit: string) => ({ name, amount, unit });
  const totals = [
    qty("rice", "2", "cups"), qty("ginger", "100", "g"), qty("garlic", "8", "cloves"), qty("spring onion", "3", "stalks"),
    qty("red chilli", "3", "pieces"), qty("rice vinegar", "2", "tbsp"), qty("salt", "2", "tbsp"), qty("water", "3", "l"), qty("chicken", "1", "kg"),
  ];
  const steps = [
    { title: "Poach", body: "", uses: [qty("chicken", "1", "kg"), qty("salt", "1", "tbsp"), qty("water", "3", "l"), qty("spring onion", "1", "stalk")], bowls: [{ name: "pot", prep: [1, 3, 5] }] },
    { title: "Rice", body: "", uses: [qty("rice", "2", "cups"), qty("garlic", "6", "cloves")], bowls: [{ name: "wok", prep: [0, 2] }] },
    { title: "Sauce", body: "", uses: [qty("red chilli", "3", "pieces"), qty("rice vinegar", "2", "tbsp"), qty("garlic", "2", "cloves"), qty("salt", "0.5", "tsp"), qty("spring onion", "2", "stalks")], bowls: [{ name: "small bowl", prep: [4] }] },
  ];
  const plan = buildPrepPlan(prep, steps);
  const shown = (index: number) => {
    const task = plan.flatMap((g) => g.tasks).find((t) => t.index === index)!;
    return prepTaskUses(task, plan, steps, totals).map((u) => `${u.name} ${u.amount} ${u.unit}`);
  };

  it("works out half, and the rest, from the total", () => {
    expect(shown(1)).toEqual(["ginger 50 g"]);
    expect(shown(4)).toContain("ginger 50 g");
    const plan2 = buildPrepPlan(["Slice half the ginger", "Grate the remaining ginger and chop the spring onion"], []);
    const second = plan2.flatMap((g) => g.tasks)[1];
    expect(prepTaskUses(second, plan2, [], [qty("ginger", "100", "g"), qty("spring onion", "3", "stalks")])).toEqual([
      qty("ginger", "50", "g"),
      qty("spring onion", "3", "stalks"),
    ]);
  });

  it("uses the total when one task takes all of it", () => {
    expect(shown(0)).toEqual(["rice 2 cups"]);
  });

  it("uses the step's own amount for a sauce, never the dish total", () => {
    expect(shown(4)).toEqual(["ginger 50 g", "garlic 2 cloves", "red chilli 3 pieces", "rice vinegar 2 tbsp", "salt 0.5 tsp"]);
    expect(shown(2)).toEqual(["garlic 6 cloves"]);
    expect(shown(5)).toEqual(["salt 1 tbsp", "chicken 1 kg"]);
  });

  it("keeps a share scalable and shows nothing when the rest can't be known", () => {
    const thirds = buildPrepPlan(["Slice a third of the ginger", "Grate the rest of the ginger", "Shred the remaining ginger"], []);
    const [a, b] = thirds.flatMap((g) => g.tasks);
    expect(prepTaskUses(a, thirds, [], [qty("ginger", "1 1/2", "kg")])).toEqual([qty("ginger", "0.5", "kg")]);
    expect(prepTaskUses(b, thirds, [], [qty("ginger", "1 1/2", "kg")])).toEqual([]); // two tasks share the rest
  });

  it("shows nothing when the amount is ambiguous", () => {
    expect(shown(3)).toEqual([]); // cut once, split across two steps
  });

  it("shows the total on both tasks when something is chopped, then blended", () => {
    const pastePrep = ["Slice the lemongrass", "Blend the lemongrass, salt and water into a paste"];
    const pasteTotals = [qty("lemongrass", "1", "stalk"), qty("salt", "0.25", "tsp"), qty("water", "3", "tbsp")];
    const paste = (body: string, inBowl = [0, 1]) => {
      const s = [{ title: "Fry", body, uses: [qty("lemongrass", "1", "stalk")], bowls: [{ name: "bowl", prep: inBowl }] }];
      const p = buildPrepPlan(pastePrep, s);
      return p.flatMap((g) => g.tasks).map((t) => prepTaskUses(t, p, s, pasteTotals).map((u) => u.name));
    };
    expect(paste("Fry the paste.")).toEqual([["lemongrass"], ["lemongrass", "salt", "water"]]);
    // Same when the model gives the chopping no bowl.
    expect(paste("Fry the paste.", [1])).toEqual([["lemongrass"], ["lemongrass", "salt", "water"]]);
    // Salt is added again later, so its total would be too much here.
    expect(paste("Fry the paste, then season with salt.")[1]).toEqual(["lemongrass", "water"]);
  });
});
