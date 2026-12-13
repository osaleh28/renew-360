/**
 * Stethy, RENEW's helper: a stethoscope whose round chest piece is a friendly face.
 * The two ear tubes rise like antennae, and the mint and evergreen match the RENEW logo.
 * `idPrefix` keeps gradient IDs unique when Stethy appears more than once on a page.
 */
export function StethyMascot({ idPrefix, className = "", animated = true }: { idPrefix: string; className?: string; animated?: boolean }) {
  const gold = `${idPrefix}-gold`;
  const silver = `${idPrefix}-silver`;
  const face = `${idPrefix}-face`;
  return (
    <svg className={`stethy-mascot ${animated ? "stethy-animated" : ""} ${className}`} viewBox="0 0 100 112" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={gold} x1="20" y1="50" x2="80" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#b8f0da" />
          <stop offset="0.5" stopColor="#5cd6a9" />
          <stop offset="1" stopColor="#1a8763" />
        </linearGradient>
        <linearGradient id={silver} x1="25" y1="8" x2="75" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#9db8ad" />
          <stop offset="0.55" stopColor="#5b7c71" />
          <stop offset="1" stopColor="#35544b" />
        </linearGradient>
        <radialGradient id={face} cx="44" cy="74" r="28" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1a5f60" />
          <stop offset="1" stopColor="#0b2e2f" />
        </radialGradient>
      </defs>
      <g className="stethy-body">
        {/* Ear tubes: they curve inward at the top, like a real stethoscope's earpieces */}
        <g className="stethy-ears">
          <path d="M50 46C38 41 25 33 25 20C25 13 29 9.5 35 8.5" stroke={`url(#${silver})`} strokeWidth="4.5" strokeLinecap="round" />
          <path d="M50 46C62 41 75 33 75 20C75 13 71 9.5 65 8.5" stroke={`url(#${silver})`} strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="37" cy="8.5" r="4.6" fill={`url(#${gold})`} />
          <circle cx="63" cy="8.5" r="4.6" fill={`url(#${gold})`} />
        </g>
        {/* Tube and stem down to the chest piece */}
        <path d="M50 46C50 51 46 53 47 57" stroke={`url(#${silver})`} strokeWidth="4.5" strokeLinecap="round" />
        <circle cx="50" cy="46" r="3.4" fill="#5b7c71" />
        <rect x="45.5" y="54" width="9" height="7" rx="2" fill={`url(#${gold})`} />
        {/* Chest piece (the face) */}
        <circle cx="50" cy="82" r="24" fill={`url(#${face})`} stroke={`url(#${gold})`} strokeWidth="4.5" />
        <circle cx="50" cy="82" r="17.5" stroke="#5cd6a9" strokeOpacity="0.4" strokeWidth="1.2" />
        <g className="stethy-eyes">
          <ellipse cx="42" cy="78" rx="3.6" ry="4.6" fill="#fffaf0" />
          <ellipse cx="58" cy="78" rx="3.6" ry="4.6" fill="#fffaf0" />
          <circle cx="42.8" cy="79" r="1.9" fill="#111" />
          <circle cx="58.8" cy="79" r="1.9" fill="#111" />
          <circle cx="43.6" cy="77.6" r="0.7" fill="#fff" />
          <circle cx="59.6" cy="77.6" r="0.7" fill="#fff" />
        </g>
        <circle cx="36.5" cy="87" r="3.2" fill="#f2a7a7" fillOpacity="0.35" />
        <circle cx="63.5" cy="87" r="3.2" fill="#f2a7a7" fillOpacity="0.35" />
        <path d="M43 88.5Q50 94.5 57 88.5" stroke={`url(#${gold})`} strokeWidth="2.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}
