export function DocumentUploadPrivacyNotice({ id }: { id: string }) {
  return (
    <p id={id} className="mt-1 text-sm leading-relaxed text-slate-600">
      <strong>Fictional demonstration data only. Do not upload real patient records.</strong>{" "}
      Files, extracted text, and full comparisons stay in browser memory. Entered health information and medication excerpts from the latest comparison can stay saved in this browser.{" "}
      {process.env.NODE_ENV === "development"
        ? "Optional AI enhancement sends the selected fictional document’s text to OpenAI after you confirm."
        : "AI enhancement is unavailable in the public demo."}
    </p>
  );
}
