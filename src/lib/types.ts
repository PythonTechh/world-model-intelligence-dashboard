export interface Company {
  id: number;
  company: string;
  hq_geography: string;
  countries: string[];
  region: string;
  primary_area: string;
  technology_category: string;
  what_they_are_building: string | null;
  potential_opportunity: string | null;
  website: string | null;
  relevance_tier: string;
  base_tier: string;
  verification_notes: string | null;
  linkedin_url: string | null;
  founders: string | null;
  founded_raw: string | null;
  founded_year: number | null;
  funding_investors: string | null;
  latest_valuation: string | null;
  key_products: string | null;
  technical_approach: string | null;
  input_modalities: string | null;
  output_representation: string | null;
  target_markets: string | null;
  research_github: string | null;
  hiring_careers: string | null;
  last_verified: string | null;
  confidence: string;
  confidence_note: string | null;
  founding_year_notes: string | null;
  world_model_focus: boolean;
  world_model_note: string | null;
}

export interface CompaniesFile {
  dataset: string;
  generated_at: string;
  source_workbook: string;
  record_count: number;
  companies: Company[];
}

export interface TechnologyCategory {
  id: string;
  name: string;
  description: string;
  company_count: number;
  company_ids: number[];
  tier_counts: Record<string, number>;
}

export interface PrimaryAreaEntry {
  area: string;
  company_count: number;
  category_id: string;
}

export interface TechnologyCategoriesFile {
  dataset: string;
  generated_at: string;
  source_workbook: string;
  taxonomy_note: string;
  categories: TechnologyCategory[];
  primary_areas: PrimaryAreaEntry[];
}

export interface CountryEntry {
  country: string;
  company_count: number;
  company_ids: number[];
  tier_counts: Record<string, number>;
}

export interface RegionEntry {
  region: string;
  company_count: number;
  countries: string[];
}

export interface UnresolvedHqEntry {
  hq_geography: string;
  company_count: number;
  company_ids: number[];
}

export interface GeographyFile {
  dataset: string;
  generated_at: string;
  source_workbook: string;
  note: string;
  countries: CountryEntry[];
  regions: RegionEntry[];
  unresolved_hq: UnresolvedHqEntry[];
}

export interface TierDefinition {
  tier: string;
  definition: string;
}

export interface SourceEntry {
  name: string;
  contributes: string | null;
  url: string | null;
  interpretation: string | null;
}

export interface ResearchSourcesFile {
  dataset: string;
  generated_at: string;
  source_workbook: string;
  relevance_tiers: TierDefinition[];
  external_sources: SourceEntry[];
  methodology_notes: SourceEntry[];
  field_dictionary: string[];
  disclaimer: string;
}

export interface Dataset {
  companiesFile: CompaniesFile;
  technology: TechnologyCategoriesFile;
  geography: GeographyFile;
  sources: ResearchSourcesFile;
}

export interface Watchlist {
  id: string;
  name: string;
  companyIds: number[];
  createdAt: string;
}

export interface CompanyNote {
  text: string;
  updatedAt: string;
}

export type ThemeName = "dark" | "light";

export interface Preferences {
  pageSize: number;
  theme: ThemeName;
}

export interface AnnotationsExport {
  app: "world-model-intelligence-dashboard";
  version: 1;
  exported_at: string;
  watchlists: Watchlist[];
  notes: Record<string, CompanyNote>;
  preferences: Preferences;
}

export type RouteName =
  | "about"
  | "overview"
  | "companies"
  | "technology"
  | "geography"
  | "methodology";

export interface Filters {
  search: string;
  tiers: string[];
  categoryId: string | null;
  countries: string[];
  regions: string[];
  confidence: string[];
  foundedFrom: number | null;
  foundedTo: number | null;
  fundingDisclosedOnly: boolean;
  worldModelOnly: boolean;
  sortBy: SortKey;
  sortDir: SortDir;
}

export type SortKey = "name" | "founded_year" | "confidence" | "base_tier" | "evidence";
export type SortDir = "asc" | "desc";
