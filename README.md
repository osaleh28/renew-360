# RENEW 360

RENEW 360 is a fictional-data demonstration of healthcare continuity after incarceration. It explores how people returning to their communities, and the reentry navigators, care coordinators, and healthcare professionals who support them, could organize health information, review medication access concerns, and plan next steps.

## Features

| Area | What you can do |
| --- | --- |
| Dashboard | Review the fictional patient profile and enter demonstration health information, including conditions, medications, and allergies. |
| Handoff Intelligence | Read PDFs and scanned documents with text extraction and OCR, analyze them locally, and compare two records for possible differences. Findings include source quotations and page references where available. Local development also offers optional AI enhancement with explicit consent. |
| MedSafe | Review the profile’s medication list, estimate full days of supply from user-entered values, track verification tasks, and review possible medication issues from the latest document comparison. A continuity action plan brings together saved supply concerns and record issues. |
| CareRoute | Rank record differences by urgency, using days of medication left. **My Care Route** is a structured navigation workflow. It tracks each attempt to reach care through five distinct levels: provider suggested, contact attempt reported, appointment reported as scheduled, visit reported as completed, and connection verified by an authorized source (simulated in this prototype and always labeled as such). When a provider does not work out, the attempt and reason are kept in the route history, another pathway is suggested (another listing, an official directory, or a pharmacy when medication is at stake), and medication concerns stay open until a visit is reported and the patient marks them discussed. Providers come from live Google listings when enabled, or from official directories. |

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

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Fictional PDFs for Handoff Intelligence are available in [`fixtures/medical-extraction`](fixtures/medical-extraction). For the end-to-end demo story, compare the two records in [`fixtures/sample-records`](fixtures/sample-records) (regenerate them with `node scripts/make-story-fixtures.mjs`).

### Optional AI enhancement

Local analysis and comparison work without an API key. To enable optional AI enhancement, copy [`.env.example`](.env.example) to `.env.local`, set `OPENAI_API_KEY` in that local file, and restart the development server. Keep the key server-side and keep `.env.local` out of Git. Leave the optional model overrides blank to use the application defaults.

AI enhancement sends the selected document’s extracted text to OpenAI only after you explicitly confirm it is fictional and approved for external processing. The enhancement route is limited to local development. Provider charges may apply.

### Optional live nearby healthcare search

CareRoute can use Google Places API (New) to look up general clinic and pharmacy listings. This feature is off by default. The official resource links, including HRSA ZIP search, work without Google credentials. Google listings do not establish Medicaid acceptance, prices, or pharmacy assistance eligibility. Transportation assistance uses official directory links.

To enable live search deliberately, configure the following server environment variables and rebuild. For a hosted demo, keep Preview disabled unless it has its own controls.

| Environment variable | Purpose |
| --- | --- |
| `GOOGLE_PLACES_LIVE_SEARCH` | Set to `true` only after configuring the key and limiter. |
| `GOOGLE_PLACES_API_KEY` | A billing-enabled server key restricted to Places API (New). Apply a server IP restriction if using fixed egress. |
| `GOOGLE_PLACES_INCLUDE_PHONE` | Optional. Set to `true` to request phone numbers when listed. This field uses the [Nearby Search Enterprise SKU](https://developers.google.com/maps/documentation/places/web-service/nearby-search). |
| `UPSTASH_REDIS_REST_URL` | The HTTPS REST endpoint of a shared Upstash Redis database for request counters. |
| `UPSTASH_REDIS_REST_TOKEN` | The server-only read/write REST token used for the atomic counter update. |

Before enabling, set a conservative quota for Nearby Search (New) in Google Cloud and configure budget alerts. Budget alerts notify you about spend. Use quotas and the application’s request cap to limit usage. The application allows up to **5 searches per UTC minute and 25 per UTC day**, shared across instances using the same Redis database. It stops before calling Google if the limiter is missing or unavailable. Redis receives counter keys only. Keep request-body logging disabled. [Places API quotas and billing](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing), [Google Cloud budget alerts](https://docs.cloud.google.com/billing/docs/how-to/budgets)

For local development only, you can leave both `UPSTASH_REDIS_REST_*` values blank. The development server then enforces the same limits in memory. Production builds still require the shared limiter.

CareRoute saves only Google **place IDs** in the care route, as Google's terms allow. Listing names and addresses are looked up again by ID (a separate limit of 20 per minute and 100 per day) and held in page memory only.

Live search uses current browser coordinates only after a separate user click. Google receives coordinates and a category, while ZIP searches use the existing official resource links. Searches return at most five listings within 8 km. Results and coordinates stay in temporary memory. See the in-app [location search terms and privacy notice](http://127.0.0.1:3000/nearby-healthcare-privacy) and [Google’s Places API policies](https://developers.google.com/maps/documentation/places/web-service/policies).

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
