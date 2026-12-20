import { withBackup } from "./withBackup";

type Model = Parameters<typeof withBackup>[0];
const options = { prompt: [] } as never;

const streaming = (...parts: object[]) =>
  ({
    doStream: jest.fn(async () => ({
      stream: new ReadableStream({
        start(c) {
          parts.forEach((p) => c.enqueue(p));
          c.close();
        },
      }),
    })),
  }) as unknown as Model;

async function read(model: Model) {
  const { stream } = await model.doStream(options);
  const parts: unknown[] = [];
  const reader = stream.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) parts.push(r.value);
  return parts;
}

const start = { type: "stream-start", warnings: [] };
const text = (delta: string) => ({ type: "text-delta", id: "1", delta });
const quota = { type: "error", error: new Error("no credits") };

describe("withBackup", () => {
  beforeEach(() => jest.spyOn(console, "error").mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it("uses only the primary when it works", async () => {
    const backup = streaming(text("backup"));
    expect(await read(withBackup(streaming(start, text("a"), text("b")), backup))).toEqual([start, text("a"), text("b")]);
    expect(backup.doStream).not.toHaveBeenCalled();
  });

  it("switches when the stream opens with an error", async () => {
    expect(await read(withBackup(streaming(start, quota), streaming(start, text("backup"))))).toEqual([start, text("backup")]);
  });

  it("does not switch once words have been sent", async () => {
    const backup = streaming(text("backup"));
    expect(await read(withBackup(streaming(start, text("a"), quota), backup))).toEqual([start, text("a"), quota]);
    expect(backup.doStream).not.toHaveBeenCalled();
  });

  it("covers non-streaming calls, and reports the primary's error if both fail", async () => {
    const failing = (message: string) => ({ doGenerate: jest.fn().mockRejectedValue(new Error(message)) }) as unknown as Model;
    const ok = { doGenerate: jest.fn().mockResolvedValue("backup") } as unknown as Model;
    expect(await withBackup(failing("primary"), ok).doGenerate(options)).toBe("backup");
    await expect(withBackup(failing("primary"), failing("backup")).doGenerate(options)).rejects.toThrow("primary");
  });

  it("does not call the backup when the user stopped the request", async () => {
    const backup = streaming(text("backup"));
    const aborted = { prompt: [], abortSignal: AbortSignal.abort() } as never;
    await expect(withBackup(streaming(quota), backup).doStream(aborted)).rejects.toThrow();
    expect(backup.doStream).not.toHaveBeenCalled();
  });
});
