import type { CSSProperties } from "react";
import type { Company, Filters, SortDir, SortKey } from "./types";

export const CONFIDENCE_ORDER: Record<string, number> = {
  High: 3,
  Medium: 2,
  Low: 1,
};

export const CHART_COLORS = [
  "#6366f1",
  "#0ea5e9",
  "#14b8a6",
  "#f59e0b",
  "#f43f5e",
  "#8b5cf6",
  "#10b981",
  "#f97316",
  "#06b6d4",
  "#d946ef",
  "#84cc16",
  "#eab308",
];

export const TOOLTIP_STYLE: CSSProperties = {
  backgroundColor: "#0f172a",
  border: "1px solid #1e293b",
  borderRadius: "8px",
  fontSize: "12px",
  color: "#e2e8f0",
};

const PLACEHOLDER_PREFIXES = [
  "not publicly",
  "no reliable",
  "no named",
  "not sufficiently",
  "not independently",
  "no public",
  "unknown",
  "search ",
  "official linkedin url not verified",
  "unverified",
];

export function isDocumented(text: string | null | undefined): boolean {
  if (!text) return false;
  const lowered = text.trim().toLowerCase();
  if (!lowered) return false;
  return !PLACEHOLDER_PREFIXES.some((p) => lowered.startsWith(p));
}

export interface QualificationCheck {
  label: string;
  weight: number;
  points: number;
  passed: boolean;
}

export interface Qualification {
  score: number;
  band: "strong" | "moderate" | "weak";
  bandLabel: string;
  checks: QualificationCheck[];
}

const CONFIDENCE_POINTS: Record<string, number> = { High: 25, Medium: 15, Low: 5 };

export function qualification(company: Company): Qualification {
  const confidencePoints = CONFIDENCE_POINTS[company.confidence] ?? 0;
  const checks: QualificationCheck[] = [
    {
      label: "Evidence confidence",
      weight: 25,
      points: confidencePoints,
      passed: confidencePoints >= 15,
    },
    {
      label: "Founding year recorded",
      weight: 15,
      points: company.founded_year != null ? 15 : 0,
      passed: company.founded_year != null,
    },
    {
      label: "Company website captured",
      weight: 10,
      points: company.website ? 10 : 0,
      passed: Boolean(company.website),
    },
    {
      label: "LinkedIn profile verified",
      weight: 10,
      points: company.linkedin_url ? 10 : 0,
      passed: Boolean(company.linkedin_url),
    },
    {
      label: "Technical approach documented",
      weight: 15,
      points: isDocumented(company.technical_approach) ? 15 : 0,
      passed: isDocumented(company.technical_approach),
    },
    {
      label: "Key products / models documented",
      weight: 15,
      points: isDocumented(company.key_products) ? 15 : 0,
      passed: isDocumented(company.key_products),
    },
    {
      label: "Funding / investors disclosed",
      weight: 10,
      points: isDocumented(company.funding_investors) ? 10 : 0,
      passed: isDocumented(company.funding_investors),
    },
  ];
  const score = checks.reduce((sum, c) => sum + c.points, 0);
  const band = score >= 70 ? "strong" : score >= 45 ? "moderate" : "weak";
  const bandLabel =
    band === "strong"
      ? "Strong evidence base"
      : band === "moderate"
        ? "Moderate evidence — verify key claims"
        : "Weak evidence — verify before relying on this record";
  return { score, band, bandLabel, checks };
}

