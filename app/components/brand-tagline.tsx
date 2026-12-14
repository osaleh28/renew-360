import { productTagline } from "../dashboard-content";

/**
 * The tagline as two centered lines with no periods: "Reclaim Your Health" over "Rebuild Your Future".
 * Screen readers hear the full sentence once.
 */
export function BrandTagline({ className = "" }: { className?: string }) {
  const phrases = productTagline.split(".").map((phrase) => phrase.trim()).filter(Boolean);
  return (
    <p className={`text-center leading-relaxed font-semibold tracking-[0.14em] text-slate-700 uppercase ${className}`}>
      <span className="sr-only">{productTagline}</span>
      {phrases.map((phrase) => <span key={phrase} aria-hidden="true" className="block">{phrase}</span>)}
    </p>
  );
}
