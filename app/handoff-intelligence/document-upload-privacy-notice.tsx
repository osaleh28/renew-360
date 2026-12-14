export function DocumentUploadPrivacyNotice({ id }: { id: string }) {
  return (
    <p id={id} className="mt-1 text-sm leading-relaxed text-slate-600">
      Original files stay in browser memory and are never uploaded to a server. The text RENEW reads from each document is saved in this browser so your other pages can use it; press Remove under My Saved Records to delete it. When you analyze a document, RENEW also sends its text to OpenAI for a deeper AI read, so use practice records like the samples, not your real ones.
    </p>
  );
}
