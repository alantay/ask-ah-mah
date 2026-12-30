import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { CookedMarker } from "./CookedMarker";

const Marker = ({ initial = false }: { initial?: boolean }) => {
  const [cooked, setCooked] = useState(initial);
  return <CookedMarker cooked={cooked} onChange={setCooked} dish="Laksa" recipeId="r1" />;
};

const tick = () => fireEvent.click(screen.getByRole("checkbox", { name: "I made this" }));
const prompt = () => screen.queryByRole("group", { name: "How did it go?" });

beforeEach(() => {
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({}) })) as never;
});

it("asks only after the 'I made this' tap, not for an already cooked dish", () => {
  render(<Marker initial />);
  expect(prompt()).not.toBeInTheDocument();

  tick(); // un-tick
  expect(prompt()).not.toBeInTheDocument();
  tick();
  expect(prompt()).toBeInTheDocument();
});

it("skips in one tap and saves nothing, leaving the dish marked", () => {
  render(<Marker />);
  tick();
  fireEvent.click(screen.getByRole("button", { name: "burned" }));
  fireEvent.click(screen.getByRole("button", { name: "Skip" }));

  expect(prompt()).not.toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
  expect(screen.getByRole("checkbox", { name: "I made this" })).toBeChecked();
});

it("saves tags and free text against the dish", async () => {
  render(<Marker />);
  tick();
  fireEvent.click(screen.getByRole("button", { name: "burned" }));
  fireEvent.click(screen.getByRole("button", { name: "too salty" }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: " garlic caught " } });
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));

  await waitFor(() => expect(prompt()).not.toBeInTheDocument());
  expect(global.fetch).toHaveBeenCalledTimes(1);
  const [url, init] = jest.mocked(global.fetch).mock.calls[0];
  expect(url).toBe("/api/cook-note");
  expect(JSON.parse(init!.body as string)).toEqual({
    dish: "Laksa",
    recipeId: "r1",
    tags: ["burned", "too salty"],
    text: "garlic caught",
  });
});

it("can't save an empty note", () => {
  render(<Marker />);
  tick();

  expect(screen.getByRole("button", { name: "Save note" })).toBeDisabled();
});

it("keeps what was stated when the screen closes without tapping Save", () => {
  const { unmount } = render(<Marker />);
  tick();
  fireEvent.click(screen.getByRole("button", { name: "too bland" }));
  unmount();

  expect(global.fetch).toHaveBeenCalledTimes(1);
});

it("saves nothing if the dish is un-ticked", () => {
  render(<Marker />);
  tick();
  fireEvent.click(screen.getByRole("button", { name: "too bland" }));
  tick();

  expect(global.fetch).not.toHaveBeenCalled();
});

it("keeps the note on screen when saving fails", async () => {
  jest.mocked(global.fetch).mockResolvedValueOnce({ ok: false } as Response);
  render(<Marker />);
  tick();
  fireEvent.click(screen.getByRole("button", { name: "burned" }));
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));

  await waitFor(() => expect(screen.getByRole("button", { name: "Save note" })).toBeEnabled());
  expect(screen.getByRole("button", { name: "burned" })).toHaveAttribute("aria-pressed", "true");
});
