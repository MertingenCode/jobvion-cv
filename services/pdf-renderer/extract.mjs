import { parentPort, workerData } from "node:worker_threads";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const task = getDocument({
  data: Uint8Array.from(workerData.bytes), disableFontFace: true, useSystemFonts: false,
  useWorkerFetch: false, enableXfa: false, stopAtErrors: true,
});
try {
  const document = await task.promise;
  if (document.numPages <= 20) {
    const pages = [];
    let length = 0;
    for (let number = 1; number <= document.numPages && length < 16000; number++) {
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      const text = content.items.flatMap((item) => "str" in item ? [item.str + (item.hasEOL ? "\n" : " ")] : []).join("").trim();
      pages.push(text);
      length += text.length;
      page.cleanup();
    }
    parentPort.postMessage(pages.join("\n").slice(0, 16000).trim() || null);
  } else parentPort.postMessage(null);
} catch {
  parentPort.postMessage(null);
} finally {
  await task.destroy();
}
