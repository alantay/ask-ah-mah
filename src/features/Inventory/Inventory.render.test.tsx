import { act, fireEvent, render, screen } from "@testing-library/react";
import Inventory from "./Inventory";
import { type GetInventoryResponse } from "./Inventory";
import type { InventoryItem } from "@/lib/inventory/schemas";

const TS = "2024-01-01T10:00:00.000Z";
const item = (name: string): InventoryItem => ({
  id: name,
  name,
  type: "ingredient",
  category: "Protein",
  dateAdded: TS,
  lastUpdated: TS,
});

const DATA: GetInventoryResponse = {
  ingredientInventory: [item("Duck"), item("Eggs"), item("Nori")],
  kitchenwareInventory: [],
};

jest.mock("@/contexts/SessionContext", () => ({
  useSessionContext: () => ({ userId: "u1" }),
}));

jest.mock("@/contexts/ConversationContext", () => ({
  useConversationContext: () => ({
    queueCookWithMessage: jest.fn(),
    startNewConversation: jest.fn(),
  }),
}));

jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const mockMutate = jest.fn();
jest.mock("swr", () => ({
  __esModule: true,
  default: () => ({ data: DATA, error: undefined, isLoading: false }),
  mutate: (...args: unknown[]) => mockMutate(...args),
}));

const mockMutateResource = jest.fn();
jest.mock("@/lib/swr/mutateResource", () => ({
  mutateResource: (...args: unknown[]) => mockMutateResource(...args),
}));

const mockToastError = jest.fn();
const mockToastSuccess = jest.fn();
jest.mock("sonner", () => ({
  toast: {
    error: (...a: unknown[]) => mockToastError(...a),
    success: (...a: unknown[]) => mockToastSuccess(...a),
  },
}));

function removeButtonFor(name: string) {
  return screen.getByRole("button", { name: `Remove ${name}` });
}

// `removeItem` is fire-and-forget from the click handler's perspective, and
// the mocked useSWR returns a fixed snapshot, so nothing in the DOM changes to
// wait on. Flush the microtask queue instead — inside act() so React applies
// any resulting state updates before we assert.
const flush = () => act(async () => {});

