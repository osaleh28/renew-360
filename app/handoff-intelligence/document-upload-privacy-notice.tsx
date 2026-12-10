export function DocumentUploadPrivacyNotice({ id }: { id: string }) {
  return (
    <p id={id} className="mt-1 text-sm leading-relaxed text-slate-600">
      Uploaded files and full extracted documents stay in browser memory. Entered health information and supporting excerpts from the latest comparison can stay saved in this browser.{" "}
      {process.env.NODE_ENV === "development"
        ? "Optional AI enhancement sends the selected document’s text to OpenAI after you confirm."
        : "AI enhancement is not available on this site."}
    </p>
  );
}
