"use client";

import { Building2, Globe2, Sparkles } from "lucide-react";
import { useMemo } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  CATEGORY_LABELS,
  CHART_COLORS,
  TOOLTIP_STYLE,
  qualification,
} from "@/lib/analysis";
import { useDashboard } from "@/lib/dashboard-context";
import { KpiCard, Panel } from "../ui";

export default function OverviewView() {
  const { visibleCompanies, dataset, navigate, openCompany, setFilters } = useDashboard();
  const companies = visibleCompanies;
  const geography = dataset?.geography;

  const stats = useMemo(() => {
    const core = companies.filter((c) => c.base_tier === "Core").length;
    const worldModel = companies.filter((c) => c.world_model_focus).length;
    const countries = new Set(companies.flatMap((c) => c.countries)).size;
    return { core, worldModel, countries, total: companies.length };
  }, [companies]);

  const categoryData = useMemo(() => {
    const counts = new Map<string, number>();
    companies.forEach((c) => counts.set(c.technology_category, (counts.get(c.technology_category) ?? 0) + 1));
    return [...counts.entries()]
      .map(([id, count]) => ({ id, name: CATEGORY_LABELS[id] ?? id, count }))
      .sort((a, b) => b.count - a.count);
  }, [companies]);

  const strongest = useMemo(
    () =>
      [...companies]
        .sort((a, b) => qualification(b).score - qualification(a).score || a.company.localeCompare(b.company))
        .slice(0, 8),
    [companies],
  );

  if (!dataset) return null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Companies tracked" value={String(stats.total)} icon={<Building2 className="h-4 w-4" />} hint="Full research dataset" />
        <KpiCard label="World-model companies" value={String(stats.worldModel)} accent="violet" icon={<Sparkles className="h-4 w-4" />} hint={`${stats.core} core-tier + verified positioning`} />
        <KpiCard label="Countries represented" value={String(stats.countries)} accent="teal" icon={<Globe2 className="h-4 w-4" />} hint="Normalised from HQ text" />
      </div>

      <Panel
        title="Technology categories"
        subtitle="Deterministic keyword classification of primary areas"
        actions={
          <button
            type="button"
            onClick={() => navigate("technology")}
            className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            Explore →
          </button>
        }
      >
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryData} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }}>
              <XAxis type="number" allowDecimals={false} stroke="#475569" fontSize={11} />
              <YAxis
                type="category"
                dataKey="name"
                stroke="#475569"
                fontSize={10}
                width={210}
                tickFormatter={(v: string) => (v.length > 34 ? `${v.slice(0, 33)}…` : v)}
              />
              <Tooltip cursor={{ fill: "#1e293b55" }} contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="count" name="Companies" fill="#0ea5e9" radius={[0, 6, 6, 0]} maxBarSize={18}>
                {categoryData.map((entry, index) => (
                  <Cell key={entry.id} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel
        title="Strongest evidence bases"
        subtitle="Top records under the technical qualification framework"
        actions={
          <button
            type="button"
            onClick={() => navigate("methodology")}
            className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            How scoring works
          </button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {strongest.map((company) => {
            const q = qualification(company);
            return (
              <button
                key={company.id}
                type="button"
                onClick={() => openCompany(company.id)}
                className="group rounded-lg border border-zinc-800 bg-zinc-900/70 p-4 text-left transition hover:border-zinc-600"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-zinc-100 group-hover:text-white">{company.company}</p>
                  <span className="rounded-md bg-zinc-300/15 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-zinc-100">
                    {q.score}
                  </span>
                </div>
                <p className="mt-1 line-clamp-1 text-xs text-zinc-500">{company.primary_area}</p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-zinc-200 to-zinc-400"
                    style={{ width: `${q.score}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </Panel>

      <Panel title="Start exploring">
        <div className="grid gap-3 sm:grid-cols-3">
          <QuickLink
            label="Search the company database"
            hint="Filter by tier, country, category, confidence and founding year"
            onClick={() => {
              setFilters({ tiers: [] });
              navigate("companies");
            }}
          />
          <QuickLink
            label="Geographic intelligence"
            hint={`${geography?.countries.length ?? 0} countries across ${geography?.regions.length ?? 0} regions`}
            onClick={() => navigate("geography")}
          />
          <QuickLink
            label="Methodology & your data"
            hint="Tier definitions, qualification scoring and annotation backups"
            onClick={() => navigate("methodology")}
          />
        </div>
      </Panel>
    </div>
  );
}

function QuickLink({ label, hint, onClick }: { label: string; hint: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-4 text-left transition hover:border-zinc-600"
    >
      <p className="text-sm font-medium text-white">{label}</p>
      <p className="mt-1 text-xs text-zinc-500">{hint}</p>
    </button>
  );
}