export function matchesFilters(company: Company, filters: Filters): boolean {
  if (filters.search) {
    const q = filters.search.trim().toLowerCase();
    const haystack = [
      company.company,
      company.primary_area,
      company.what_they_are_building,
      company.potential_opportunity,
      company.hq_geography,
      company.relevance_tier,
      company.key_products,
      company.technical_approach,
      company.target_markets,
      company.founders,
      company.funding_investors,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (!haystack.includes(q)) return false;
  }
  if (filters.tiers.length && !filters.tiers.includes(company.base_tier)) return false;
  if (filters.categoryId && company.technology_category !== filters.categoryId) return false;
  if (filters.confidence.length && !filters.confidence.includes(company.confidence)) return false;
  if (filters.foundedFrom != null && (company.founded_year == null || company.founded_year < filters.foundedFrom))
    return false;
  if (filters.foundedTo != null && (company.founded_year == null || company.founded_year > filters.foundedTo))
    return false;
  if (filters.fundingDisclosedOnly && !isDocumented(company.funding_investors)) return false;
  if (filters.worldModelOnly && !company.world_model_focus) return false;
  if (filters.regions.length && !filters.regions.includes(company.region)) return false;
  if (filters.countries.length && !filters.countries.some((c) => company.countries.includes(c))) return false;
  return true;
}

export function sortCompanies(list: Company[], sortBy: SortKey, dir: SortDir): Company[] {
  const sign = dir === "asc" ? 1 : -1;
  const sorted = [...list].sort((a, b) => {
    switch (sortBy) {
      case "name":
        return a.company.localeCompare(b.company) * sign;
      case "founded_year": {
        const av = a.founded_year ?? Infinity;
        const bv = b.founded_year ?? Infinity;
        if (av !== bv) return (av - bv) * sign;
        return a.company.localeCompare(b.company);
      }
      case "confidence": {
        const av = CONFIDENCE_ORDER[a.confidence] ?? 0;
        const bv = CONFIDENCE_ORDER[b.confidence] ?? 0;
        if (av !== bv) return (av - bv) * sign;
        return a.company.localeCompare(b.company);
      }
      case "base_tier": {
        const av = a.base_tier.localeCompare(b.base_tier);
        if (av !== 0) return av * sign;
        return a.company.localeCompare(b.company);
      }
      case "evidence": {
        const av = qualification(a).score;
        const bv = qualification(b).score;
        if (av !== bv) return (av - bv) * sign;
        return a.company.localeCompare(b.company);
      }
      default:
        return 0;
    }
  });
  return sorted;
}

export const BASE_TIERS = ["Core", "Adjacent", "Unverified", "Established / Public / Acquired"];
export const CONFIDENCE_LEVELS = ["High", "Medium", "Low"];

export function foundingBuckets(companies: Company[]): { label: string; count: number }[] {
  const years = companies.map((c) => c.founded_year).filter((y): y is number => y != null);
  if (!years.length) return [];
  const min = Math.min(...years);
  const max = Math.max(...years);
  const earlyCut = Math.min(2010, min);
  const buckets: { label: string; count: number }[] = [];
  if (earlyCut < 2011) {
    buckets.push({
      label: `≤ ${earlyCut}`,
      count: years.filter((y) => y <= earlyCut).length,
    });
  }
  for (let y = Math.max(2011, min); y <= max; y++) {
    buckets.push({ label: String(y), count: years.filter((v) => v === y).length });
  }
  return buckets;
}

const STAGE_PATTERNS: { label: string; regex: RegExp }[] = [
  { label: "Seed / pre-seed", regex: /\b(pre-?seed|seed)\b/i },
  { label: "Series A", regex: /\bseries\s*a\b/i },
  { label: "Series B", regex: /\bseries\s*b\b/i },
  { label: "Series C or later", regex: /\bseries\s*[c-e]\b/i },
  { label: "Grant / non-dilutive", regex: /\bgrant|sbir|non-dilutive\b/i },
  { label: "Public / listed", regex: /\bpublic(?:ly)?(?:\s+(?:company|listed|traded))?\b|\bnasdaq\b|\bnyse\b/i },
  { label: "Acquired / merger", regex: /\bacquir|merger\b/i },
];

export function fundingStageMentions(companies: Company[]): { label: string; count: number }[] {
  return STAGE_PATTERNS.map(({ label, regex }) => ({
    label,
    count: companies.filter((c) => c.funding_investors && regex.test(c.funding_investors)).length,
  })).filter((s) => s.count > 0);
}

const MARKET_KEYWORDS = [
  "robotics",
  "manufacturing",
  "defense",
  "gaming",
  "media",
  "energy",
  "logistics",
  "construction",
  "agriculture",
  "automotive",
  "healthcare",
  "retail",
  "telecom",
  "aerospace",
  "entertainment",
  "real estate",
  "finance",
  "education",
];

export function marketMentions(companies: Company[]): { label: string; count: number }[] {
  const counts = MARKET_KEYWORDS.map((keyword) => ({
    label: keyword.charAt(0).toUpperCase() + keyword.slice(1),
    count: companies.filter((c) => {
      const text = [c.target_markets, c.primary_area, c.what_they_are_building]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return text.includes(keyword);
    }).length,
  }));
  return counts.filter((c) => c.count > 0).sort((a, b) => b.count - a.count).slice(0, 10);
}

export function toCsv(companies: Company[]): string {
  const headers = [
    "id",
    "company",
    "hq_geography",
    "countries",
    "region",
    "primary_area",
    "technology_category",
    "relevance_tier",
    "base_tier",
    "confidence",
    "founded_raw",
    "founded_year",
    "website",
    "linkedin_url",
    "founders",
    "funding_investors",
    "latest_valuation",
    "key_products",
    "technical_approach",
    "input_modalities",
    "output_representation",
    "target_markets",
    "research_github",
    "hiring_careers",
    "last_verified",
    "verification_notes",
    "confidence_note",
    "world_model_focus",
    "what_they_are_building",
    "potential_opportunity",
  ];
  const escape = (value: unknown): string => {
    if (value == null) return "";
    const text = Array.isArray(value) ? value.join("; ") : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const rows = companies.map((c) =>
    headers
      .map((h) => {
        const value = (c as unknown as Record<string, unknown>)[h];
        if (h === "technology_category") return escape(categoryLabel(value as string));
        return escape(value);
      })
      .join(","),
  );
  return `\uFEFF${[headers.join(","), ...rows].join("\r\n")}`;
}

export function categoryLabel(id: string): string {
  return CATEGORY_LABELS[id] ?? id;
}

export const CATEGORY_LABELS: Record<string, string> = {
  "core-world-models": "Core World Models & Spatial Intelligence",
  "video-media": "Generative Video, VFX & Media Production",
  "3d-generation-assets": "3D Generation & Assets",
  "simulation-engines": "Simulation, Engines & Physics",
  "robotics-embodied": "Robotics & Embodied AI",
  "autonomous-vehicles": "Autonomous Vehicles & Driving",
  "mapping-geospatial": "Mapping, Geospatial & Location",
  "gaming-interactive": "Gaming & Interactive Experiences",
  "industrial-infrastructure": "Industrial, Energy & Infrastructure AI",
  "defense-security": "Defense, Security & Aerospace",
  "healthcare-bio": "Healthcare & Life Sciences",
  "inference-providers": "World Model & Foundation Model Inference Providers",
  "commerce-enterprise": "Enterprise, Commerce & Product Tools",
  "other-cross-industry": "Other & Cross-Industry AI",
};
