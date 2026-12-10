// Generates the fictional "Marcus Robinson" demo records used in the capstone walkthrough.
// Run: node scripts/make-story-fixtures.mjs
// All content is synthetic (a made-up patient for the demo). The two records intentionally disagree so a comparison surfaces
// a missing medication, a dose difference, an allergy conflict, and different follow-up timing. The release summary also
// carries abnormal labs the clinic intake does not mention, and the intake lists an ACE inhibitor with an ARB. The history
// folder holds earlier dated records for the health timeline.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sampleRecords } from "../src/data/sample-records.ts";

const outputDirectory = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "marcus-story");

// The record content lives in src/data/sample-records.ts so the app's built-in sample patient matches these PDFs.
const records = Object.fromEntries(sampleRecords.map(({ fileName, lines }) => [fileName, lines]));

function escapePdfText(text) {
  return text.replace(/[\\()]/g, (character) => "\\" + character);
}

function buildPdf(lines) {
  let y = 740;
  const commands = ["BT"];
  for (const [text, size] of lines) {
    commands.push(`/F1 ${size} Tf`, `1 0 0 1 72 ${y} Tm`, `(${escapePdfText(text)}) Tj`);
    y -= size + 9;
  }
  commands.push("ET");
  const stream = commands.join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

mkdirSync(outputDirectory, { recursive: true });
for (const [name, lines] of Object.entries(records)) {
  mkdirSync(dirname(join(outputDirectory, name)), { recursive: true });
  writeFileSync(join(outputDirectory, name), buildPdf(lines));
  console.log("Wrote", join("fixtures", "marcus-story", name));
}
