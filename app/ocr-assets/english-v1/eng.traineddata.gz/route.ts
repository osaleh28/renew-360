import { readFileSync } from "node:fs";
import { join } from "node:path";

export function GET() {
  const model = readFileSync(join(process.cwd(), "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"));
  return new Response(new Uint8Array(model), {
    headers: { "Content-Type": "application/gzip", "Cache-Control": "public, max-age=86400" },
  });
}
