import { getDocument, GlobalWorkerOptions, PDFWorker } from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy, TextItem } from "pdfjs-dist/types/src/display/api";
import type { DocumentTextSection, ReadingProgress } from "./document-reading";
import type { createOcrReader } from "./ocr-text";
import { excludeDischargeEditorialCallouts } from "./pdf-editorial-callouts.ts";

const MIN_SELECTABLE_CHARACTERS = 20;
const MAX_CANVAS_SIDE = 4096;
const MAX_CANVAS_PIXELS = 10_000_000;

const pdfImageDecoders = new Map([
  ["jbig2.wasm", new URL("pdfjs-dist/wasm/jbig2.wasm", import.meta.url)],
  ["openjpeg.wasm", new URL("pdfjs-dist/wasm/openjpeg.wasm", import.meta.url)],
]);

class PdfBinaryData {
  async fetch({ kind, filename }: { kind: string; filename: string }) {
    const asset = kind === "wasmUrl" && pdfImageDecoders.get(filename);
    if (!asset) throw new Error("This PDF support asset is unavailable.");
    const response = await fetch(asset);
    if (!response.ok) throw new Error("Could not load the PDF image decoder.");
    return new Uint8Array(await response.arrayBuffer());
  }
}

function isHorizontal(item: TextItem) {
  return item.dir !== "ttb" && Math.abs(item.transform[1]) < 0.1;
}

function joinTextItems(items: TextItem[]) {
  const lines: string[] = [];
  let line = "";
  let previous: TextItem | undefined;

  function finishLine() {
    if (line.trim()) lines.push(line.trim());
    line = "";
    previous = undefined;
  }

  for (const item of items) {
    if (item.str) {
      // Honor PDF.js text order and use baselines for runs without an explicit break.
      if (previous && isHorizontal(previous) && isHorizontal(item)) {
        const baselineChange = Math.abs(item.transform[5] - previous.transform[5]);
        const lineThreshold = Math.max(2, Math.min(item.height, previous.height) * 0.65);
        if (baselineChange > lineThreshold) finishLine();
      }

      if (previous?.dir === "ltr" && item.dir === "ltr" && isHorizontal(previous) && isHorizontal(item)) {
        const gap = item.transform[4] - (previous.transform[4] + previous.width);
        if (gap > Math.max(1, item.height * 0.2) && !/\s$/.test(line) && !/^\s/.test(item.str)) {
          line += " ";
        }
      }

      line += item.str;
      if (item.str.trim()) previous = item;
    }
    if (item.hasEOL) finishLine();
  }
  finishLine();

  return lines.join("\n");
}

const workerUrl = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url);
/** Opening a PDF takes well under a second; this long means the PDF reader never started. */
const PDF_OPEN_TIMEOUT_MS = 20_000;

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/**
 * Starts a PDF.js worker that belongs to this one read. PDF.js's shared worker falls back to a main-thread
 * worker for the rest of the page once a single load fails, so a brief network or dev-server hiccup would make
 * every later PDF unreadable. An own worker per read keeps a failure contained, and a retry can load a fresh copy.
 */
function startPdfWorker(attempt: number) {
  const url = new URL(workerUrl.href, globalThis.location?.href);
  if (attempt > 1) url.searchParams.set("attempt", String(attempt));
  // Outside a browser (the Node tests), PDF.js runs its worker code in the same thread.
  if (typeof Worker === "undefined") {
    GlobalWorkerOptions.workerSrc = url.href;
    return { failed: new Promise<never>(() => {}), stop() {} };
  }
  const port = new Worker(url, { type: "module" });
  const failed = new Promise<never>((_, reject) => {
    port.addEventListener("error", (event) => {
      event.preventDefault();
      reject(new Error("Could not start the PDF reader."));
    }, { once: true });
  });
  failed.catch(() => {});
  const worker = PDFWorker.create({ port });
  return { worker, failed, stop() { worker.destroy(); port.terminate(); } };
}

async function withPdfOnce<T>(
  data: Uint8Array,
  signal: AbortSignal,
  attempt: number,
  read: (pdf: PDFDocumentProxy) => Promise<T>,
): Promise<T> {
  const { worker, failed, stop } = startPdfWorker(attempt);
  const task = getDocument({ data, worker, useWorkerFetch: false, BinaryDataFactory: PdfBinaryData });
  let disposal: Promise<void> | undefined;
  function dispose() {
    // A worker that never started cannot answer the destroy request, so do not wait on it for long.
    disposal ??= Promise.race([task.destroy().catch(() => {}), delay(2_000)]).finally(stop);
    return disposal;
  }

  signal.addEventListener("abort", dispose, { once: true });
  try {
    const timedOut = delay(PDF_OPEN_TIMEOUT_MS).then(() => { throw new Error("The PDF reader did not start."); });
    timedOut.catch(() => {});
    const pdf = await Promise.race([task.promise, failed, timedOut]);
    signal.throwIfAborted();
    return await Promise.race([read(pdf), failed]);
  } finally {
    signal.removeEventListener("abort", dispose);
    await dispose();
  }
}

