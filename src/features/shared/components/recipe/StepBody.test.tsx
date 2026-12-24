import { render } from "@testing-library/react";
import { StepBody } from "./StepBody";

const uses = [
  { name: "whole chicken", amount: "1", unit: "piece" },
  { name: "water", amount: "3", unit: "l" },
];
const body = "Put the whole chicken in a pot and water. Simmer for 35–45 minutes. The thigh should read 74°C.";

describe("StepBody for cooking mode", () => {
  const { container } = { container: document.createElement("div") };
  const paragraphs = (props: Partial<React.ComponentProps<typeof StepBody>> = {}) => {
    const view = render(<StepBody body={body} uses={uses} quantityDisplay="inline" paragraphs {...props} />, { container: document.body.appendChild(container.cloneNode() as HTMLElement) });
    return view.container;
  };

  it("gives each sentence its own paragraph", () => {
    expect([...paragraphs().querySelectorAll("p")].map((p) => p.textContent)).toEqual([
      "Put the whole chicken in a pot and 3 l water.",
      "Simmer for 35–45 minutes.",
      "The thigh should read 74°C.",
    ]);
  });

  it("bolds times and temperatures", () => {
    expect([...paragraphs().querySelectorAll("strong")].map((s) => s.textContent)).toEqual(["35–45 minutes", "74°C"]);
  });

  it("still says how many when there is more than one piece", () => {
    expect(paragraphs({ ratio: 2 }).textContent).toContain("whole chicken (2 piece)");
  });

  it("keeps the amount after water when it can't read before it", () => {
    expect(paragraphs({ body: "Pour in hot water." }).textContent).toBe("Pour in hot water (3 l).");
  });
});
