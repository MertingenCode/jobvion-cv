import "server-only";
import { join } from "node:path";
import { Worker } from "node:worker_threads";

export async function extractCvPdf(bytes: Uint8Array) {
  if (Buffer.from(bytes.subarray(0, 5)).toString("ascii") !== "%PDF-") return null;
  const worker = new Worker(join(process.cwd(), "services/pdf-renderer/extract.mjs"), {
    workerData: { bytes }, resourceLimits: { maxOldGenerationSizeMb: 96, maxYoungGenerationSizeMb: 24 },
    stdout: true, stderr: true, execArgv: [], env: {},
  });
  worker.stdout.resume();
  worker.stderr.resume();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<string | null>((resolve) => {
      timer = setTimeout(() => resolve(null), 8000);
      worker.once("message", (value: unknown) => resolve(typeof value === "string" ? value : null));
      worker.once("error", (error: NodeJS.ErrnoException) => {
        console.warn("[jobvion] PDF text worker failed", error.code ?? error.name);
        resolve(null);
      });
      worker.once("exit", () => resolve(null));
    });
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
}
