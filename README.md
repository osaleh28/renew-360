# RENEW 360

RENEW 360 is a fictional-data demonstration of healthcare continuity after incarceration. It explores how people returning to their communities, and the reentry navigators, care coordinators, and healthcare professionals who support them, could organize health information, review medication access concerns, and plan next steps.

## Features

| Area | What you can do |
| --- | --- |
| Dashboard | Review the fictional patient profile and enter demonstration health information, medications, and barriers to care. |
| Handoff Intelligence | Read PDFs and scanned documents with text extraction and OCR, analyze them locally, and compare two records for possible differences. Findings include source quotations and page references where available. Local development also offers optional AI enhancement with explicit consent. |
| MedSafe | Review the profile’s medication list, estimate full days of supply from user-entered values, track verification tasks, and review possible medication issues from the latest document comparison. A continuity action plan brings together saved supply concerns and record issues. |
| CareRoute | Get general next-step suggestions based on recorded healthcare barriers. Record whether a step worked and see an alternative when it did not. |

## Technology

- Next.js App Router, React, TypeScript, and Tailwind CSS
- PDF.js for PDF text extraction and Tesseract.js for OCR
- Browser `localStorage` for demonstration profile data and progress
- OpenAI Node.js SDK for optional, server-side enhancement in local development
- Node.js test runner and ESLint

## Run locally

Use Node.js 24 with npm. From the repository root, run:

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Fictional PDFs for Handoff Intelligence are available in [`fixtures/medical-extraction`](fixtures/medical-extraction).

### Optional AI enhancement

Local analysis and comparison work without an API key. To enable optional AI enhancement, copy [`.env.example`](.env.example) to `.env.local`, set `OPENAI_API_KEY` in that local file, and restart the development server. Keep the key server-side and keep `.env.local` out of Git. Leave the optional model overrides blank to use the application defaults.

AI enhancement sends the selected document’s extracted text to OpenAI only after you explicitly confirm it is fictional and approved for external processing. The enhancement route is limited to local development. Provider charges may apply.

## Checks

Run these commands from the repository root:

```sh
npx tsc --noEmit --incremental false
npm run lint
npm test
npm run build
```

Automated tests use synthetic data and mocked AI responses. They require no OpenAI key.

## Demo limitations and privacy

- Use fictional data only. Do not enter real patient information or upload clinical records from actual patients.
- Saved demonstration profiles, medication inputs, verification and navigation progress, and medication discrepancy excerpts may persist in the browser on this device. Clear the site’s browser data to remove saved demo information. Original uploads and full comparison results are held in memory.
- Extraction can miss or misread information. Source-linked findings, possible discrepancies, and supply estimates need human review. Checklist and navigation progress reflect what the user reports.
- This prototype provides general planning and navigation support. It does not verify prescriptions, recommend treatment, book appointments, or establish service eligibility or availability. It has no production authentication or clinical data safeguards.
