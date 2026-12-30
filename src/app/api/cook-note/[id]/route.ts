import { deleteCookNote, updateCookNote } from "@/lib/cookNotes/cookNotes";
import { CookNoteEditSchema } from "@/lib/cookNotes/schemas";
import { NotFoundError } from "@/lib/errors";
import { withAuthDynamic } from "@/lib/withAuth";
import { NextResponse } from "next/server";

const notFound = (err: unknown) => {
  if (!(err instanceof NotFoundError)) throw err;
  return NextResponse.json({ error: "Note not found" }, { status: 404 });
};

export const PATCH = withAuthDynamic<{ id: string }>(async (req, { userId, params }) => {
  const parsed = CookNoteEditSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid note" }, { status: 400 });

  try {
    await updateCookNote(userId, (await params).id, parsed.data);
    return NextResponse.json({ success: true });
  } catch (err) {
    return notFound(err);
  }
});

export const DELETE = withAuthDynamic<{ id: string }>(async (_req, { userId, params }) => {
  try {
    await deleteCookNote(userId, (await params).id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return notFound(err);
  }
});