async function withPdf<T>(
  file: File,
  signal: AbortSignal,
  read: (pdf: PDFDocumentProxy) => Promise<T>,
): Promise<T> {
  signal.throwIfAborted();
  const bytes = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  try {
    // PDF.js takes ownership of the buffer it is given, so each attempt gets its own copy.
    return await withPdfOnce(bytes.slice(), signal, 1, read);
  } catch (error) {
    if (signal.aborted || (error instanceof Error && error.name === "PasswordException")) throw error;
    console.warn(`Retrying ${file.name} with a fresh PDF reader`, error);
    return withPdfOnce(bytes.slice(), signal, 2, read);
  }
}

async function renderPage(page: PDFPageProxy, canvas: HTMLCanvasElement, scaleLimit: number, signal: AbortSignal) {
  signal.throwIfAborted();
  const { width, height } = page.getViewport({ scale: 1 });
  const scale = Math.min(scaleLimit, MAX_CANVAS_SIDE / Math.max(width, height), Math.sqrt(MAX_CANVAS_PIXELS / (width * height)));
  const viewport = page.getViewport({ scale });
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));

  const render = page.render({ canvas, viewport });
  const cancel = () => render.cancel();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    await render.promise;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

export async function renderOriginalPdfPage(file: File, pageNumber: number, canvas: HTMLCanvasElement, signal: AbortSignal) {
  await withPdf(file, signal, async (pdf) => {
    const page = await pdf.getPage(pageNumber);
    try {
      await renderPage(page, canvas, 1.5, signal);
    } finally {
      page.cleanup();
    }
  });
}

function countCharacters(text: string) {
  return text.replace(/\s/g, "").length;
}

export async function extractPdfText(
  file: File,
  signal: AbortSignal,
  report: (progress: ReadingProgress) => void,
): Promise<DocumentTextSection[]> {
  return withPdf(file, signal, async (pdf) => {
    const sections: DocumentTextSection[] = [];
    let ocr: ReturnType<typeof createOcrReader> | undefined;
    let dischargeForm = false;
    try {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        signal.throwIfAborted();
        report({ message: `Reading PDF page ${pageNumber} of ${pdf.numPages}…` });
        const page = await pdf.getPage(pageNumber);
        try {
          const content = await page.getTextContent();
          const items = content.items.filter((item): item is TextItem => "str" in item);
          const originalText = joinTextItems(items);
          if (pageNumber === 1) {
            dischargeForm = /\bgeneral internal medicine discharge summary\b/i.test(originalText) &&
              /conditions impacting hospital los/i.test(originalText);
          }
          const text = dischargeForm
            ? joinTextItems(excludeDischargeEditorialCallouts(items, await page.getOperatorList()))
            : originalText;
          const selectable: DocumentTextSection = { pageNumber, text, method: "Selectable text" };

          if (countCharacters(text) >= MIN_SELECTABLE_CHARACTERS) {
            sections.push(selectable);
            continue;
          }

          const canvas = document.createElement("canvas");
          try {
            if (!ocr) {
              const { createOcrReader } = await import("./ocr-text");
              ocr = createOcrReader(signal, report);
            }
            report({ message: `Preparing page ${pageNumber} of ${pdf.numPages} for OCR…` });
            await renderPage(page, canvas, 3, signal);
            const recognized = await ocr.recognize(canvas, `Running OCR on page ${pageNumber} of ${pdf.numPages}…`);
            if (recognized && countCharacters(recognized) >= countCharacters(text)) {
              sections.push({ pageNumber, text: recognized, method: "OCR" });
            } else if (text) {
              sections.push({ ...selectable, notice: "OCR did not recover additional text. Review the original page." });
            } else {
              sections.push({ pageNumber, text: "", method: "OCR", notice: "OCR did not recognize text on this page. Review the original page." });
            }
          } catch {
            signal.throwIfAborted();
            const notice = "OCR could not read this page. Review the original page.";
            sections.push(text ? { ...selectable, notice } : { pageNumber, text: "", method: "OCR", notice });
          } finally {
            canvas.width = 0;
            canvas.height = 0;
          }
        } finally {
          page.cleanup();
        }
      }
      signal.throwIfAborted();
      return sections;
    } finally {
      await ocr?.dispose();
    }
  });
}