describe("Inventory — optimistic delete", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMutateResource.mockResolvedValue({ ok: true });
  });

  it("sends the delete with the item name", async () => {
    render(<Inventory />);
    fireEvent.click(removeButtonFor("Duck"));

    expect(mockMutateResource).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "/api/inventory",
        method: "DELETE",
        body: { itemNames: ["Duck"] },
      }),
    );
  });

  it("passes a functional optimisticData that removes the item", () => {
    render(<Inventory />);
    fireEvent.click(removeButtonFor("Duck"));

    const { optimisticData } = mockMutateResource.mock.calls[0][0];
    expect(typeof optimisticData).toBe("function");
    expect(optimisticData(DATA).ingredientInventory.map((i: InventoryItem) => i.name)).toEqual([
      "Eggs",
      "Nori",
    ]);
  });

  // The regression the functional form exists to prevent: three clicks in one
  // frame all close over the same render snapshot. Applying the three updaters
  // in sequence (as SWR does against live cache state) must remove all three.
  it("composes concurrent deletes instead of clobbering", () => {
    render(<Inventory />);
    fireEvent.click(removeButtonFor("Duck"));
    fireEvent.click(removeButtonFor("Eggs"));
    fireEvent.click(removeButtonFor("Nori"));

    const updaters = mockMutateResource.mock.calls.map((c) => c[0].optimisticData);
    const final = updaters.reduce(
      (acc: GetInventoryResponse, fn: (d?: GetInventoryResponse) => GetInventoryResponse) => fn(acc),
      DATA,
    );

    expect(final.ingredientInventory).toEqual([]);
  });

  it("offers Undo without revalidating on removal success", async () => {
    render(<Inventory />);
    fireEvent.click(removeButtonFor("Duck"));
    await flush();

    expect(mockToastSuccess).toHaveBeenCalledWith(
      "Duck — removed from My kitchen.",
      expect.objectContaining({ action: expect.objectContaining({ label: "Undo" }) }),
    );
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("revalidates and toasts when the delete fails", async () => {
    mockMutateResource.mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "boom",
    });
    render(<Inventory />);
    fireEvent.click(removeButtonFor("Duck"));
    await flush();

    expect(mockMutate).toHaveBeenCalledWith("/api/inventory?userId=u1");
    expect(mockToastError).toHaveBeenCalledWith("Aiyah, Duck won't budge. Try again?");
  });

  it("revalidates and toasts when the request throws", async () => {
    mockMutateResource.mockRejectedValue(new Error("offline"));
    render(<Inventory />);
    fireEvent.click(removeButtonFor("Duck"));
    await flush();

    expect(mockMutate).toHaveBeenCalledWith("/api/inventory?userId=u1");
    expect(mockToastError).toHaveBeenCalledWith("Aiyah, Duck won't budge. Try again?");
  });

  // A failing delete must not refetch while sibling deletes are still in
  // flight: the server hasn't processed them yet, so the response would
  // resurrect rows whose DELETE then succeeds — and success never revalidates,
  // so the ghost would persist until the next focus.
  it("defers the rollback refetch until every in-flight delete has settled", async () => {
    const settle: Array<(r: { ok: boolean; status?: number; text?: () => Promise<string> }) => void> =
      [];
    mockMutateResource.mockImplementation(
      () => new Promise((resolve) => settle.push(resolve)),
    );

    render(<Inventory />);
    fireEvent.click(removeButtonFor("Duck"));
    fireEvent.click(removeButtonFor("Eggs"));
    expect(settle).toHaveLength(2);

    // Duck fails first, while Eggs is still in flight.
    await act(async () => {
      settle[0]({ ok: false, status: 500, text: async () => "boom" });
    });
    expect(mockToastError).toHaveBeenCalledWith("Aiyah, Duck won't budge. Try again?");
    expect(mockMutate).not.toHaveBeenCalled();

    // Only once Eggs settles does the refetch fire — exactly once.
    await act(async () => {
      settle[1]({ ok: true });
    });
    expect(mockMutate).toHaveBeenCalledTimes(1);
    expect(mockMutate).toHaveBeenCalledWith("/api/inventory?userId=u1");
  });

  it("does not refetch when concurrent deletes all succeed", async () => {
    render(<Inventory />);
    fireEvent.click(removeButtonFor("Duck"));
    fireEvent.click(removeButtonFor("Eggs"));
    await flush();

    expect(mockMutate).not.toHaveBeenCalled();
  });
});

it("restores pantry quantities and units through Undo", async () => {
  jest.clearAllMocks();
  mockMutateResource.mockResolvedValue({ ok: true });
  DATA.ingredientInventory[0] = { ...item("Duck"), quantity: 500, unit: "g" };
  render(<Inventory />);
  fireEvent.click(removeButtonFor("Duck"));
  await flush();
  const undo = mockToastSuccess.mock.calls[0][1].action.onClick;
  await act(async () => { undo(); });
  expect(mockMutateResource).toHaveBeenCalledWith(expect.objectContaining({
    method: "POST", body: { items: [{ name: "Duck", type: "ingredient", category: "Protein", quantity: 500, unit: "g" }] },
  }));
  expect(mockMutate).toHaveBeenCalledWith("/api/inventory?userId=u1");
  DATA.ingredientInventory[0] = item("Duck");
});

it("restores a kitchen note through Undo", async () => {
  jest.clearAllMocks();
  mockMutateResource.mockResolvedValue({ ok: true });
  DATA.kitchenwareInventory.push({
    ...item("Wok"),
    type: "kitchenware",
    category: undefined,
    note: "Sticks",
  });
  render(<Inventory />);
  fireEvent.click(removeButtonFor("Wok"));
  await flush();
  const undo = mockToastSuccess.mock.calls[0][1].action.onClick;
  await act(async () => { undo(); });
  expect(mockMutateResource).toHaveBeenLastCalledWith(expect.objectContaining({
    body: { items: [{ name: "Wok", type: "kitchenware", note: "Sticks" }] },
  }));
  DATA.kitchenwareInventory.pop();
});
