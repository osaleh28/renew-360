"use client";

import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react";
import type { ExtractedMedicalItem } from "@/src/lib/extract-medical-information";
import { readDemoResetVersion } from "../components/demo-data-reset";
import { notifyHealthInformationStorageChanged, readHealthInformationSnapshot, saveHealthInformationSnapshot, useDemoResetVersion } from "../components/use-health-information-storage";
import { createMedicationIssuesSnapshot, discardMedicationIssuesForDocument, saveMedicationIssues } from "../medsafe/medication-issues";
import type { AiAnalysisState } from "./ai-analysis-state";
import { comparisonStorageKey, createComparisonSnapshot, readComparisonSnapshot } from "./comparison-snapshot";
import type { DocumentTextSection } from "./document-reading";
import { DocumentComparison, type ComparisonSelection } from "./document-comparison";
import { createDocumentComparisonWorkflow, type AnalyzeForComparison } from "./document-comparison-workflow";
import { DocumentUploadPrivacyNotice } from "./document-upload-privacy-notice";
import { MedicalDocumentReader } from "./medical-document-reader";
import { UnifiedMedicalSummary } from "./unified-medical-summary";
import { useSavedComparison } from "./use-saved-comparison";
import { addLibraryDocuments, readRecordLibrary, recordLibraryStorageKey } from "../records/record-library";

const MAX_FILE_SIZE_MB = 25;
const BYTES_PER_MB = 1024 * 1024;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * BYTES_PER_MB;

const fileTypes = new Map([
  ["pdf", "application/pdf"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["png", "image/png"],
]);

const acceptedFiles = [
  ...Array.from(fileTypes.keys(), (extension) => `.${extension}`),
  ...new Set(fileTypes.values()),
].join(",");

const supportedFormats = "PDF, JPG, JPEG, and PNG";
const numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

type SelectedDocument = {
  id: string;
  file: File;
  format: string;
  items?: ExtractedMedicalItem[];
  sections?: readonly DocumentTextSection[];
  aiAnalysis?: AiAnalysisState;
};
type DocumentSelection = { documents: SelectedDocument[]; notices: string[] };

function formatFileSize(bytes: number) {
  if (bytes >= BYTES_PER_MB) return `${numberFormat.format(bytes / BYTES_PER_MB)} MB`;
  if (bytes >= 1024) return `${numberFormat.format(bytes / 1024)} KB`;
  return `${numberFormat.format(bytes)} B`;
}

function fileKey(file: File) {
  return JSON.stringify([file.name, file.size, file.lastModified]);
}

/** A stable id from the file name and text, so reading the same file twice does not add it twice. */
function libraryId(name: string, sections: readonly DocumentTextSection[]) {
  let hash = 0x811c9dc5;
  for (const character of name + "\u0000" + sections.map(({ text }) => text).join("\u0000")) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0;
  }
  return "upload-" + hash.toString(16).padStart(8, "0");
}

function addDocuments(current: SelectedDocument[], files: Pick<SelectedDocument, "id" | "file">[]): DocumentSelection {
  const documents = [...current];
  const notices: string[] = [];
  const selectedFiles = new Set(current.map(({ file }) => fileKey(file)));

  for (const { id, file } of files) {
    const extension = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase() ?? "";
    const expectedMime = fileTypes.get(extension);

    if (!expectedMime || (file.type && file.type.toLowerCase() !== expectedMime)) {
      notices.push(`${file.name} has an unsupported format. Choose ${supportedFormats} files.`);
      continue;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      notices.push(`${file.name} exceeds the ${MAX_FILE_SIZE_MB} MB per-file limit.`);
      continue;
    }

    const key = fileKey(file);
    if (selectedFiles.has(key)) {
      notices.push(`${file.name} is already selected.`);
      continue;
    }

    selectedFiles.add(key);
    documents.push({ id, file, format: extension.toUpperCase() });
  }

  return { documents, notices };
}

