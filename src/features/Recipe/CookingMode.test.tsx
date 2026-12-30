import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CookingMode } from "./CookingMode";

const steps = [
  { title: "Prep", body: "Chop everything." },
  { title: "Cook", body: "Fry it up." },
];

describe("CookingMode — last-step cooked marker", () => {
  const goToLastStep = () => {
    fireEvent.click(screen.getByText("Next step →"));
  };

  it("does not show the 'I made this' checkbox before the final step", () => {
    render(
      <CookingMode title="Fried Rice" steps={steps} onExit={jest.fn()} onCookedChange={jest.fn()} />,
    );
    expect(screen.queryByRole("checkbox", { name: "I made this" })).not.toBeInTheDocument();
  });

  it("shows the checkbox on the final step and 'Done — all finished!' exits", () => {
    const onExit = jest.fn();
    render(
      <CookingMode title="Fried Rice" steps={steps} onExit={onExit} onCookedChange={jest.fn()} />,
    );

    goToLastStep();
    expect(screen.getByRole("checkbox", { name: "I made this" })).toBeInTheDocument();

    fireEvent.click(screen.getByText("Done — all finished!"));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("ticking the checkbox fires onCookedChange(true) without exiting", () => {
    const onExit = jest.fn();
    const onCookedChange = jest.fn();
    render(
      <CookingMode
        title="Fried Rice"
        steps={steps}
        onExit={onExit}
        cooked={false}
        onCookedChange={onCookedChange}
      />,
    );

    goToLastStep();
    fireEvent.click(screen.getByRole("checkbox", { name: "I made this" }));

    expect(onCookedChange).toHaveBeenCalledWith(true);
    expect(onExit).not.toHaveBeenCalled();
  });

  it("un-ticking an already-cooked dish fires onCookedChange(false)", () => {
    const onCookedChange = jest.fn();
    render(
      <CookingMode
        title="Fried Rice"
        steps={steps}
        onExit={jest.fn()}
        cooked
        onCookedChange={onCookedChange}
      />,
    );

    goToLastStep();
    const checkbox = screen.getByRole("checkbox", { name: "I made this" });
    expect(checkbox).toBeChecked();

    fireEvent.click(checkbox);
    expect(onCookedChange).toHaveBeenCalledWith(false);
  });

  it("asks for a cook note after ticking at the finish moment", () => {
    render(
      <CookingMode title="Fried Rice" steps={steps} onExit={jest.fn()} onCookedChange={jest.fn()} />,
    );

    goToLastStep();
    expect(screen.queryByRole("group", { name: "How did it go?" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "I made this" }));
    expect(screen.getByRole("group", { name: "How did it go?" })).toBeInTheDocument();
  });

  it("omits the checkbox when the consumer can't persist it (no onCookedChange)", () => {
    render(<CookingMode title="Fried Rice" steps={steps} onExit={jest.fn()} />);

    goToLastStep();
    expect(screen.queryByRole("checkbox", { name: "I made this" })).not.toBeInTheDocument();
    expect(screen.getByText("Done — all finished!")).toBeInTheDocument();
  });
});

describe("CookingMode — visible Step Uses quantities", () => {
  it("shows a scaled quantity beside the ingredient without requiring a tap", () => {
    render(
      <CookingMode
        title="Fried Rice"
        steps={[
          { title: "Prep", body: "Chop everything." },
          {
            title: "Thicken",
            body: "Stir in the slurry.",
            uses: [{ name: "slurry", amount: "2", unit: "tbsp" }],
          },
        ]}
        servingsRatio={2}
        onExit={jest.fn()}
      />,
    );
    fireEvent.click(screen.getByText("Next step →"));

    expect(screen.getByText("slurry (4 tbsp)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "slurry" })).not.toBeInTheDocument();
  });

  it("renders plain body text on steps without uses (e.g. prep-synthesized steps)", () => {
    render(
      <CookingMode
        title="Fried Rice"
        steps={[{ title: "Cook", body: "Fry it up." }]}
        prep={["Dice the onion"]}
        onExit={jest.fn()}
      />,
    );
    const matches = screen.getAllByText("Dice the onion");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((el) => el.tagName !== "BUTTON")).toBe(true);
  });
});

describe("CookingMode — prep screen", () => {
  const prep = ["Mince the garlic", "Slice the chilli", "Cut the chicken"];
  const cookSteps = [
    { title: "Brown the chicken", body: "Brown it.", bowls: [{ name: "plate", prep: [2] }] },
    { title: "Fry the aromatics", body: "Fry them.", bowls: [{ name: "small bowl", prep: [0, 1] }], fast: true },
  ];

  it("shows all prep on one page, grouped by step, then starts at Step 1", () => {
    render(<CookingMode title="Stir-fry" prep={prep} steps={cookSteps} onExit={jest.fn()} />);

    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    expect(screen.getByRole("heading", { name: "For step 2: Fry the aromatics" })).toBeInTheDocument();
    expect(screen.getByText("Then put in a small bowl")).toBeInTheDocument();
    expect(screen.getByText("No time to chop once this step starts")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Prep done, start cooking →"));
    expect(screen.getByRole("status")).toHaveTextContent("Step 1 of 2");
    expect(screen.getByText(/Keep within reach: small bowl/)).toBeInTheDocument();
  });

  it("ticks tasks, reports them, and restores them", () => {
    const onPrepDoneChange = jest.fn();
    render(
      <CookingMode title="Stir-fry" prep={prep} steps={cookSteps} initialPrepDone={[2]} onPrepDoneChange={onPrepDoneChange} onExit={jest.fn()} />,
    );
    expect(screen.getByRole("checkbox", { name: "Cut the chicken" })).toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "Mince the garlic" }));
    expect(onPrepDoneChange).toHaveBeenCalledWith([2, 0]);
    expect(screen.getByRole("status")).toHaveTextContent("2 of 3 done");
  });

  it("shows a plain checklist for recipes without bowls", () => {
    render(<CookingMode title="Stir-fry" prep={prep} steps={steps} onExit={jest.fn()} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    expect(screen.queryByText("Other prep")).not.toBeInTheDocument();
  });
});

it("opens with focus on the step heading and supports Escape", async () => {
  const user = userEvent.setup();
  const exit = jest.fn();
  render(<CookingMode title="Rice" steps={steps} onExit={exit} />);
  expect(screen.getByRole("dialog", { name: "Rice" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Prep" })).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(exit).toHaveBeenCalledTimes(1);
});

it("resumes at the supplied step and reports navigation", () => {
  const onStepChange = jest.fn();
  render(<CookingMode title="Rice" steps={steps} initialStep={1} onStepChange={onStepChange} onExit={jest.fn()} />);
  expect(screen.getByRole("status")).toHaveTextContent("Step 2 of 2");
  fireEvent.click(screen.getByRole("button", { name: /Prev/ }));
  expect(onStepChange).toHaveBeenLastCalledWith(0);
});

it("keeps a resumed step within a shortened recipe", () => {
  render(<CookingMode title="Rice" steps={steps} initialStep={10} onExit={jest.fn()} />);
  expect(screen.getByRole("status")).toHaveTextContent("Step 2 of 2");
});

describe("CookingMode — gather screen", () => {
  const uses = [{ name: "ginger", amount: "100", unit: "g" }];

  it("lays everything out before prep, scaled to servings", () => {
    const onGatheredChange = jest.fn();
    render(
      <CookingMode title="Rice" steps={steps} prep={["Slice half the ginger"]} prepUses={uses} servingsRatio={2} onGatheredChange={onGatheredChange} onExit={jest.fn()} />,
    );
    expect(screen.getByRole("heading", { name: "Get it on the table" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "ginger 200 g" }));
    expect(onGatheredChange).toHaveBeenCalledWith([0]);
    expect(screen.getByRole("status")).toHaveTextContent("1 of 1");

    fireEvent.click(screen.getByText("Got everything, start prep →"));
    expect(screen.getByRole("checkbox", { name: "Slice 100 g ginger" })).toBeInTheDocument();
  });
});
