type WalletArtProps = { className?: string };

export default function WalletArt({ className }: WalletArtProps) {
  return <svg aria-hidden="true" viewBox="0 0 410 238" className={className} fill="none">
    <ellipse cx="226" cy="210" rx="131" ry="12" className="fill-art-ink opacity-40" />
    <path d="M42 148C31 90 78 52 139 41c68-13 144-5 195 28 43 28 54 70 23 103-16 17-37 28-58 32" className="stroke-hero-copy opacity-45" strokeWidth="2" strokeDasharray="5 8" strokeLinecap="round"/>
    <path d="M95 78v23M83 90h24M353 112v20m-10-10h20" className="stroke-hero-accent" strokeWidth="2.5" strokeLinecap="round"/>
    <circle cx="66" cy="155" r="5" className="fill-hero-copy"/>
    <circle cx="320" cy="56" r="4" className="fill-hero-accent"/>
    <circle cx="374" cy="161" r="3" className="fill-hero-accent"/>
    <path d="m298 44 5-13m7 20 11-8" className="stroke-hero-copy" strokeWidth="2.5" strokeLinecap="round"/>
    <g transform="rotate(-15 166 96)" className="stroke-art-ink" strokeWidth="3">
      <rect x="126" y="53" width="124" height="93" rx="9" className="fill-hero-copy"/>
      <rect x="136" y="63" width="104" height="73" rx="4" strokeWidth="1.5"/>
      <circle cx="188" cy="99" r="17" className="fill-hero-title"/>
      <path d="M148 79h12m-12 8h8m65 27h9" strokeWidth="2" strokeLinecap="round"/>
    </g>
    <g transform="rotate(13 229 99)" className="stroke-art-ink" strokeWidth="3">
      <rect x="174" y="58" width="124" height="87" rx="8" className="fill-hero-accent"/>
      <rect x="184" y="68" width="104" height="67" rx="4" strokeWidth="1.5"/>
      <path d="M194 84h13m-13 7h8m67 23h10" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="236" cy="99" r="17" className="fill-hero-accent"/>
      <path d="M229 92h14m-14 5h14m-12-5c8 0 8 10 0 10h-2l10 8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
    <g className="stroke-art-ink" strokeWidth="3.5" strokeLinejoin="round">
      <path d="M117 115c0-7 5-13 12-13h142c8 0 14 6 14 14v70H117Z" className="fill-hero"/>
      <rect x="117" y="115" width="184" height="87" rx="15" className="fill-art-ink"/>
      <rect x="112" y="110" width="184" height="87" rx="15" className="fill-hero-copy"/>
      <rect x="122" y="120" width="164" height="67" rx="9" className="stroke-hero" strokeWidth="1.5" strokeDasharray="4 4" />
      <path d="M296 137h-38a10 10 0 0 0-10 10v11a10 10 0 0 0 10 10h38a6 6 0 0 0 6-6v-19a6 6 0 0 0-6-6Z" className="fill-hero"/>
      <circle cx="264" cy="152" r="5" className="fill-hero-accent" strokeWidth="2"/>
    </g>
    <g className="stroke-art-ink" strokeWidth="3">
      <circle cx="321" cy="181" r="29" className="fill-art-ink"/>
      <circle cx="317" cy="177" r="29" className="fill-hero-accent"/>
      <circle cx="317" cy="177" r="21" strokeWidth="1.5"/>
      <path d="M309 169h16m-16 6h16m-14-6c9 0 9 11 0 11h-2l12 9" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
    <path d="M75 183h22m-18 9h18" className="stroke-hero-copy" strokeWidth="2" strokeLinecap="round"/>
  </svg>;
}
