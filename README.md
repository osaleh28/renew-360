# RENEW 360

RENEW 360 is a fictional-data demonstration of healthcare continuity after incarceration. It explores how people returning to their communities, and the reentry navigators, care coordinators, and healthcare professionals who support them, could organize health information, review medication access concerns, and plan next steps.

## Features

| Area | What you can do |
| --- | --- |
| Home | See your records at a glance (how many discrepancies are open), then keep your own lists of conditions, medications and allergies, each with None and Not sure / Unknown. |
| My Documents | Upload PDFs and scanned documents. RENEW reads them with text extraction and OCR, saves the extracted text in this browser, and checks every record against the others; differences appear in My Discrepancies. |
| My Discrepancies | Every place your records disagree, change, or leave something out, with the original source, why it may matter, questions to ask, and a status you track. Resolving one requires a note on who confirmed it. "Your list vs. your records" compares what you entered on Home with your records: a different dose, or something on one side but not the other. |
| My Health | Your health timeline: your records in date order and what changed between them. |
| Doctor Visit Prep and Health Passport | Printable questions for your next appointment, and a passport for you and your doctor with your medications, conditions, allergies, lab results, history, providers, and plans, separating confirmed, unresolved, and self-reported information. |
| Ren | A friendly stethoscope helper on every page. Answers questions from your records, explains medical words, and helps you find your way around the app, with sources and uncertainty notes. No AI model is used. |

## Technology

- Next.js App Router, React, TypeScript, and Tailwind CSS
- PDF.js for PDF text extraction and Tesseract.js for OCR
- Browser `localStorage` for demonstration profile data and progress, kept separately for each account: signing in shows only that account's saved data, and logging out packs it away so the next person on the browser starts empty
- OpenAI Node.js SDK for optional, server-side enhancement in local development
- Node.js test runner and ESLint

## Run locally

Use Node.js 24 with npm. From the repository root, run:

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Fictional PDFs for My Documents are available in [`fixtures/medical-extraction`](fixtures/medical-extraction). For the end-to-end demo story, upload the six records in [`fixtures/sample-records/history`](fixtures/sample-records/history) (regenerate them with `node scripts/make-story-fixtures.mjs`).

**Try the demo:** open `/demo`, press **Sign in to the demo** (or log in with `demo1234@email.com` / `demo1234`), then **Load sample records**, which loads and reads the six story records from [`public/sample-records`](public/sample-records). My Documents also has a **Use sample records** button. The demo account is created in each browser the first time it is used. If you regenerate the fixtures, copy them to `public/sample-records` too.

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
- Extraction can miss or misread information. Source-linked findings and possible discrepancies need human review. Health information on the Passport is what the user reports; once there are records, each item shows whether it matches them.
- This prototype provides general planning and navigation support. It does not verify prescriptions, recommend treatment, book appointments, or establish service eligibility or availability. It has no production authentication or clinical data safeguards.
