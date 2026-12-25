"use client";

import React from "react";

interface CountryMeta {
  code: string;
  name: string;
  render: () => React.ReactNode;
}

function triH(c1: string, c2: string, c3: string, center?: React.ReactNode) {
  return (
    <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
      <rect width="36" height="8" y="0" fill={c1} />
      <rect width="36" height="8" y="8" fill={c2} />
      <rect width="36" height="8" y="16" fill={c3} />
      {center}
    </svg>
  );
}

function triV(c1: string, c2: string, c3: string) {
  return (
    <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
      <rect width="12" height="24" x="0" fill={c1} />
      <rect width="12" height="24" x="12" fill={c2} />
      <rect width="12" height="24" x="24" fill={c3} />
    </svg>
  );
}

function unionCanton(baseColor: string, stars: React.ReactNode) {
  return (
    <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
      <rect width="36" height="24" fill={baseColor} />
      <rect width="18" height="12" fill="#012169" />
      <path d="M0 0 L18 12 M18 0 L0 12" stroke="#fff" strokeWidth="2.4" />
      <path d="M0 0 L18 12 M18 0 L0 12" stroke="#C8102E" strokeWidth="1" />
      <path d="M9 0 V12 M0 6 H18" stroke="#fff" strokeWidth="3.6" />
      <path d="M9 0 V12 M0 6 H18" stroke="#C8102E" strokeWidth="2" />
      {stars}
    </svg>
  );
}

