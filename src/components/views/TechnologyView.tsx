"use client";

import { useMemo, useState } from "react";
import { CATEGORY_LABELS, CHART_COLORS, qualification } from "@/lib/analysis";
import { useDashboard } from "@/lib/dashboard-context";
import { Badge, Panel } from "../ui";

export default function TechnologyView() {
  const { dataset, visibleCompanies, setFilters, navigate, openCompany } = useDashboard();
  const technology = dataset?.technology;
  const companies = visibleCompanies;
  const [selected, setSelected] = useState<string | null>(null);

  const visibleIds = useMemo(() => new Set(visibleCompanies.map((c) => c.id)), [visibleCompanies]);

  const visibleCategoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    (technology?.categories ?? []).forEach((cat) => {
      counts.set(cat.id, cat.company_ids.filter((id) => visibleIds.has(id)).length);
    });
    return counts;
  }, [technology, visibleIds]);

  const selectedCategory = technology?.categories.find((c) => c.id === selected) ?? null;
  const categoryCompanies = useMemo(
    () =>
      selectedCategory
        ? companies
            .filter((c) => c.technology_category === selectedCategory.id)
            .sort((a, b) => qualification(b).score - qualification(a).score)
        : [],
    [companies, selectedCategory],
  );

  const taxonomyNote = technology?.taxonomy_note;

  return (
    <div className="space-y-6">
      <Panel
        title="Technology exploration"
        subtitle="Every company mapped to a technology category by deterministic keyword rules over its recorded primary area"
      >
        {taxonomyNote && <p className="mb-4 text-xs leading-relaxed text-zinc-500">{taxonomyNote}</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(technology?.categories ?? []).map((cat, index) => {
            const visibleCount = visibleCategoryCounts.get(cat.id) ?? 0;
            return (
            <div
              key={cat.id}
              className={`rounded-lg border p-4 transition ${
                selected === cat.id
                  ? "border-indigo-500/50 bg-white/[0.03]"
                  : "border-zinc-800 bg-zinc-900/70 hover:border-zinc-600"
              } ${visibleCount === 0 ? "opacity-50" : ""}`}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-medium text-zinc-100">{CATEGORY_LABELS[cat.id] ?? cat.id}</h3>
                <span
                  className="rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white"
                  style={{ background: `${CHART_COLORS[index % CHART_COLORS.length]}33` }}
                >
                  {visibleCount}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500">{cat.description}</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelected(selected === cat.id ? null : cat.id)}
                  className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                >
                  {selected === cat.id ? "Hide companies" : "View companies"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilters({ categoryId: cat.id });
                    navigate("companies");
                  }}
                  className="rounded-md border border-zinc-300/50 bg-zinc-300/10 px-2.5 py-1 text-xs text-white hover:bg-zinc-300/15"
                >
                  Filter database →
                </button>
              </div>
            </div>
            );
          })}
        </div>
      </Panel>

      {selectedCategory && (
        <Panel
          title={`${CATEGORY_LABELS[selectedCategory.id] ?? selectedCategory.id} — ${categoryCompanies.length} companies`}
          subtitle="Sorted by technical qualification score"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-800 text-left text-xs uppercase tracking-wider text-zinc-400">
                  <th className="px-3 py-2 font-medium">Company</th>
                  <th className="px-3 py-2 font-medium">Recorded primary area</th>
                  <th className="px-3 py-2 font-medium">HQ</th>
                  <th className="px-3 py-2 font-medium">Tier</th>
                  <th className="px-3 py-2 font-medium">Score</th>
                </tr>
              </thead>
              <tbody>
                {categoryCompanies.map((company) => {
                  const q = qualification(company);
                  return (
                    <tr key={company.id} className="border-b border-zinc-800/60 last:border-0 hover:bg-zinc-800/30">
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => openCompany(company.id)}
                          className="font-medium text-zinc-100 hover:text-zinc-100"
                        >
                          {company.company}
                        </button>
                      </td>
                      <td className="max-w-[280px] px-3 py-2 text-xs text-zinc-400">{company.primary_area}</td>
                      <td className="px-3 py-2 text-xs text-zinc-400">{company.hq_geography}</td>
                      <td className="px-3 py-2">
                        <Badge label={company.base_tier} />
                      </td>
                      <td className="px-3 py-2 tabular-nums text-xs text-zinc-300">{q.score}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

    </div>
  );
}
