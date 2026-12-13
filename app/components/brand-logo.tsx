import { productName } from "../dashboard-content";

/**
 * RENEW 360 mark: a mint-edged evergreen hexagon framing an ivory bridge whose two spans meet at a glowing
 * node ("bridging the gaps between medical records"), over a faint heartbeat line.
 * `idPrefix` keeps gradient IDs unique when the logo appears more than once on a page.
 */
export function BrandMark({ idPrefix }: { idPrefix: string }) {
  const gold = `${idPrefix}-gold`;
  const silver = `${idPrefix}-silver`;
  const fill = `${idPrefix}-fill`;
  const glow = `${idPrefix}-glow`;
  return (
    <svg className="brand-mark" aria-hidden="true" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={gold} x1="6" y1="3" x2="42" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#b8f0da" />
          <stop offset="0.5" stopColor="#5cd6a9" />
          <stop offset="1" stopColor="#1a8763" />
        </linearGradient>
        <linearGradient id={silver} x1="12" y1="18" x2="36" y2="31" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#d5f1e4" />
          <stop offset="1" stopColor="#9fcbb8" />
        </linearGradient>
        <linearGradient id={fill} x1="24" y1="3" x2="24" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#155456" />
          <stop offset="1" stopColor="#0b2e2f" />
        </linearGradient>
        <radialGradient id={glow} cx="24" cy="18.4" r="6" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor="#aee3cb" stopOpacity="0.9" />
          <stop offset="1" stopColor="#5cd6a9" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M24 3 42.2 13.5v21L24 45 5.8 34.5v-21Z" fill={`url(#${fill})`} stroke={`url(#${gold})`} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M24 7.5 38.3 15.75v16.5L24 40.5 9.7 32.25v-16.5Z" stroke="#5cd6a9" strokeOpacity="0.3" strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M12 31c1.6-7.2 4.9-11.3 9.4-12.5M36 31c-1.6-7.2-4.9-11.3-9.4-12.5" stroke={`url(#${silver})`} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="12" cy="31" r="2" fill="#d5f1e4" />
      <circle cx="36" cy="31" r="2" fill="#d5f1e4" />
      <circle cx="24" cy="18.4" r="6" fill={`url(#${glow})`} />
      <circle cx="24" cy="18.4" r="2.3" fill="#effff8" />
      <path d="M9.5 36.5h8l1.6-2.6 2.6 5.2 2-3.6 1.4 1h13.4" stroke={`url(#${gold})`} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
    </svg>
  );
}

export function BrandLogo({ idPrefix }: { idPrefix: string }) {
  return (
    <span className="flex items-center gap-3">
      <BrandMark idPrefix={idPrefix} />
      <span className="sr-only">{productName}</span>
      <span aria-hidden="true" className="flex items-baseline gap-2 text-xl">
        <span className="brand-wordmark">RENEW</span>
        <span className="brand-number">360</span>
      </span>
    </span>
  );
}
