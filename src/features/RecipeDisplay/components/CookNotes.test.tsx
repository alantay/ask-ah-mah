import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { CookNotes } from "./CookNotes";

let notes = [
  { id: "n2", tags: ["too salty"], text: "halve the soy" },
  { id: "n1", tags: ["burned"], text: "" },
];

beforeEach(() => {
  global.fetch = jest.fn(async (_url, init) => ({
    ok: true,
    json: async () => (init?.method ? {} : notes),
  })) as never;
});

const renderNotes = () =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <CookNotes userId="u1" dish="Laksa" recipeId="r1" />
    </SWRConfig>,
  );

const sent = (method: string) =>
  jest.mocked(global.fetch).mock.calls.find(([, init]) => init?.method === method);

it("lists the dish's notes in the order given (newest first)", async () => {
  renderNotes();

  const items = await screen.findAllByRole("listitem");
  expect(items[0]).toHaveTextContent("too salty");
  expect(items[0]).toHaveTextContent("halve the soy");
  expect(items[1]).toHaveTextContent("burned");
  expect(global.fetch).toHaveBeenCalledWith("/api/cook-note?userId=u1&dish=Laksa&recipeId=r1");
});

it("edits a note", async () => {
  renderNotes();
  fireEvent.click((await screen.findAllByRole("button", { name: "Edit note" }))[0]);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "no soy" } });
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));

  await waitFor(() => expect(sent("PATCH")).toBeDefined());
  expect(sent("PATCH")![0]).toBe("/api/cook-note/n2");
  expect(JSON.parse(sent("PATCH")![1]!.body as string)).toEqual({ tags: ["too salty"], text: "no soy" });
});

it("deletes a note", async () => {
  renderNotes();
  fireEvent.click((await screen.findAllByRole("button", { name: "Delete note" }))[1]);

  await waitFor(() => expect(sent("DELETE")?.[0]).toBe("/api/cook-note/n1"));
});

it("renders nothing when there are no notes", async () => {
  const saved = notes;
  notes = [];
  const { container } = renderNotes();

  await waitFor(() => expect(global.fetch).toHaveBeenCalled());
  expect(container).toBeEmptyDOMElement();
  notes = saved;
});
