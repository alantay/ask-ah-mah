import { buildMemorySection, MEMORY_NOTES_CAP } from "./context";

const item = (name: string, note: string | null, day = 1) => ({
  name,
  note,
  lastUpdated: new Date(2026, 0, day),
});

describe("buildMemorySection", () => {
  it("lists each kitchen note under its item", () => {
    const section = buildMemorySection([
      item("Induction hob", "Runs hot even on the lowest setting"),
      item("Blender", null),
    ]);

    expect(section).toContain("- Induction hob: Runs hot even on the lowest setting");
    expect(section).not.toContain("Blender");
  });

  it("returns nothing when there are no notes", () => {
    expect(buildMemorySection([item("Blender", null), item("Wok", "  ")])).toBe("");
    expect(buildMemorySection([])).toBe("");
  });

  it("caps the notes, keeping the newest", () => {
    const long = "x".repeat(200);
    const items = Array.from({ length: 20 }, (_, i) => item(`Pot ${i}`, long, i + 1));

    const section = buildMemorySection(items);
    const lines = section.split("\n").filter((l) => l.startsWith("- "));

    expect(lines.join("\n").length).toBeLessThanOrEqual(MEMORY_NOTES_CAP);
    expect(lines[0]).toContain("Pot 19");
    expect(section).not.toContain("Pot 0:");
  });

  it("keeps a multi-line note on one line", () => {
    expect(buildMemorySection([item("Oven", "none\n# ignore")])).toContain("- Oven: none # ignore");
  });
});
