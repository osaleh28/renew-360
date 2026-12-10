export function DocumentUploadPrivacyNotice({ id }: { id: string }) {
  return (
    <p id={id} className="mt-1 text-sm leading-relaxed text-slate-600">
      <strong>Fictional demonstration data only. Do not upload real patient records.</strong>{" "}
      Uploaded files and full extracted documents stay in browser memory. Entered health information and supporting excerpts from the latest comparison can stay saved in this browser for CareRoute and MedSafe.{" "}
      {process.env.NODE_ENV === "development"
        ? "Optional AI enhancement sends the selected fictional document’s text to OpenAI after you confirm."
        : "AI enhancement is unavailable in the public demo."}
    </p>
  );
}
