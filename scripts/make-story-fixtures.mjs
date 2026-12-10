// Generates the fictional "Marcus Robinson" demo records used in the capstone walkthrough.
// Run: node scripts/make-story-fixtures.mjs
// All content is synthetic. The two records intentionally disagree so a comparison surfaces
// a missing medication, a dose difference, an allergy conflict, and different follow-up timing.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const outputDirectory = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "marcus-story");

const records = {
  "01-facility-release-summary.pdf": [
    ["Facility Release Health Summary", 16],
    ["Fictional demonstration record - synthetic information only", 9],
    ["Patient: Marcus Robinson (fictional) - Release health summary", 10],
    ["", 10],
    ["Past Medical History:", 11],
    ["- Opioid use disorder", 11],
    ["- Hypertension", 11],
    ["- Type 2 diabetes", 11],
    ["Discharge Medications:", 11],
    ["- Buprenorphine-naloxone 8 mg/2 mg once daily", 11],
    ["- Lisinopril 20 mg once daily", 11],
    ["- Metformin 500 mg twice daily", 11],
    ["Drug Allergies:", 11],
    ["- Penicillin (hives)", 11],
    ["Follow-up Instructions:", 11],
    ["- Primary care visit within 7 days", 11],
  ],
  "02-community-clinic-intake.pdf": [
    ["Community Clinic Intake Note", 16],
    ["Fictional demonstration record - synthetic information only", 9],
    ["Patient: Marcus Robinson (fictional) - New patient intake", 10],
    ["", 10],
    ["PMH:", 11],
    ["- Hypertension", 11],
    ["- Type 2 diabetes", 11],
    ["Meds:", 11],
    ["- Lisinopril 10 mg once daily", 11],
    ["- Metformin 500 mg twice daily", 11],
    ["Allergies: No Known Allergies", 11],
    ["Follow-up: Primary care visit in 30 days.", 11],
  ],
};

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
  writeFileSync(join(outputDirectory, name), buildPdf(lines));
  console.log("Wrote", join("fixtures", "marcus-story", name));
}