export function MedicalDocumentUpload({ demoPatientId }: { demoPatientId?: string }) {
  const [{ documents, notices }, setSelection] = useState<DocumentSelection>({
    documents: [],
    notices: [],
  });
  const [summaryDocumentId, setSummaryDocumentId] = useState("");
  const [medSafeError, setMedSafeError] = useState<string>();
  const [comparisonSaveError, setComparisonSaveError] = useState<string>();
  const [libraryNotice, setLibraryNotice] = useState<string>();
  const [comparison, setComparison] = useState<ComparisonSelection>({
    firstId: "",
    secondId: "",
  });
  const [comparisonWorkflow] = useState(createDocumentComparisonWorkflow);
  const resetVersion = useDemoResetVersion();
  const savedComparison = useSavedComparison(demoPatientId);
  const analyzers = useRef(new Map<string, AnalyzeForComparison>());
  useEffect(() => comparisonWorkflow.cancel, [comparisonWorkflow]);

  const comparisonDocuments = useMemo(() => documents.map(({ id, file, items, sections, aiAnalysis }, index) => {
    const duplicateName = documents.some((other) => other.id !== id && other.file.name === file.name);
    const name = duplicateName ? file.name + " (selection " + (index + 1) + ")" : file.name;
    return { id, name, items, sections, aiAnalysis };
  }), [documents]);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const instructionsId = `${inputId}-instructions`;
  const storageNoteId = `${inputId}-storage-note`;

  function selectDocuments(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? [], (file) => ({
      id: crypto.getRandomValues(new Uint32Array(4)).join("-"),
      file,
    }));
    event.currentTarget.value = "";
    if (files.length) {
      setSelection((current) => addDocuments(current.documents, files));
      setReadAllResult(undefined);
    }
  }

  function removeDocument(id: string) {
    setReadAllResult(undefined);
    if (demoPatientId) {
      try {
        const key = comparisonStorageKey(demoPatientId);
        const snapshot = readComparisonSnapshot(window.localStorage.getItem(key), demoPatientId);
        if (snapshot?.documents.some((document) => document.id === id)) window.localStorage.removeItem(key);
      } catch {
        setComparisonSaveError("Could not clear the saved comparison excerpts for this document.");
      }
      try {
        discardMedicationIssuesForDocument(window.localStorage, demoPatientId, id);
      } catch {
        setMedSafeError("Could not clear the saved medication excerpts for this document.");
      }
      notifyHealthInformationStorageChanged();
    }
    if (comparison.firstId === id || comparison.secondId === id) comparisonWorkflow.cancel();
    setSelection((current) => ({
      documents: current.documents.filter((document) => document.id !== id),
      notices: [],
    }));
    setSummaryDocumentId((current) => current === id ? "" : current);
    setComparison((current) => current.firstId === id || current.secondId === id
      ? {
        firstId: current.firstId === id ? "" : current.firstId,
        secondId: current.secondId === id ? "" : current.secondId,
      }
      : current);
    inputRef.current?.focus();
  }

  function saveExtractedItems(id: string, items: ExtractedMedicalItem[], sections: readonly DocumentTextSection[]) {
    if (readDemoResetVersion() !== resetVersion) return;
    setSelection((current) => ({
      ...current,
      documents: current.documents.map((document) => document.id === id ? { ...document, items, sections } : document),
    }));
    const file = documents.find((document) => document.id === id)?.file;
    if (!demoPatientId || !file || !sections.some(({ text }) => text.trim())) return;
    const key = recordLibraryStorageKey(demoPatientId);
    const raw = readHealthInformationSnapshot(key);
    const next = addLibraryDocuments(readRecordLibrary(raw, demoPatientId), [{
      id: libraryId(file.name, sections), name: file.name, source: "upload", addedAt: Date.now(),
      sections: sections.map(({ text, pageNumber, method }) => ({ text, method, ...(pageNumber ? { pageNumber } : {}) })),
    }]);
    const saved = next ? saveHealthInformationSnapshot(key, next, raw, resetVersion) : "too-large";
    setLibraryNotice(saved === "saved" ? undefined : saved === "too-large"
      ? `${file.name} was read, but your saved records are full. Remove a record below to make room.`
      : `${file.name} was read, but could not be saved to your records in this browser.`);
  }

  function saveAiAnalysis(id: string, aiAnalysis: AiAnalysisState) {
    if (readDemoResetVersion() !== resetVersion) return;
    if (aiAnalysis.status === "confirming") setSummaryDocumentId(id);
    setSelection((current) => ({
      ...current,
      documents: current.documents.map((document) => document.id === id ? { ...document, aiAnalysis } : document),
    }));
  }

  const [readingAll, setReadingAll] = useState(false);
  const [readAllResult, setReadAllResult] = useState<{ added: number; total: number; failed: string[] }>();
  async function readAllDocuments() {
    setReadingAll(true);
    setReadAllResult(undefined);
    const failed: string[] = [];
    for (const { id, file, items } of documents) {
      if (items) continue;
      const analyze = analyzers.current.get(id);
      const ok = analyze ? await analyze(() => {}).then(() => true, () => false) : false;
      if (!ok) failed.push(file.name);
    }
    setReadingAll(false);
    setReadAllResult({ added: documents.length - failed.length, total: documents.length, failed });
  }

  function changeComparisonSelection(selection: ComparisonSelection) {
    comparisonWorkflow.cancel();
    setComparison(selection);
  }

  function compareSelectedDocuments() {
    const { firstId, secondId } = comparison;
    const first = comparisonDocuments.find(({ id }) => id === firstId);
    const second = comparisonDocuments.find(({ id }) => id === secondId);
    if (!first || !second) return;

    void comparisonWorkflow.run({
      first, second,
      getAnalyzer: (id) => analyzers.current.get(id),
      onProgress: (progress) => setComparison({ firstId, secondId, progress }),
      onComplete: (result) => {
        if (readDemoResetVersion() !== resetVersion) return;
        const identity = {
          patientId: demoPatientId ?? "",
          comparisonId: crypto.getRandomValues(new Uint32Array(4)).join("-"),
          completedAt: Date.now(),
        };
        const evidence = createComparisonSnapshot(result, identity);
        setComparison({ firstId, secondId, result, evidence });
        if (!demoPatientId) return;
        const key = comparisonStorageKey(demoPatientId);
        const saved = saveHealthInformationSnapshot(key, evidence, readHealthInformationSnapshot(key), resetVersion);
        setComparisonSaveError(saved === "saved" ? undefined : "Comparison completed. Could not save these excerpts in this browser.");
        try {
          const snapshot = createMedicationIssuesSnapshot(result, identity);
          if (readDemoResetVersion() !== resetVersion) return;
          saveMedicationIssues(window.localStorage, snapshot);
          notifyHealthInformationStorageChanged();
          setMedSafeError(undefined);
        } catch {
          setMedSafeError("Comparison completed. Could not save the medication discrepancy excerpts.");
        }
      },
      onError: (error) => setComparison({ firstId, secondId, error }),
    });
  }

  return (
    <section
      aria-labelledby="upload-records-heading"
      className="min-w-0 rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-surface p-5 shadow-sm sm:p-8"
    >
      <h2 id="upload-records-heading" className="text-xl font-bold text-navy sm:text-2xl">
        Upload Medical Records
      </h2>
      <p id={instructionsId} className="mt-2 text-sm leading-relaxed text-slate-700">
        Choose one or more {supportedFormats} files, up to {MAX_FILE_SIZE_MB} MB each.
      </p>
      <DocumentUploadPrivacyNotice id={storageNoteId} />
      <div className="mt-4">
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          multiple
          accept={acceptedFiles}
          aria-describedby={`${instructionsId} ${storageNoteId}`}
          onChange={selectDocuments}
          className="peer sr-only"
        />
        <label
          htmlFor={inputId}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-ink hover:bg-teal-900 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-teal-700"
        >
          Choose medical record files
        </label>
      </div>

      {notices.length > 0 && (
        <ul role="alert" className="mt-4 list-disc space-y-1 rounded-lg border border-slate-200 bg-canvas py-3 pr-3 pl-8 text-sm wrap-anywhere text-navy">
          {notices.map((notice, index) => <li key={`${index}-${notice}`}>{notice}</li>)}
        </ul>
      )}

      <DocumentComparison
        documents={comparisonDocuments}
        selection={comparison}
        savedComparison={savedComparison}
        onSelectionChange={changeComparisonSelection}
        onCompare={compareSelectedDocuments}
      />
      {comparisonSaveError && <p role="alert" className="mt-3 text-sm text-slate-700">{comparisonSaveError}</p>}
      {medSafeError && <p role="alert" className="mt-3 text-sm text-slate-700">{medSafeError}</p>}

      {libraryNotice && <p role="alert" className="mt-3 text-sm text-slate-700">{libraryNotice}</p>}

      <div className="mt-6 border-t border-slate-200 pt-5">
        <h3 className="font-semibold text-navy">Selected Documents</h3>
        <p aria-live="polite" className="mt-1 text-sm text-slate-600">
          {documents.length === 0
            ? "No files selected yet."
            : `${documents.length} ${documents.length === 1 ? "file" : "files"} selected.`}
        </p>
        {documents.some(({ items }) => !items) && (
          <button type="button" onClick={() => void readAllDocuments()} disabled={readingAll}
            className="mt-3 min-h-11 rounded-lg bg-teal-800 px-4 text-sm font-semibold text-ink enabled:hover:bg-teal-900 disabled:opacity-60">
            {readingAll ? "Reading documents…" : "Read all and add to my records"}
          </button>
        )}
        {readAllResult && !readingAll && (
          <p role="status" className={`mt-3 text-sm font-semibold ${readAllResult.failed.length ? "text-rose-800" : "text-teal-800"}`}>
            {readAllResult.failed.length
              ? `${readAllResult.added} of ${readAllResult.total} documents are in your records. Could not read: ${readAllResult.failed.join(", ")}. Choose "Read all and add to my records" to try again.`
              : `All ${readAllResult.total} documents are in your records.`}
          </p>
        )}
        {documents.length > 0 && (
          <ul className="mt-3 grid gap-2">
            {documents.map(({ id, file, format, items, aiAnalysis }) => (
              <li key={id} className="min-w-0 rounded-lg border border-slate-200 bg-canvas p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="text-sm font-semibold wrap-anywhere text-navy">{file.name}</p>
                    <p className="mt-0.5 text-sm text-slate-600">{format} · {formatFileSize(file.size)}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${file.name}`}
                    onClick={() => removeDocument(id)}
                    className="min-h-11 rounded-lg border border-teal-200 bg-surface px-3 text-sm font-semibold text-teal-800 hover:bg-teal-50"
                  >
                    Remove
                  </button>
                </div>
                <MedicalDocumentReader
                  file={file}
                  isPdf={format === "PDF"}
                  documentId={id}
                  analyzedLocally={items !== undefined}
                  aiAnalysis={aiAnalysis}
                  onAnalyze={() => setSummaryDocumentId(id)}
                  onExtract={(extracted, sections) => saveExtractedItems(id, extracted, sections)}
                  onAiAnalysis={(analysis) => saveAiAnalysis(id, analysis)}
                  analyzerRef={(analyze) => {
                    if (analyze) analyzers.current.set(id, analyze);
                    else analyzers.current.delete(id);
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      <UnifiedMedicalSummary
        documents={documents}
        selectedId={summaryDocumentId}
        onSelect={setSummaryDocumentId}
      />
    </section>
  );
}
