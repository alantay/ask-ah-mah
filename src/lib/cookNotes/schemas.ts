import { z } from "zod";

export const COOK_NOTE_TAGS = [
  "burned",
  "too salty",
  "too bland",
  "undercooked",
  "overcooked",
  "too much washing up",
  "came out great",
] as const;

export const COOK_NOTE_MAX_TEXT = 500;

const content = {
  tags: z.array(z.enum(COOK_NOTE_TAGS)),
  text: z.string().trim().max(COOK_NOTE_MAX_TEXT),
};
const hasContent = (note: { tags: string[]; text: string }) =>
  note.tags.length > 0 || note.text.length > 0;

export const CookNoteEditSchema = z.object(content).refine(hasContent);

export const NewCookNoteSchema = z
  .object({ ...content, dish: z.string().trim().min(1), recipeId: z.string().optional() })
  .refine(hasContent);

export type CookNoteEdit = z.infer<typeof CookNoteEditSchema>;
export type NewCookNote = z.infer<typeof NewCookNoteSchema>;

export interface CookNoteView extends CookNoteEdit {
  id: string;
}