const COUNTRIES: Record<string, CountryMeta> = {
  india: {
    code: "IND",
    name: "India",
    render: () =>
      triH(
        "#FF9933",
        "#FFFFFF",
        "#138808",
        <circle cx="18" cy="12" r="2.7" fill="none" stroke="#000080" strokeWidth="0.9" />
      ),
  },
  australia: {
    code: "AUS",
    name: "Australia",
    render: () =>
      unionCanton(
        "#00008B",
        <>
          <circle cx="9" cy="18" r="1.8" fill="#fff" />
          <circle cx="27" cy="6" r="1.1" fill="#fff" />
          <circle cx="31" cy="10" r="1" fill="#fff" />
          <circle cx="25" cy="11" r="1" fill="#fff" />
          <circle cx="28" cy="17" r="1.2" fill="#fff" />
        </>
      ),
  },
  "new zealand": {
    code: "NZ",
    name: "New Zealand",
    render: () =>
      unionCanton(
        "#00247D",
        <>
          <circle cx="27" cy="6" r="1.3" fill="#CC142B" stroke="#fff" strokeWidth="0.5" />
          <circle cx="31" cy="10" r="1.2" fill="#CC142B" stroke="#fff" strokeWidth="0.5" />
          <circle cx="24" cy="11" r="1.2" fill="#CC142B" stroke="#fff" strokeWidth="0.5" />
          <circle cx="27" cy="17" r="1.4" fill="#CC142B" stroke="#fff" strokeWidth="0.5" />
        </>
      ),
  },
  england: {
    code: "ENG",
    name: "England",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="24" fill="#FFFFFF" />
        <rect x="15.5" width="5" height="24" fill="#CE1124" />
        <rect y="9.5" width="36" height="5" fill="#CE1124" />
      </svg>
    ),
  },
  "south africa": {
    code: "SA",
    name: "South Africa",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="12" fill="#E03C31" />
        <rect y="12" width="36" height="12" fill="#001489" />
        <path d="M0 0 L16 12 L0 24" fill="none" stroke="#FFFFFF" strokeWidth="6" />
        <path d="M16 12 H36" stroke="#FFFFFF" strokeWidth="6" />
        <path d="M0 0 L16 12 L0 24 M16 12 H36" fill="none" stroke="#007749" strokeWidth="3.6" />
        <polygon points="0,3 11.5,12 0,21" fill="#000000" stroke="#FFB81C" strokeWidth="1.4" />
      </svg>
    ),
  },
  pakistan: {
    code: "PAK",
    name: "Pakistan",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="24" fill="#01411C" />
        <rect width="9" height="24" fill="#FFFFFF" />
        <circle cx="22.5" cy="12" r="6" fill="#FFFFFF" />
        <circle cx="24.5" cy="10.8" r="5" fill="#01411C" />
        <circle cx="26.5" cy="8.2" r="1.1" fill="#FFFFFF" />
      </svg>
    ),
  },
  bangladesh: {
    code: "BAN",
    name: "Bangladesh",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="24" fill="#006A4E" />
        <circle cx="16.5" cy="12" r="6" fill="#F42A41" />
      </svg>
    ),
  },
  "sri lanka": {
    code: "SL",
    name: "Sri Lanka",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="24" fill="#FFBE29" />
        <rect x="2" y="2" width="5.5" height="20" fill="#00534E" />
        <rect x="7.5" y="2" width="5.5" height="20" fill="#EB7400" />
        <rect x="14.5" y="2" width="19.5" height="20" fill="#8D153A" />
        <circle cx="24" cy="12" r="4.2" fill="#FFBE29" />
      </svg>
    ),
  },
  "west indies": {
    code: "WI",
    name: "West Indies",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="24" fill="#7B002C" />
        <rect y="17.5" width="36" height="6.5" fill="#0097A7" />
        <circle cx="18" cy="10.5" r="4.5" fill="#FCD116" />
        <rect x="17.3" y="6.5" width="1.4" height="7" fill="#4E342E" />
      </svg>
    ),
  },
  afghanistan: {
    code: "AFG",
    name: "Afghanistan",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="12" height="24" x="0" fill="#000000" />
        <rect width="12" height="24" x="12" fill="#BF0000" />
        <rect width="12" height="24" x="24" fill="#009900" />
        <circle cx="18" cy="12" r="3" fill="none" stroke="#FFFFFF" strokeWidth="1" />
      </svg>
    ),
  },
  ireland: { code: "IRE", name: "Ireland", render: () => triV("#169B62", "#FFFFFF", "#FF883E") },
  zimbabwe: {
    code: "ZIM",
    name: "Zimbabwe",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="24" fill="#319208" />
        <rect y="3.4" width="36" height="17.2" fill="#FFD200" />
        <rect y="6.8" width="36" height="10.4" fill="#DE2010" />
        <rect y="10.2" width="36" height="3.6" fill="#000000" />
        <polygon points="0,0 13,12 0,24" fill="#FFFFFF" stroke="#000000" strokeWidth="1" />
        <circle cx="4.5" cy="12" r="2" fill="#DE2010" />
      </svg>
    ),
  },
  netherlands: { code: "NED", name: "Netherlands", render: () => triH("#AE1C28", "#FFFFFF", "#21468B") },
  scotland: {
    code: "SCO",
    name: "Scotland",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="24" fill="#005EB8" />
        <path d="M0 0 L36 24 M36 0 L0 24" stroke="#FFFFFF" strokeWidth="4.2" />
      </svg>
    ),
  },
  nepal: {
    code: "NEP",
    name: "Nepal",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="24" fill="#09090b" />
        <polygon points="6,1 22,11 12,11 24,23 6,23" fill="#DC143C" stroke="#003893" strokeWidth="1.4" />
      </svg>
    ),
  },
  namibia: {
    code: "NAM",
    name: "Namibia",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <polygon points="0,0 36,0 0,24" fill="#003580" />
        <polygon points="36,0 36,24 0,24" fill="#009543" />
        <path d="M0 24 L36 0" stroke="#FFFFFF" strokeWidth="6" />
        <path d="M0 24 L36 0" stroke="#D21034" strokeWidth="3.6" />
        <circle cx="8" cy="7" r="2.6" fill="#FFCE00" />
      </svg>
    ),
  },
  uae: {
    code: "UAE",
    name: "United Arab Emirates",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="8" y="0" fill="#00732F" />
        <rect width="36" height="8" y="8" fill="#FFFFFF" />
        <rect width="36" height="8" y="16" fill="#000000" />
        <rect width="9" height="24" x="0" fill="#FF0000" />
      </svg>
    ),
  },
  usa: {
    code: "USA",
    name: "United States",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="24" fill="#FFFFFF" />
        {[0, 4, 8, 12, 16, 20].map((y) => (
          <rect key={y} y={y} width="36" height="2" fill="#B22234" />
        ))}
        <rect width="16" height="12" fill="#3C3B6E" />
        <circle cx="4" cy="3.5" r="0.8" fill="#fff" />
        <circle cx="8" cy="3.5" r="0.8" fill="#fff" />
        <circle cx="12" cy="3.5" r="0.8" fill="#fff" />
        <circle cx="6" cy="6.5" r="0.8" fill="#fff" />
        <circle cx="10" cy="6.5" r="0.8" fill="#fff" />
        <circle cx="4" cy="9.5" r="0.8" fill="#fff" />
        <circle cx="8" cy="9.5" r="0.8" fill="#fff" />
        <circle cx="12" cy="9.5" r="0.8" fill="#fff" />
      </svg>
    ),
  },
  canada: {
    code: "CAN",
    name: "Canada",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="9" height="24" x="0" fill="#FF0000" />
        <rect width="18" height="24" x="9" fill="#FFFFFF" />
        <rect width="9" height="24" x="27" fill="#FF0000" />
        <polygon points="18,6 20,11 23,11 19.5,14 21,18 18,16 15,18 16.5,14 13,11 16,11" fill="#FF0000" />
      </svg>
    ),
  },
  oman: {
    code: "OMA",
    name: "Oman",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="8" y="0" fill="#FFFFFF" />
        <rect width="36" height="8" y="8" fill="#DB161B" />
        <rect width="36" height="8" y="16" fill="#008000" />
        <rect width="9" height="24" x="0" fill="#DB161B" />
      </svg>
    ),
  },
  kenya: {
    code: "KEN",
    name: "Kenya",
    render: () => triH("#000000", "#BB0000", "#006600", <ellipse cx="18" cy="12" rx="2.5" ry="5" fill="#BB0000" stroke="#fff" strokeWidth="0.9" />),
  },
  uganda: {
    code: "UGA",
    name: "Uganda",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="4" y="0" fill="#000000" />
        <rect width="36" height="4" y="4" fill="#FCDC04" />
        <rect width="36" height="4" y="8" fill="#D90000" />
        <rect width="36" height="4" y="12" fill="#000000" />
        <rect width="36" height="4" y="16" fill="#FCDC04" />
        <rect width="36" height="4" y="20" fill="#D90000" />
        <circle cx="18" cy="12" r="3.4" fill="#FFFFFF" />
      </svg>
    ),
  },
  "hong kong": {
    code: "HKG",
    name: "Hong Kong",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <rect width="36" height="24" fill="#DE2910" />
        <circle cx="18" cy="12" r="4.5" fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeDasharray="3 2" />
      </svg>
    ),
  },
  "papua new guinea": {
    code: "PNG",
    name: "Papua New Guinea",
    render: () => (
      <svg viewBox="0 0 36 24" className="h-full w-full" aria-hidden="true">
        <polygon points="0,0 36,0 36,24" fill="#CE1126" />
        <polygon points="0,0 0,24 36,24" fill="#000000" />
        <circle cx="26" cy="8" r="3" fill="#FCD116" />
      </svg>
    ),
  },
};

