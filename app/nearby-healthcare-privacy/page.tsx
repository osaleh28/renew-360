import type { Metadata } from "next";

export const metadata: Metadata = { title: "Location Search Terms and Privacy" };

export default function NearbyHealthcarePrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-8 text-slate-700">
      <h1 className="text-3xl font-bold text-navy">Location Search Terms and Privacy</h1>
      <section className="space-y-2" aria-labelledby="location-terms">
        <h2 id="location-terms" className="text-xl font-semibold text-navy">Terms of use</h2>
        <p>RENEW Health is a fictional demonstration. Nearby search results are general listings. Confirm services, insurance, and availability with providers directly.</p>
        <p>Using the live search is subject to the <a className="underline" href="https://policies.google.com/terms">Google Terms of Service</a> and <a className="underline" href="https://www.google.com/help/terms_maps/">Google Maps Additional Terms of Service</a>.</p>
      </section>
      <section className="space-y-2" aria-labelledby="location-privacy">
        <h2 id="location-privacy" className="text-xl font-semibold text-navy">Privacy</h2>
        <p>If you choose <strong>Share location and search</strong>, RENEW Health sends your current coordinates and search category to Google through its server to return nearby listings. The search does not send patient information or barrier descriptions.</p>
        <p>RENEW Health keeps coordinates and listings in temporary page memory. The app does not save them, and the shared usage limit records only request counts. Google processes searches under the <a className="underline" href="https://policies.google.com/privacy">Google Privacy Policy</a>.</p>
        <p>You can use CareRoute’s official resource links without live search. If you choose a link marked <strong>Open with ZIP code</strong>, HRSA receives the entered ZIP code.</p>
      </section>
      <a className="inline-flex min-h-11 items-center font-semibold text-teal-800 underline" href="/careroute">Back to CareRoute</a>
    </main>
  );
}
