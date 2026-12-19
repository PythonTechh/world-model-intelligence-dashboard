"use client";

import {
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Search,
  Star,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  BASE_TIERS,
  CATEGORY_LABELS,
  CONFIDENCE_LEVELS,
  categoryLabel,
  matchesFilters,
  qualification,
  sortCompanies,
  toCsv,
} from "@/lib/analysis";
import { activeWatchlist, useDashboard } from "@/lib/dashboard-context";
import type { Company, SortDir, SortKey } from "@/lib/types";
import { Badge, EmptyState, Panel } from "../ui";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "founded_year", label: "Founded" },
  { key: "confidence", label: "Confidence" },
  { key: "base_tier", label: "Tier" },
  { key: "evidence", label: "Evidence score" },
];

export default function CompaniesView() {
  const {
    dataset,
    visibleCompanies,
    filters,
    setFilters,
    resetFilters,
    preferences,
    setPreferences,
    watchlists,
    activeWatchlistId,
    setActiveWatchlistId,
    toggleWatchlistCompany,
    openCompany,
  } = useDashboard();

  const companies = visibleCompanies;
  const geography = dataset?.geography;
  const technology = dataset?.technology;

  const visibleIds = useMemo(() => new Set(companies.map((c) => c.id)), [companies]);

  const visibleCategoryOptions = useMemo(
    () =>
      (technology?.categories ?? []).map((cat) => ({
        id: cat.id,
        count: cat.company_ids.filter((id) => visibleIds.has(id)).length,
      })),
    [technology, visibleIds],
  );

  const visibleRegionOptions = useMemo(() => {
    const counts = new Map<string, number>();
    companies.forEach((c) => counts.set(c.region, (counts.get(c.region) ?? 0) + 1));
    return (geography?.regions ?? [])
      .map((r) => ({ region: r.region, count: counts.get(r.region) ?? 0 }))
      .filter((r) => r.count > 0);
  }, [companies, geography]);

  const visibleCountryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    companies.forEach((c) => c.countries.forEach((country) => counts.set(country, (counts.get(country) ?? 0) + 1)));
    return (geography?.countries ?? [])
      .map((co) => ({ country: co.country, count: counts.get(co.country) ?? 0 }))
      .filter((co) => co.count > 0);
  }, [companies, geography]);

  const [page, setPage] = useState(1);
  const [yearFrom, setYearFrom] = useState(filters.foundedFrom?.toString() ?? "");
  const [yearTo, setYearTo] = useState(filters.foundedTo?.toString() ?? "");

  const filtered = useMemo(
    () => sortCompanies(companies.filter((c) => matchesFilters(c, filters)), filters.sortBy, filters.sortDir),
    [companies, filters],
  );

  const pageSize = preferences.pageSize;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [filters, pageSize]);

  const list = activeWatchlist(watchlists, activeWatchlistId);

  const exportCsv = () => {
    const csv = toCsv(filtered);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const a = document.createElement("a");
    a.href = url;
    a.download = `world-model-companies-${stamp}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleTier = (tier: string) =>
    setFilters({
      tiers: filters.tiers.includes(tier)
        ? filters.tiers.filter((t) => t !== tier)
        : [...filters.tiers, tier],
    });

  const toggleConfidence = (level: string) =>
    setFilters({
      confidence: filters.confidence.includes(level)
        ? filters.confidence.filter((c) => c !== level)
        : [...filters.confidence, level],
    });

  const applyYears = (from: string, to: string) => {
    const f = from ? Number.parseInt(from, 10) : null;
    const t = to ? Number.parseInt(to, 10) : null;
    setFilters({
      foundedFrom: f != null && !Number.isNaN(f) ? f : null,
      foundedTo: t != null && !Number.isNaN(t) ? t : null,
    });
  };

  const activeFilterCount =
    (filters.search ? 1 : 0) +
    filters.tiers.length +
    (filters.categoryId ? 1 : 0) +
    filters.countries.length +
    filters.regions.length +
    filters.confidence.length +
    (filters.foundedFrom != null ? 1 : 0) +
    (filters.foundedTo != null ? 1 : 0) +
    (filters.fundingDisclosedOnly ? 1 : 0) +
    (filters.worldModelOnly ? 1 : 0);

  return (
    <div className="space-y-4">
      <Panel
        title="Company database"
        subtitle={`${filtered.length} of ${companies.length} records match the active filters`}
        actions={
          <>
            {watchlists.length > 0 && (
              <select
                value={list?.id ?? ""}
                onChange={(e) => setActiveWatchlistId(e.target.value)}
                className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-300"
                aria-label="Active watchlist for starring"
              >
                {watchlists.map((w) => (
                  <option key={w.id} value={w.id}>
                    ★ {w.name} ({w.companyIds.length})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={exportCsv}
              className="flex items-center gap-1.5 rounded-md border border-zinc-300/50 bg-zinc-300/10 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-300/15"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -tranzinc-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={filters.search}
                onChange={(e) => setFilters({ search: e.target.value })}
                placeholder="Search name, area, products, markets, geography…"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
              />
            </div>
            <select
              value={filters.categoryId ?? ""}
              onChange={(e) => setFilters({ categoryId: e.target.value || null })}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 focus:border-zinc-500 focus:outline-none"
              aria-label="Technology category filter"
            >
              <option value="">All technology categories</option>
              {visibleCategoryOptions.map(({ id, count }) => (
                <option key={id} value={id}>
                  {CATEGORY_LABELS[id] ?? id} ({count})
                </option>
              ))}
            </select>
            <select
              value=""
              onChange={(e) => {
                if (!e.target.value) return;
                if (e.target.value.startsWith("region:")) {
                  const region = e.target.value.slice(7);
                  if (!filters.regions.includes(region)) setFilters({ regions: [...filters.regions, region] });
                } else if (!filters.countries.includes(e.target.value)) {
                  setFilters({ countries: [...filters.countries, e.target.value] });
                }
                e.target.value = "";
              }}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 focus:border-zinc-500 focus:outline-none"
              aria-label="Geography filter"
            >
              <option value="">+ Add geography filter…</option>
              <optgroup label="Regions">
                {visibleRegionOptions.map((r) => (
                  <option key={r.region} value={`region:${r.region}`}>
                    {r.region} ({r.count})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Countries">
                {visibleCountryOptions.map((c) => (
                  <option key={c.country} value={c.country}>
                    {c.country} ({c.count})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <ToggleGroup
              label="Tier"
              options={BASE_TIERS}
              selected={filters.tiers}
              onToggle={toggleTier}
            />
            <ToggleGroup
              label="Confidence"
              options={CONFIDENCE_LEVELS}
              selected={filters.confidence}
              onToggle={toggleConfidence}
              colorByValue
            />
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span className="uppercase tracking-wide text-zinc-500">Founded</span>
              <input
                type="number"
                value={yearFrom}
                onChange={(e) => {
                  setYearFrom(e.target.value);
                  applyYears(e.target.value, yearTo);
                }}
                placeholder="from"
                className="w-20 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
              />
              <span>–</span>
              <input
                type="number"
                value={yearTo}
                onChange={(e) => {
                  setYearTo(e.target.value);
                  applyYears(yearFrom, e.target.value);
                }}
                placeholder="to"
                className="w-20 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
              <input
                type="checkbox"
                checked={filters.fundingDisclosedOnly}
                onChange={(e) => setFilters({ fundingDisclosedOnly: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-zinc-600 bg-zinc-950 accent-zinc-100"
              />
              Funding disclosed only
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
              <input
                type="checkbox"
                checked={filters.worldModelOnly}
                onChange={(e) => setFilters({ worldModelOnly: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-zinc-600 bg-zinc-950 accent-zinc-100"
              />
              World-model companies only
            </label>
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span className="uppercase tracking-wide text-zinc-500">Sort</span>
              <select
                value={filters.sortBy}
                onChange={(e) => setFilters({ sortBy: e.target.value as SortKey })}
                className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-300 focus:outline-none"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setFilters({ sortDir: (filters.sortDir === "asc" ? "desc" : "asc") as SortDir })}
                className="rounded-md border border-zinc-700 px-2 py-1 text-zinc-300 hover:bg-zinc-800"
                aria-label="Toggle sort direction"
              >
                {filters.sortDir === "asc" ? "↑ asc" : "↓ desc"}
              </button>
              <select
                value={pageSize}
                onChange={(e) => setPreferences({ pageSize: Number(e.target.value) })}
                className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-300 focus:outline-none"
                aria-label="Rows per page"
              >
                {[10, 20, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n} / page
                  </option>
                ))}
              </select>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="flex items-center gap-1 rounded-md border border-zinc-700 px-2 py-1 text-zinc-300 hover:bg-zinc-800"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset ({activeFilterCount})
                </button>
              )}
            </div>
          </div>

          {(filters.countries.length > 0 || filters.regions.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {filters.regions.map((region) => (
                <button
                  key={region}
                  type="button"
                  onClick={() => setFilters({ regions: filters.regions.filter((r) => r !== region) })}
                  className="flex items-center gap-1 rounded-full border border-teal-500/30 bg-teal-500/10 px-2.5 py-1 text-xs text-teal-200"
                >
                  region: {region} <X className="h-3 w-3" />
                </button>
              ))}
              {filters.countries.map((country) => (
                <button
                  key={country}
                  type="button"
                  onClick={() => setFilters({ countries: filters.countries.filter((c) => c !== country) })}
                  className="flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs text-sky-200"
                >
                  {country} <X className="h-3 w-3" />
                </button>
              ))}
            </div>
          )}
        </div>
      </Panel>

      {filtered.length === 0 ? (
        <EmptyState
          title="No companies match the active filters"
          hint="Loosen a filter or reset them all — some filter combinations genuinely have no matches."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-800">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/80 text-left text-xs uppercase tracking-wider text-zinc-400">
                  <th className="w-10 px-3 py-3" aria-label="Watchlist" />
                  <th className="px-3 py-3 font-medium">Company</th>
                  <th className="px-3 py-3 font-medium">Primary area</th>
                  <th className="px-3 py-3 font-medium">HQ</th>
                  <th className="px-3 py-3 font-medium">Tier</th>
                  <th className="px-3 py-3 font-medium">Founded</th>
                  <th className="px-3 py-3 font-medium">Confidence</th>
                  <th className="px-3 py-3 font-medium">Evidence</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((company) => {
                  const q = qualification(company);
                  const starred = list?.companyIds.includes(company.id) ?? false;
                  return (
                    <tr
                      key={company.id}
                      className="border-b border-zinc-800/60 transition last:border-0 hover:bg-zinc-800/30"
                    >
                      <td className="px-3 py-2.5">
                        {list && (
                          <button
                            type="button"
                            onClick={() => toggleWatchlistCompany(list.id, company.id)}
                            aria-label={starred ? `Remove ${company.company} from ${list.name}` : `Add ${company.company} to ${list.name}`}
                            className={starred ? "text-amber-300" : "text-zinc-600 hover:text-zinc-300"}
                          >
                            <Star className={`h-4 w-4 ${starred ? "fill-amber-300" : ""}`} />
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => openCompany(company.id)}
                          className="font-medium text-zinc-100 hover:text-zinc-100"
                        >
                          {company.company}
                        </button>
                        <p className="text-xs text-zinc-500">{categoryLabel(company.technology_category)}</p>
                      </td>
                      <td className="max-w-[240px] px-3 py-2.5">
                        <p className="line-clamp-2 text-xs text-zinc-400">{company.primary_area}</p>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-zinc-400">{company.hq_geography}</td>
                      <td className="px-3 py-2.5">
                        <Badge label={company.base_tier} />
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-xs text-zinc-400">
                        {company.founded_year ?? "—"}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge label={company.confidence} />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-zinc-800">
                            <div
                              className={`h-full rounded-full ${
                                q.band === "strong"
                                  ? "bg-emerald-400"
                                  : q.band === "moderate"
                                    ? "bg-sky-400"
                                    : "bg-rose-400"
                              }`}
                              style={{ width: `${q.score}%` }}
                            />
                          </div>
                          <span className="tabular-nums text-xs text-zinc-400">{q.score}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-900/60 px-4 py-3 text-xs text-zinc-400">
            <span>
              Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of{" "}
              {filtered.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage(safePage - 1)}
                className="rounded-md border border-zinc-700 p-1 disabled:opacity-30"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 tabular-nums">
                Page {safePage} / {pageCount}
              </span>
              <button
                type="button"
                disabled={safePage >= pageCount}
                onClick={() => setPage(safePage + 1)}
                className="rounded-md border border-zinc-700 p-1 disabled:opacity-30"
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ToggleGroup({
  label,
  options,
  selected,
  onToggle,
  colorByValue = false,
}: {
  label: string;
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
  colorByValue?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="uppercase tracking-wide text-zinc-500">{label}</span>
      <div className="flex flex-wrap gap-1">
        {options.map((option) => {
          const active = selected.includes(option);
          const colorClass =
            colorByValue
              ? option === "High"
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                : option === "Medium"
                  ? "border-sky-500/40 bg-sky-500/15 text-sky-200"
                  : "border-rose-500/40 bg-rose-500/15 text-rose-200"
              : "border-white/20 bg-zinc-300/15 text-white";
          return (
            <button
              key={option}
              type="button"
              onClick={() => onToggle(option)}
              className={`rounded-full border px-2.5 py-1 transition ${
                active
                  ? colorClass
                  : "border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
              }`}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function companyRowKey(company: Company): number {
  return company.id;
}
