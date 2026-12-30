import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { createCookNote, deleteCookNote, listCookNotes, updateCookNote } from "./cookNotes";

jest.mock("@/lib/db", () => ({
  prisma: {
    recipe: { findMany: jest.fn() },
    cookNote: {
      create: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  },
}));

const db = jest.mocked(prisma);

beforeEach(() => {
  jest.clearAllMocks();
  db.recipe.findMany.mockResolvedValue([] as never);
});

describe("createCookNote", () => {
  it("saves against the dish key and the saved recipe of the same dish", async () => {
    db.recipe.findMany.mockResolvedValue([{ id: "r1", name: "Fried Eggs" }] as never);

    await createCookNote("u1", { dish: "fried egg", tags: ["burned"], text: "" });

    expect(db.cookNote.create).toHaveBeenCalledWith({
      data: { userId: "u1", recipeId: "r1", dishKey: "fried egg", tags: ["burned"], text: "" },
    });
  });

  it("ignores a recipe id that is not the user's", async () => {
    await createCookNote("u1", { dish: "Laksa", recipeId: "theirs", tags: [], text: "thin" });

    expect(db.cookNote.create).toHaveBeenCalledWith({
      data: { userId: "u1", recipeId: null, dishKey: "laksa", tags: [], text: "thin" },
    });
  });
});

describe("listCookNotes", () => {
  it("matches this recipe or this dish, newest first, for this user only", async () => {
    db.cookNote.findMany.mockResolvedValue([] as never);

    await listCookNotes("u1", { dish: "Laksa", recipeId: "r1" });

    expect(db.cookNote.findMany).toHaveBeenCalledWith({
      where: { userId: "u1", OR: [{ dishKey: "laksa" }, { recipeId: "r1" }] },
      orderBy: { createdAt: "desc" },
    });
  });
});

describe("updateCookNote / deleteCookNote", () => {
  it("only touches the user's own note", async () => {
    db.cookNote.updateMany.mockResolvedValue({ count: 1 } as never);
    db.cookNote.deleteMany.mockResolvedValue({ count: 1 } as never);

    await updateCookNote("u1", "n1", { tags: [], text: "less salt" });
    await deleteCookNote("u1", "n1");

    expect(db.cookNote.updateMany).toHaveBeenCalledWith({
      where: { id: "n1", userId: "u1" },
      data: { tags: [], text: "less salt" },
    });
    expect(db.cookNote.deleteMany).toHaveBeenCalledWith({ where: { id: "n1", userId: "u1" } });
  });

  it("throws NotFoundError when nothing matched", async () => {
    db.cookNote.updateMany.mockResolvedValue({ count: 0 } as never);
    db.cookNote.deleteMany.mockResolvedValue({ count: 0 } as never);

    await expect(updateCookNote("u1", "n1", { tags: [], text: "x" })).rejects.toThrow(NotFoundError);
    await expect(deleteCookNote("u1", "n1")).rejects.toThrow(NotFoundError);
  });
});
