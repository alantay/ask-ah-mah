import { google } from "@ai-sdk/google";
import type { openai } from "@ai-sdk/openai";
import { BACKUP_MODEL } from "./models";

type Model = ReturnType<typeof openai>;
type StreamResult = Awaited<ReturnType<Model["doStream"]>>;
type Part = StreamResult["stream"] extends ReadableStream<infer P> ? P : never;

// Parts that arrive before the model has said anything.
const PREAMBLE = new Set(["stream-start", "response-metadata", "raw"]);

/**
 * Answers with `primary`, and with the backup only when `primary` fails before
 * saying anything (out of credits, rate limited, down). Once words have reached
 * the cook there is no switching. If the backup fails too, the primary's error
 * is the one reported.
 */
export function withBackup(primary: Model, backup: Model = google(BACKUP_MODEL)): Model {
  async function orBackup<T>(
    options: Parameters<Model["doStream"]>[0],
    run: (model: Model) => PromiseLike<T>,
  ): Promise<T> {
    try {
      return await run(primary);
    } catch (error) {
      if (options.abortSignal?.aborted) throw error;
      console.error("[ai] primary model failed, using the backup", error);
      try {
        return await run(backup);
      } catch (backupError) {
        console.error("[ai] backup model failed too", backupError);
        throw error;
      }
    }
  }

  return {
    specificationVersion: "v2",
    provider: primary.provider,
    modelId: primary.modelId,
    // Neither provider's URL rules: the SDK downloads files so both can read them.
    supportedUrls: {},
    doGenerate: (options) => orBackup(options, (model) => model.doGenerate(options)),
    doStream: (options) =>
      orBackup(options, async (model) => failFast(await model.doStream(options))),
  };
}

// OpenAI reports an empty balance as an error *inside* a successful stream, so
// read up to the first real part and throw if that is what it turns out to be.
async function failFast(result: StreamResult): Promise<StreamResult> {
  const reader = result.stream.getReader();
  const held: Part[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value.type === "error") {
      await reader.cancel().catch(() => {});
      throw value.error;
    }
    held.push(value);
    if (!PREAMBLE.has(value.type)) break;
  }
  return {
    ...result,
    stream: new ReadableStream<Part>({
      async pull(controller) {
        if (held.length > 0) return controller.enqueue(held.shift()!);
        const { done, value } = await reader.read();
        if (done) controller.close();
        else controller.enqueue(value);
      },
      cancel: (reason) => reader.cancel(reason),
    }),
  };
}
