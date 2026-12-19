"use client";

import {
  ArrowUpRight,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Layers,
  MapPin,
  NotebookPen,
  Star,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { categoryLabel, qualification } from "@/lib/analysis";
import { useDashboard } from "@/lib/dashboard-context";
import { Badge } from "./ui";

function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="grid grid-cols-[130px_1fr] gap-3 py-2 text-xs sm:grid-cols-[170px_1fr]">
      <p className="text-zinc-500">{label}</p>
      <p className="leading-relaxed text-zinc-300">{value}</p>
    </div>
  );
}

export default function CompanyProfile() {
  const {
    dataset,
    activeCompanyId,
    closeCompany,
    openCompany,
    watchlists,
    toggleWatchlistCompany,
    notes,
    setNote,
  } = useDashboard();

  const companies = dataset?.companiesFile.companies ?? [];
  const index = companies.findIndex((c) => c.id === activeCompanyId);
  const company = index >= 0 ? companies[index] : null;

  const [noteDraft, setNoteDraft] = useState("");
  const savedNote = company ? notes[String(company.id)]?.text ?? "" : "";
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setNoteDraft(savedNote);
    setDirty(false);
  }, [activeCompanyId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCompany();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeCompany]);

  const scored = useMemo(() => (company ? qualification(company) : null), [company]);

  if (!company || !scored) return null;

  const prev = index > 0 ? companies[index - 1] : null;
  const next = index < companies.length - 1 ? companies[index + 1] : null;

  const bandColor =
    scored.band === "strong"
      ? "text-emerald-300"
      : scored.band === "moderate"
        ? "text-sky-300"
        : "text-rose-300";

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-sm" onClick={closeCompany}>
      <div
        className="h-full w-full max-w-2xl overflow-y-auto border-l border-zinc-800 bg-zinc-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${company.company} profile`}
      >
        <div className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950/95 px-6 py-4 backdrop-blur">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold tracking-tight text-white">{company.company}</h2>
                <Badge label={company.base_tier} />
                <Badge label={company.confidence} />
                {company.world_model_focus && (
                  <span
                    className="inline-flex items-center whitespace-nowrap rounded-full border border-white/20 bg-zinc-300/15 px-2 py-0.5 text-xs font-medium text-white"
                    title={company.world_model_note ?? undefined}
                  >
                    World model focus
                  </span>
                )}
              </div>
              <p className="mt-1 flex items-center gap-2 text-xs text-zinc-400">
                <MapPin className="h-3 w-3" /> {company.hq_geography}
                <span className="text-zinc-600">·</span>
                <Layers className="h-3 w-3" /> {categoryLabel(company.technology_category)}
              </p>
            </div>
            <button
              type="button"
              onClick={closeCompany}
              aria-label="Close profile"
              className="rounded-lg border border-zinc-700 p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {watchlists.map((w) => {
                const starred = w.companyIds.includes(company.id);
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => toggleWatchlistCompany(w.id, company.id)}
                    className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition ${
                      starred
                        ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                        : "border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
                    }`}
                  >
                    <Star className={`h-3 w-3 ${starred ? "fill-amber-300" : ""}`} />
                    {w.name}
                  </button>
                );
              })}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={!prev}
                onClick={() => prev && openCompany(prev.id)}
                aria-label="Previous company"
                className="rounded-md border border-zinc-700 p-1 text-zinc-400 disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="w-14 text-center text-xs tabular-nums text-zinc-500">
                {index + 1} / {companies.length}
              </span>
              <button
                type="button"
                disabled={!next}
                onClick={() => next && openCompany(next.id)}
                aria-label="Next company"
                className="rounded-md border border-zinc-700 p-1 text-zinc-400 disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-5 px-6 py-5">
          <div className="flex flex-wrap gap-2">
            {company.website && (
              <a
                href={company.website}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 rounded-md border border-zinc-300/50 bg-zinc-300/10 px-2.5 py-1.5 text-xs text-white hover:bg-zinc-300/15"
              >
                Website <ArrowUpRight className="h-3 w-3" />
              </a>
            )}
            {company.linkedin_url && (
              <a
                href={company.linkedin_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 rounded-md border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                LinkedIn <ArrowUpRight className="h-3 w-3" />
              </a>
            )}
            {company.research_github && (
              <a
                href={company.research_github}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 rounded-md border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                Research / GitHub <ArrowUpRight className="h-3 w-3" />
              </a>
            )}
            {company.hiring_careers && (
              <a
                href={company.hiring_careers}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 rounded-md border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                <Briefcase className="h-3 w-3" /> Careers
              </a>
            )}
          </div>

          <Section title="What they are building">
            <p className="text-sm leading-relaxed text-zinc-300">{company.what_they_are_building ?? "Not recorded in the research dataset."}</p>
            {company.potential_opportunity && (
              <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                <span className="font-medium text-zinc-400">Potential opportunity: </span>
                {company.potential_opportunity}
              </p>
            )}
          </Section>

          <Section title="Technical profile">
            <Row label="Primary area" value={company.primary_area} />
            <Row label="Technical approach" value={company.technical_approach ?? "Not documented in sources reviewed."} />
            <Row label="Input modalities" value={company.input_modalities ?? "Not documented in sources reviewed."} />
            <Row label="Output / representation" value={company.output_representation ?? "Not recorded in sources reviewed."} />
            <Row label="Target markets" value={company.target_markets} />
            <Row label="Key products / models" value={company.key_products ?? "None independently verified."} />
          </Section>

          <Section title="Company & funding">
            <Row label="Founded" value={company.founded_raw ?? "Not publicly confirmed."} />
            {company.founding_year_notes && <Row label="Founding notes" value={company.founding_year_notes} />}
            <Row label="Founders" value={company.founders ?? "Not publicly disclosed or independently verified."} />
            <Row label="Funding / investors" value={company.funding_investors ?? "Not publicly disclosed or independently verified."} />
            <Row label="Latest valuation" value={company.latest_valuation ?? "No reliable public valuation located."} />
            <Row label="Countries (normalised)" value={company.countries.join(", ") || company.region} />
            <Row label="Region" value={company.region} />
          </Section>

          <Section title="Verification">
            <Row label="Relevance tier (original)" value={company.relevance_tier} />
            <Row label="Status notes" value={company.verification_notes} />
            <Row label="Confidence" value={company.confidence + (company.confidence_note ? ` — ${company.confidence_note}` : "")} />
            <Row label="Last verified" value={company.last_verified} />
            {company.world_model_note && (
              <Row
                label="World-model review"
                value={`${company.world_model_focus ? "World-model company" : "Not a world-model company"} — ${company.world_model_note}`}
              />
            )}
          </Section>

          <Section title={`Technical qualification — ${scored.score}/100`}>
            <p className={`text-xs font-medium ${bandColor}`}>{scored.bandLabel}</p>
            <div className="mt-3 space-y-1.5">
              {scored.checks.map((check) => (
                <div key={check.label} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-zinc-400">{check.label}</span>
                  <span className={`tabular-nums ${check.passed ? "text-emerald-300" : "text-zinc-600"}`}>
                    {check.points}/{check.weight}
                  </span>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Your private note">
            <NotebookPen className="mb-2 h-4 w-4 text-zinc-500" />
            <textarea
              value={dirty ? noteDraft : savedNote || noteDraft}
              onChange={(e) => {
                setNoteDraft(e.target.value);
                setDirty(true);
              }}
              rows={4}
              placeholder="Record findings, questions, meeting notes… stored only in this browser."
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
            />
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setNote(company.id, noteDraft);
                  setDirty(false);
                }}
                className="rounded-md border border-zinc-300/50 bg-zinc-300/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-300/15"
              >
                Save note
              </button>
              {savedNote && (
                <button
                  type="button"
                  onClick={() => {
                    setNote(company.id, "");
                    setNoteDraft("");
                    setDirty(false);
                  }}
                  className="rounded-md border border-zinc-700 px-3 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800"
                >
                  Delete note
                </button>
              )}
              <span className="text-xs text-zinc-500">Saved to localStorage on this device only.</span>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">{title}</h3>
      {children}
    </section>
  );
}
