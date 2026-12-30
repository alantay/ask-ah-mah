import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { canonicalKey } from "@/lib/ingredients";
import type { CookNoteEdit, NewCookNote } from "./schemas";

export async function createCookNote(
  userId: string,
  { dish, recipeId, tags, text }: NewCookNote,
) {
  const dishKey = canonicalKey(dish);
  // Link the saved recipe so the note follows it through a rename by tweak.
  // Looked up among the user's own, so a foreign id is never stored.
  const recipes = await prisma.recipe.findMany({
    where: { userId },
    select: { id: true, name: true },
  });
  const recipe =
    recipes.find((r) => r.id === recipeId) ??
    recipes.find((r) => canonicalKey(r.name) === dishKey);

  return prisma.cookNote.create({
    data: { userId, recipeId: recipe?.id ?? null, dishKey, tags, text },
  });
}

export async function listCookNotes(
  userId: string,
  { dish, recipeId }: { dish: string; recipeId?: string },
) {
  return prisma.cookNote.findMany({
    where: {
      userId,
      OR: [{ dishKey: canonicalKey(dish) }, ...(recipeId ? [{ recipeId }] : [])],
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function updateCookNote(userId: string, id: string, edit: CookNoteEdit) {
  const { count } = await prisma.cookNote.updateMany({
    where: { id, userId },
    data: edit,
  });
  if (count === 0) throw new NotFoundError("Cook note");
}

export async function deleteCookNote(userId: string, id: string) {
  const { count } = await prisma.cookNote.deleteMany({ where: { id, userId } });
  if (count === 0) throw new NotFoundError("Cook note");
}
