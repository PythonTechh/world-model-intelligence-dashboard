"use client";

import { useMemo } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_COLORS, TOOLTIP_STYLE } from "@/lib/analysis";
import { useDashboard } from "@/lib/dashboard-context";
import { Badge, EmptyState, KpiCard, Panel } from "../ui";

export default function GeographyView() {
  const { dataset, visibleCompanies, setFilters, navigate } = useDashboard();
  const geography = dataset?.geography;
  const companies = visibleCompanies;

  const visibleIds = useMemo(() => new Set(visibleCompanies.map((c) => c.id)), [visibleCompanies]);

  const visibleCountries = useMemo(
    () =>
      (geography?.countries ?? [])
        .map((entry) => ({
          ...entry,
          company_count: entry.company_ids.filter((id) => visibleIds.has(id)).length,
        }))
        .filter((entry) => entry.company_count > 0),
    [geography, visibleIds],
  );

  const visibleRegions = useMemo(
    () =>
      (geography?.regions ?? []).map((region) => {
        const memberCount = companies.filter((c) => c.region === region.region).length;
        const memberCountries = new Set<string>();
        companies
          .filter((c) => c.region === region.region)
          .forEach((c) => c.countries.forEach((country) => memberCountries.add(country)));
        return { ...region, company_count: memberCount, countries: [...memberCountries].sort() };
      }),
    [companies, geography],
  );

  const visibleUnresolved = useMemo(
    () =>
      (geography?.unresolved_hq ?? [])
        .map((entry) => ({
          ...entry,
          company_count: entry.company_ids.filter((id) => visibleIds.has(id)).length,
        }))
        .filter((entry) => entry.company_count > 0),
    [geography, visibleIds],
  );

  const multiCountry = useMemo(
    () => companies.filter((c) => c.countries.length > 1).length,
    [companies],
  );

  const regionCards = useMemo(() => visibleRegions.slice(0, 4), [visibleRegions]);

  if (!geography) return null;

  const topCountries = visibleCountries.slice(0, 14);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {regionCards.map((r, index) => (
          <KpiCard
            key={r.region}
            label={r.region}
            value={String(r.company_count)}
            accent={(["indigo", "teal", "sky", "amber"] as const)[index % 4]}
            hint={`${companies.length ? Math.round((r.company_count / companies.length) * 100) : 0}% of dataset`}
          />
        ))}
      </div>

      <Panel
        title="Country distribution"
        subtitle="Normalised from each company's original HQ text — click a country to filter the database"
      >
        {topCountries.length === 0 ? (
          <EmptyState title="No country data resolved" />
        ) : (
          <div className="h-96">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topCountries} margin={{ left: 0, right: 16, top: 8, bottom: 8 }}>
                <XAxis
                  dataKey="country"
                  stroke="#475569"
                  fontSize={10}
                  interval={0}
                  angle={-40}
                  textAnchor="end"
                  height={70}
                />
                <YAxis allowDecimals={false} stroke="#475569" fontSize={11} width={28} />
                <Tooltip cursor={{ fill: "#1e293b55" }} contentStyle={TOOLTIP_STYLE} />
                <Bar
                  dataKey="company_count"
                  name="Companies"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                  onClick={(data: { payload?: { country?: string } }) => {
                    if (data?.payload?.country) {
                      setFilters({ countries: [data.payload.country] });
                      navigate("companies");
                    }
                  }}
                >
                  {topCountries.map((entry, index) => (
                    <Cell key={entry.country} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
              </ResponsiveContainer>
          </div>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Regions" subtitle="Aggregated company counts per region">
          <div className="space-y-2">
            {visibleRegions.map((region) => (
              <button
                key={region.region}
                type="button"
                onClick={() => {
                  setFilters({ regions: [region.region] });
                  navigate("companies");
                }}
                className="flex w-full items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-left transition hover:border-zinc-600"
              >
                <div>
                  <p className="text-sm font-medium text-zinc-200">{region.region}</p>
                  <p className="text-xs text-zinc-500">
                    {region.countries.length ? region.countries.join(", ") : "No specific countries resolved"}
                  </p>
                </div>
                <span className="rounded-md bg-zinc-800 px-2 py-1 text-xs font-semibold tabular-nums text-zinc-200">
                  {region.company_count}
                </span>
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Country detail" subtitle="Tier mix per country">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-800 text-left text-xs uppercase tracking-wider text-zinc-400">
                  <th className="px-3 py-2 font-medium">Country</th>
                  <th className="px-3 py-2 font-medium">Companies</th>
                  <th className="px-3 py-2 font-medium">Tier mix</th>
                </tr>
              </thead>
              <tbody>
                {visibleCountries.map((country) => (
                  <tr key={country.country} className="border-b border-zinc-800/60 last:border-0 hover:bg-zinc-800/30">
                    <td className="px-3 py-2 font-medium text-zinc-200">{country.country}</td>
                    <td className="px-3 py-2 tabular-nums text-zinc-300">{country.company_count}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        {Object.entries(country.tier_counts)
                          .sort((a, b) => b[1] - a[1])
                          .map(([tier, count]) => (
                            <Badge key={tier} label={`${tier} ${count}`} className="!text-[10px]" />
                          ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {geography.unresolved_hq.length > 0 && (
        <Panel
          title="Unresolved HQ entries"
          subtitle="Original HQ text could not be mapped to a specific country — preserved verbatim, never guessed"
        >
          <div className="flex flex-wrap gap-2">
            {visibleUnresolved.map((entry) => (
              <button
                key={entry.hq_geography}
                type="button"
                onClick={() => {
                  setFilters({ search: entry.hq_geography, regions: [], countries: [] });
                  navigate("companies");
                }}
                className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs text-amber-200 hover:bg-amber-500/20"
                title={`${entry.company_count} companies`}
              >
                “{entry.hq_geography}” · {entry.company_count}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-zinc-500">
            {multiCountry} companies list multiple countries (e.g. “Israel / United States”) and count
            once per resolved country in the table above.
          </p>
        </Panel>
      )}
    </div>
  );
}
