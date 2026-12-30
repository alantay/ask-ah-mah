import { act, fireEvent, render, screen } from "@testing-library/react";
import { InventoryItemRow } from "./InventoryItemRow";
import type { InventoryItem } from "@/lib/inventory/schemas";

const TS = "2024-01-01T10:00:00.000Z";
const LONG = "Fresh firm fish (mackerel, snapper, barramundi)";

const item = (name: string): InventoryItem => ({
  id: name,
  name,
  type: "ingredient",
  dateAdded: TS,
  lastUpdated: TS,
});

describe("InventoryItemRow — long names", () => {
  it("wraps rather than clipping in the default row", () => {
    render(
      <ul>
        <InventoryItemRow item={item(LONG)} onRemove={jest.fn()} />
      </ul>,
    );

    const name = screen.getByText(LONG);
    // `truncate` sets white-space: nowrap, which on an inline box prevents
    // wrapping without clipping — the exact bug. It must be gone.
    expect(name).not.toHaveClass("truncate");
    expect(name).toHaveClass("break-words");
  });

  it("keeps single-line truncation in selection mode", () => {
    render(
      <ul>
        <InventoryItemRow
          item={item(LONG)}
          onRemove={jest.fn()}
          selectionMode
          onToggle={jest.fn()}
        />
      </ul>,
    );

    expect(screen.getByText(LONG)).toHaveClass("truncate");
  });
});

describe("InventoryItemRow — kitchen note", () => {
  const hob: InventoryItem = {
    ...item("Induction hob"),
    type: "kitchenware",
    note: "Runs hot",
  };

  const renderRow = (row: InventoryItem, onSaveNote = jest.fn()) => {
    render(
      <ul>
        <InventoryItemRow
          item={row}
          onRemove={jest.fn()}
          onSaveNote={onSaveNote}
        />
      </ul>,
    );
    return onSaveNote;
  };
  const edit = () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Note for Induction hob" }),
    );
  const box = () =>
    screen.getByRole("textbox", { name: "Kitchen note for Induction hob" });

  it("shows the note and saves an edit", async () => {
    const onSaveNote = renderRow(hob, jest.fn().mockResolvedValue(true));
    expect(screen.getByText("Runs hot")).toBeInTheDocument();

    edit();
    fireEvent.change(box(), { target: { value: "Very hot on low" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });

    expect(onSaveNote).toHaveBeenCalledWith("Induction hob", "Very hot on low");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("keeps the typed note open when saving fails", async () => {
    renderRow(hob, jest.fn().mockResolvedValue(false));

    edit();
    fireEvent.change(box(), { target: { value: "" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });

    expect(box()).toHaveValue("");
  });

  it("offers no note on an ingredient", () => {
    renderRow(item("Eggs"));
    expect(screen.queryByRole("button", { name: /^Note for/ })).toBeNull();
  });
});
