"use client";

import { useId, useMemo, useRef, useState, type ChangeEvent } from "react";
import type { ExtractedMedicalItem } from "@/src/lib/extract-medical-information";
import { DocumentComparison, type ComparisonSelection } from "./document-comparison";
import { MedicalDocumentReader } from "./medical-document-reader";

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

type SelectedDocument = { id: string; file: File; format: string; items?: ExtractedMedicalItem[] };
type DocumentSelection = { documents: SelectedDocument[]; notices: string[] };

function formatFileSize(bytes: number) {
  if (bytes >= BYTES_PER_MB) return `${numberFormat.format(bytes / BYTES_PER_MB)} MB`;
  if (bytes >= 1024) return `${numberFormat.format(bytes / 1024)} KB`;
  return `${numberFormat.format(bytes)} B`;
}

function addDocuments(current: SelectedDocument[], files: File[]): DocumentSelection {
  const documents = [...current];
  const notices: string[] = [];
  const selectedIds = new Set(current.map(({ id }) => id));

  for (const file of files) {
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

    const id = JSON.stringify([file.name, file.size, file.lastModified]);
    if (selectedIds.has(id)) {
      notices.push(`${file.name} is already selected.`);
      continue;
    }

    selectedIds.add(id);
    documents.push({ id, file, format: extension.toUpperCase() });
  }

  return { documents, notices };
}

export function MedicalDocumentUpload() {
  const [{ documents, notices }, setSelection] = useState<DocumentSelection>({
    documents: [],
    notices: [],
  });
  const [comparison, setComparison] = useState<ComparisonSelection>({
    firstId: "",
    secondId: "",
    submitted: false,
  });
  const readyDocuments = useMemo(() => documents.flatMap(({ id, file, items }, index) => {
    if (items === undefined) return [];
    const duplicateName = documents.some((other) => other.id !== id && other.file.name === file.name);
    const name = duplicateName ? file.name + " (selection " + (index + 1) + ")" : file.name;
    return [{ id, name, items }];
  }), [documents]);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const instructionsId = `${inputId}-instructions`;
  const storageNoteId = `${inputId}-storage-note`;

  function selectDocuments(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (files.length) {
      setSelection((current) => addDocuments(current.documents, files));
    }
  }

  function removeDocument(id: string) {
    setSelection((current) => ({
      documents: current.documents.filter((document) => document.id !== id),
      notices: [],
    }));
    setComparison((current) => current.firstId === id || current.secondId === id
      ? {
        firstId: current.firstId === id ? "" : current.firstId,
        secondId: current.secondId === id ? "" : current.secondId,
        submitted: false,
      }
      : current);
    inputRef.current?.focus();
  }

  function saveExtractedItems(id: string, items: ExtractedMedicalItem[]) {
    setSelection((current) => ({
      ...current,
      documents: current.documents.map((document) => document.id === id ? { ...document, items } : document),
    }));
  }

  return (
    <section
      aria-labelledby="upload-records-heading"
      className="min-w-0 rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-white p-5 shadow-sm sm:p-8"
    >
      <h2 id="upload-records-heading" className="text-xl font-bold text-navy sm:text-2xl">
        Upload Medical Records
      </h2>
      <p id={instructionsId} className="mt-2 text-sm leading-relaxed text-slate-700">
        Choose one or more {supportedFormats} files, up to {MAX_FILE_SIZE_MB} MB each.
      </p>
      <p id={storageNoteId} className="mt-1 text-sm leading-relaxed text-slate-600">
        Selected files, extracted text, and comparison results stay in browser memory and are cleared when you refresh this page.
        OCR and rule-based extraction run in your browser. The optional AI analysis sends the approved fictional note’s text to OpenAI after you confirm.
      </p>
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
          className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-teal-700"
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
        documents={readyDocuments}
        selection={comparison}
        onSelectionChange={setComparison}
      />

      <div className="mt-6 border-t border-slate-200 pt-5">
        <h3 className="font-semibold text-navy">Selected Documents</h3>
        <p aria-live="polite" className="mt-1 text-sm text-slate-600">
          {documents.length === 0
            ? "No files selected yet."
            : `${documents.length} ${documents.length === 1 ? "file" : "files"} selected.`}
        </p>
        {documents.length > 0 && (
          <ul className="mt-3 grid gap-2">
            {documents.map(({ id, file, format, items }) => (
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
                    className="min-h-11 rounded-lg border border-teal-200 bg-white px-3 text-sm font-semibold text-teal-800 hover:bg-teal-50"
                  >
                    Remove
                  </button>
                </div>
                <MedicalDocumentReader
                  file={file}
                  isPdf={format === "PDF"}
                  documentId={id}
                  items={items}
                  onExtract={(extracted) => saveExtractedItems(id, extracted)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
