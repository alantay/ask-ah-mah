/** Ceiling on the note lines added to a prompt, in characters. */
export const MEMORY_NOTES_CAP = 1200;

interface NotedItem {
  name: string;
  note?: string | null;
  lastUpdated: Date;
}

/**
 * What Ah Mah remembers, as a prompt section: the user's kitchen notes, newest
 * first, up to the cap. Empty string when there is nothing to remember.
 */
export function buildMemorySection(kitchenware: NotedItem[]): string {
  const lines: string[] = [];
  let length = 0;

  const newestFirst = [...kitchenware].sort(
    (a, b) => b.lastUpdated.getTime() - a.lastUpdated.getTime(),
  );
  for (const { name, note } of newestFirst) {
    const text = note?.replace(/\s+/g, " ").trim();
    if (!text) continue;
    const line = `- ${name}: ${text}`;
    if (length + line.length + 1 > MEMORY_NOTES_CAP) break;
    lines.push(line);
    length += line.length + 1;
  }

  if (lines.length === 0) return "";

  return `

# What you remember about their kitchen
These are facts the user told you. Fit heat, timing, method and equipment to them without being asked. If a note says the usual setting does not behave (e.g. low is still too hot), naming that setting is not enough: say what to do instead. When a note changes what you would otherwise have said, say so in one short line. Do not lecture, and do not bring up notes that don't apply.
${lines.join("\n")}`;
}
