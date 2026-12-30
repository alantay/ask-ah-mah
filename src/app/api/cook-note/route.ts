import { createCookNote, listCookNotes } from "@/lib/cookNotes/cookNotes";
import { NewCookNoteSchema } from "@/lib/cookNotes/schemas";
import { withAuth } from "@/lib/withAuth";
import { NextResponse } from "next/server";

export const GET = withAuth(async (req, { userId }) => {
  const params = new URL(req.url).searchParams;
  const dish = params.get("dish");
  if (!dish) return NextResponse.json({ error: "dish is required" }, { status: 400 });

  const recipeId = params.get("recipeId") ?? undefined;
  return NextResponse.json(await listCookNotes(userId, { dish, recipeId }));
});

export const POST = withAuth(async (req, { userId }) => {
  const parsed = NewCookNoteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid note" }, { status: 400 });

  return NextResponse.json(await createCookNote(userId, parsed.data));
});
