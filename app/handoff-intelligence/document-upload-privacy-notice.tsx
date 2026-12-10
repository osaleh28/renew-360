export function DocumentUploadPrivacyNotice({ id }: { id: string }) {
  return (
    <p id={id} className="mt-1 text-sm leading-relaxed text-slate-600">
      Original files stay in browser memory and are never uploaded to a server. The text RENEW reads from each document is saved in this browser so your other pages can use it; Clear Saved Data removes it.{" "}
      {process.env.NODE_ENV === "development"
        ? "Optional AI enhancement sends the selected document’s text to OpenAI after you confirm."
        : "AI enhancement is not available on this site."}
    </p>
  );
}
