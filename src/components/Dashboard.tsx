"use client";

import { BookOpen, Building2, Compass, Globe2, Moon, NotebookPen, Settings2, Sun } from "lucide-react";
import { DashboardProvider, useDashboard } from "@/lib/dashboard-context";
import type { RouteName } from "@/lib/types";
import CompanyProfile from "./CompanyProfile";
import AboutView from "./views/AboutView";
import CompaniesView from "./views/CompaniesView";
import GeographyView from "./views/GeographyView";
import MethodologyView from "./views/MethodologyView";
import OverviewView from "./views/OverviewView";
import TechnologyView from "./views/TechnologyView";
import { Spinner } from "./ui";

const NAV: { route: RouteName; label: string }[] = [
  { route: "about", label: "About" },
  { route: "overview", label: "Overview" },
  { route: "companies", label: "Companies" },
  { route: "technology", label: "Technology" },
  { route: "geography", label: "Geography" },
  { route: "methodology", label: "Methodology" },
];

export default function Dashboard() {
  return (
    <DashboardProvider>
      <DashboardShell />
    </DashboardProvider>
  );
}

function DashboardShell() {
  const { loading, error, reload, route, navigate, activeCompanyId, preferences, setPreferences } =
    useDashboard();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-zinc-300/40 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-indigo-400" />
            <button
              type="button"
              onClick={() => navigate("about")}
              className="text-sm font-semibold tracking-tight text-white hover:text-zinc-300"
              title="Back to About"
            >
              World Model Intelligence
            </button>
          </div>
          <div className="flex items-center gap-5">
            <nav className="flex flex-wrap items-center gap-x-5 gap-y-2">
              {NAV.map(({ route: r, label }) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => navigate(r)}
                  aria-current={route === r ? "page" : undefined}
                  className={`text-xs font-medium transition ${
                    route === r ? "text-white" : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
            <button
              type="button"
              onClick={() =>
                setPreferences({ theme: preferences.theme === "dark" ? "light" : "dark" })
              }
              aria-label={preferences.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              className="rounded-md border border-zinc-300/50 bg-zinc-300/10 p-1.5 text-zinc-400 hover:text-white"
            >
              {preferences.theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-5 py-4 text-sm text-rose-200">
            Failed to load the dataset: {error}
            <button
              type="button"
              onClick={reload}
              className="ml-3 rounded-md border border-rose-400/40 px-2 py-1 text-xs font-medium text-rose-100 hover:bg-rose-500/20"
            >
              Retry
            </button>
          </div>
        )}
        {loading && (
          <div className="flex min-h-[40vh] items-center justify-center">
            <Spinner label="Loading dataset from static JSON…" />
          </div>
        )}
        {!loading && !error && (
          <>
            {route === "about" && <AboutView />}
            {route === "overview" && <OverviewView />}
            {route === "companies" && <CompaniesView />}
            {route === "technology" && <TechnologyView />}
            {route === "geography" && <GeographyView />}
            {route === "methodology" && <MethodologyView />}
          </>
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-12 pt-2 sm:px-6">
        <p className="text-xs leading-relaxed text-zinc-600">
          Watchlists, notes and preferences stay in your browser.
        </p>
      </footer>

      {activeCompanyId != null && <CompanyProfile />}
    </div>
  );
}
