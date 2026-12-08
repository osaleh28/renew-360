import { createWorker, OEM, PSM, type ImageLike, type Worker } from "tesseract.js";
import type { ReadingProgress } from "./document-reading";

function waitFor<T>(work: Promise<T>, signal: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
    if (signal.aborted) abort();
  });
}

export function createOcrReader(signal: AbortSignal, report: (progress: ReadingProgress) => void) {
  let startup: Promise<Worker> | undefined;
  let activeWorker: Worker | undefined;
  let startingOrReading = "";

  async function startWorker() {
    signal.throwIfAborted();

    const { promise: startupError, reject } = Promise.withResolvers<never>();
    const initializing = createWorker("eng", OEM.LSTM_ONLY, {
      workerPath: new URL("tesseract.js/dist/worker.min.js", import.meta.url).href,
      corePath: new URL("tesseract.js-core/tesseract-core-lstm.wasm.js", import.meta.url).href,
      langPath: new URL("/ocr-assets/english-v1", window.location.origin).href,
      workerBlobURL: false,
      cacheMethod: "none",
      logger: ({ status, progress }) => {
        if (!signal.aborted && status === "recognizing text") {
          report({ message: startingOrReading, percent: Math.round(progress * 100) });
        }
      },
      errorHandler: reject,
    });
    // Initialization can finish after a document is removed. Terminate that worker too.
    void initializing.then((worker) => {
      if (signal.aborted) return worker.terminate();
    }).catch(() => {});

    const worker = await Promise.race([initializing, startupError]);
    signal.throwIfAborted();
    activeWorker = worker;
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    return worker;
  }

  return {
    async recognize(source: ImageLike, message: string) {
      signal.throwIfAborted();
      if (!startup) {
        report({ message: "Loading OCR tools and the English language model…" });
        startup = startWorker();
      }
      const worker = await waitFor(startup, signal);
      startingOrReading = message;
      report({ message, percent: 0 });
      const result = await waitFor(worker.recognize(source), signal);
      return result.data.text.trim();
    },
    async dispose() {
      // A pending initialization handles its own cancellation when it settles.
      await activeWorker?.terminate().catch(() => {});
    },
  };
}