const ALIASES: Record<string, string> = {
  ind: "india",
  aus: "australia",
  nz: "new zealand",
  nzl: "new zealand",
  eng: "england",
  sa: "south africa",
  rsa: "south africa",
  pak: "pakistan",
  ban: "bangladesh",
  sl: "sri lanka",
  sri: "sri lanka",
  wi: "west indies",
  win: "west indies",
  afg: "afghanistan",
  ire: "ireland",
  zim: "zimbabwe",
  ned: "netherlands",
  sco: "scotland",
  nep: "nepal",
  nam: "namibia",
  "united arab emirates": "uae",
  "united states": "usa",
  "united states of america": "usa",
  us: "usa",
  can: "canada",
  oma: "oman",
  ken: "kenya",
  uga: "uganda",
  hkg: "hong kong",
  png: "papua new guinea",
};

export function resolveCountry(teamName: string): CountryMeta | null {
  const key = teamName.trim().toLowerCase();
  if (COUNTRIES[key]) return COUNTRIES[key];
  const alias = ALIASES[key];
  if (alias && COUNTRIES[alias]) return COUNTRIES[alias];
  return null;
}

export function CountryFlag({
  team,
  className = "h-4 w-6",
}: {
  team: string;
  className?: string;
}) {
  const country = resolveCountry(team);
  if (country) {
    return (
      <span
        className={`inline-flex shrink-0 overflow-hidden rounded-[4px] border border-white/15 bg-zinc-900 shadow-sm ${className}`}
        title={country.name}
      >
        {country.render()}
      </span>
    );
  }
  const initials = team.trim().slice(0, 2).toUpperCase() || "TM";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[4px] border border-white/15 bg-white/[0.1] text-[9px] font-bold text-white ${className}`}
    >
      {initials}
    </span>
  );
}
