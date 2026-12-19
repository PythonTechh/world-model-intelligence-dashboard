"use client";

import { Download, FileUp, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useDashboard } from "@/lib/dashboard-context";
import { LocalDataNotice, Panel } from "../ui";

export default function MethodologyView() {
  const { dataset, exportAnnotations, importAnnotations, clearAllLocalData } = useDashboard();
  const sources = dataset?.sources;
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const downloadAnnotations = () => {
    if (!exportAnnotations) return;
    const blob = new Blob([JSON.stringify(exportAnnotations, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `world-model-intelligence-annotations-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const result = importAnnotations(text);
      setImportMessage(
        `Imported ${result.watchlists} watchlist(s) and ${result.notes} note(s). Replaced previous local data.`,
      );
      setImportError(false);
    } catch (err) {
      setImportMessage(err instanceof Error ? err.message : "Import failed.");
      setImportError(true);
    }
  };

  if (!sources) return null;

  return (
    <div className="space-y-6">
      <Panel title="Source dataset" subtitle={sources.source_workbook}>
        <div className="grid gap-4 text-xs leading-relaxed text-zinc-400 sm:grid-cols-3">
          <div>
            <p className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Records</p>
            <p className="text-lg font-semibold tabular-nums text-white">
              {dataset?.companiesFile.record_count}
            </p>
          </div>
          <div>
            <p className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Last verification date in data</p>
            <p className="text-lg font-semibold tabular-nums text-white">{sources.generated_at}</p>
          </div>
          <div>
            <p className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Fields per record</p>
            <p className="text-lg font-semibold tabular-nums text-white">{sources.field_dictionary.length}</p>
          </div>
        </div>
        <p className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs leading-relaxed text-amber-200/90">
          {sources.disclaimer}
        </p>
      </Panel>

      <Panel title="Relevance tiers" subtitle="Definitions from the dataset compilation">
        <div className="space-y-2">
          {sources.relevance_tiers.map((tier) => (
            <div
              key={tier.tier}
              className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-4 py-3"
            >
              <p className="text-sm font-medium text-zinc-100">{tier.tier}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{tier.definition}</p>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="External research sources" subtitle="Third-party landscapes cross-referenced during compilation">
        <div className="space-y-2">
          {sources.external_sources.map((source, index) => (
            <div
              key={`${source.name}-${index}`}
              className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-4 py-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium text-zinc-100">{source.name}</p>
                {source.url && (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-zinc-100 hover:text-white"
                  >
                    {safeHost(source.url)} <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              {source.contributes && <p className="mt-1 text-xs text-zinc-400">{source.contributes}</p>}
              {source.interpretation && (
                <p className="mt-1 text-xs italic text-zinc-500">{source.interpretation}</p>
              )}
            </div>
          ))}
        </div>
      </Panel>

      {sources.methodology_notes.length > 0 && (
        <Panel title="Methodology notes" subtitle="Compilation decisions recorded with the dataset">
        <div className="space-y-2">
          {sources.methodology_notes.map((note, index) => (
            <div
              key={`${note.name}-${index}`}
              className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-4 py-3"
            >
                <p className="text-sm font-medium text-zinc-100">{note.name}</p>
                {note.contributes && <p className="mt-1 text-xs leading-relaxed text-zinc-400">{note.contributes}</p>}
                {note.interpretation && <p className="mt-1 text-xs italic text-zinc-500">{note.interpretation}</p>}
              </div>
            ))}
          </div>
        </Panel>
      )}

      <Panel title="Hosting & privacy model" subtitle="What this static deployment can and cannot do">
        <div className="space-y-3 text-xs leading-relaxed text-zinc-400">
          <p>
            <strong className="text-zinc-200">Static by design.</strong> This dashboard is exported
            as static files and served from GitHub Pages. There is no backend, no database, no
            authentication server and no server-side rendering. All aggregation, filtering and chart
            computation runs in your browser from the JSON files under <code className="rounded bg-zinc-800 px-1">/data/</code>.
          </p>
          <p>
            <strong className="text-zinc-200">Browser-local persistence.</strong> Watchlists, notes
            and preferences use your browser's localStorage. They are private to this device and this
            browser profile. Clearing site data removes them; nothing syncs automatically.
          </p>
          <p>
            <strong className="text-zinc-200">No fake accounts.</strong> There is deliberately no
            sign-in, no multi-user sharing and no cloud sync. Use export/import to move annotations
            between devices manually.
          </p>
          <p>
            <strong className="text-zinc-200">Backend-ready data layer.</strong> All data access
            goes through a single provider that reads the static JSON files. A future API or database
            can replace that provider without touching the views.
          </p>
        </div>
        <div className="mt-4">
          <LocalDataNotice />
        </div>
      </Panel>

      <Panel
        title="Watchlists, notes & backup"
        subtitle="Star companies in the database, keep notes on profiles — and back it all up here"
      >
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={downloadAnnotations}
            disabled={!exportAnnotations}
            className="flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> Export annotations (JSON)
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-md border border-white/10 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/5"
          >
            <FileUp className="h-3.5 w-3.5" /> Import annotations
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportFile(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Delete all watchlists and notes stored in this browser?")) {
                clearAllLocalData();
                setImportMessage("All local watchlists and notes were deleted.");
                setImportError(false);
              }
            }}
            className="flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear all local data
          </button>
        </div>
        {importMessage && (
          <p className={`mt-3 text-xs ${importError ? "text-rose-300" : "text-emerald-300"}`}>
            {importMessage}
          </p>
        )}
      </Panel>
    </div>
  );
}

function safeHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
