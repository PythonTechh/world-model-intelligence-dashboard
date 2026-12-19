"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { withBasePath } from "./base-path";
import {
  buildAnnotationsExport,
  createId,
  DEFAULT_PREFERENCES,
  parseAnnotationsImport,
  readNotes,
  readPreferences,
  readWatchlists,
  writeNotes,
  writePreferences,
  writeWatchlists,
} from "./storage";
import type {
  AnnotationsExport,
  Company,
  CompanyNote,
  Dataset,
  Filters,
  Preferences,
  RouteName,
  Watchlist,
} from "./types";

const ROUTES: RouteName[] = [
  "about",
  "overview",
  "companies",
  "technology",
  "geography",
  "methodology",
];

interface DashboardState {
  dataset: Dataset | null;
  loading: boolean;
  error: string | null;
  reload: () => void;

  allCompanies: Company[];
  visibleCompanies: Company[];

  route: RouteName;
  activeCompanyId: number | null;
  navigate: (route: RouteName) => void;
  openCompany: (id: number) => void;
  closeCompany: () => void;

  filters: Filters;
  setFilters: (update: Partial<Filters>) => void;
  resetFilters: () => void;

  watchlists: Watchlist[];
  activeWatchlistId: string | null;
  setActiveWatchlistId: (id: string) => void;
  createWatchlist: (name: string) => void;
  deleteWatchlist: (id: string) => void;
  toggleWatchlistCompany: (listId: string, companyId: number) => void;
  isWatched: (companyId: number) => boolean;

  notes: Record<string, CompanyNote>;
  setNote: (companyId: number, text: string) => void;
  deleteNote: (companyId: number) => void;

  preferences: Preferences;
  setPreferences: (update: Partial<Preferences>) => void;

  exportAnnotations: AnnotationsExport | null;
  importAnnotations: (jsonText: string) => { imported: true; watchlists: number; notes: number };
  clearAllLocalData: () => void;
}

export const EMPTY_FILTERS: Filters = {
  search: "",
  tiers: [],
  categoryId: null,
  countries: [],
  regions: [],
  confidence: [],
  foundedFrom: null,
  foundedTo: null,
  fundingDisclosedOnly: false,
  worldModelOnly: false,
  sortBy: "name",
  sortDir: "asc",
};

const DashboardContext = createContext<DashboardState | null>(null);

function parseHash(): { route: RouteName; companyId: number | null } {
  const hash = window.location.hash.replace(/^#\/?/, "");
  const [head, second] = hash.split("/");
  if (head === "company" && second) {
    const id = Number.parseInt(second, 10);
    if (!Number.isNaN(id)) return { route: "companies", companyId: id };
  }
  const route = ROUTES.includes(head as RouteName) ? (head as RouteName) : "about";
  return { route, companyId: null };
}

export function DashboardProvider({ children }: { children: ReactNode }) {
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [route, setRoute] = useState<RouteName>("overview");
  const [activeCompanyId, setActiveCompanyId] = useState<number | null>(null);
  const [hydratedRoute, setHydratedRoute] = useState(false);

  const [filters, setFiltersState] = useState<Filters>(EMPTY_FILTERS);

  const [watchlists, setWatchlists] = useState<Watchlist[]>([]);
  const [activeWatchlistId, setActiveWatchlistId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, CompanyNote>>({});
  const [preferences, setPreferencesState] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [persistReady, setPersistReady] = useState(false);

  useEffect(() => {
    const stored = readWatchlists();
    if (!stored.length) {
      const seeded = [
        {
          id: createId(),
          name: "My Watchlist",
          companyIds: [],
          createdAt: new Date().toISOString(),
        },
      ];
      setWatchlists(seeded);
      writeWatchlists(seeded);
      setActiveWatchlistId(seeded[0].id);
    } else {
      setWatchlists(stored);
      setActiveWatchlistId(stored[0].id);
    }
    setNotes(readNotes());
    setPreferencesState(readPreferences());
    setPersistReady(true);
  }, []);

  useEffect(() => {
    if (!persistReady) return;
    document.documentElement.classList.toggle("light", preferences.theme === "light");
  }, [persistReady, preferences.theme]);

  useEffect(() => {
    const applyHash = () => {
      const parsed = parseHash();
      setRoute(parsed.route);
      setActiveCompanyId(parsed.companyId);
    };
    if (!hydratedRoute) {
      applyHash();
      setHydratedRoute(true);
    }
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [hydratedRoute]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const files = [
      withBasePath("/data/companies.json"),
      withBasePath("/data/technology-categories.json"),
      withBasePath("/data/geography.json"),
      withBasePath("/data/research-sources.json"),
    ];
    Promise.all(files.map((url) => fetch(url).then((res) => {
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      return res.json();
    })))
      .then(([companiesFile, technology, geography, sources]) => {
        if (cancelled) return;
        setDataset({ companiesFile, technology, geography, sources });
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load dataset");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const navigate = useCallback((next: RouteName) => {
    window.location.hash = `#/${next}`;
    setRoute(next);
  }, []);

  const openCompany = useCallback((id: number) => {
    window.location.hash = `#/company/${id}`;
    setRoute("companies");
    setActiveCompanyId(id);
  }, []);

  const closeCompany = useCallback(() => {
    window.location.hash = "#/companies";
    setActiveCompanyId(null);
  }, []);

  const setFilters = useCallback((update: Partial<Filters>) => {
    setFiltersState((prev) => ({ ...prev, ...update }));
  }, []);

  const resetFilters = useCallback(() => {
    setFiltersState((prev) => ({ ...EMPTY_FILTERS, sortBy: prev.sortBy, sortDir: prev.sortDir }));
  }, []);

  const persistWatchlists = useCallback((next: Watchlist[]) => {
    setWatchlists(next);
    writeWatchlists(next);
  }, []);

  const createWatchlist = useCallback(
    (name: string) => {
      const trimmed = name.trim() || "New watchlist";
      const list: Watchlist = {
        id: createId(),
        name: trimmed,
        companyIds: [],
        createdAt: new Date().toISOString(),
      };
      persistWatchlists([...watchlists, list]);
      setActiveWatchlistId(list.id);
    },
    [persistWatchlists, watchlists],
  );

  const deleteWatchlist = useCallback(
    (id: string) => {
      const next = watchlists.filter((w) => w.id !== id);
      persistWatchlists(next);
      if (activeWatchlistId === id) setActiveWatchlistId(next[0]?.id ?? null);
    },
    [activeWatchlistId, persistWatchlists, watchlists],
  );

  const toggleWatchlistCompany = useCallback(
    (listId: string, companyId: number) => {
      persistWatchlists(
        watchlists.map((list) =>
          list.id === listId
            ? {
                ...list,
                companyIds: list.companyIds.includes(companyId)
                  ? list.companyIds.filter((c) => c !== companyId)
                  : [...list.companyIds, companyId],
              }
            : list,
        ),
      );
    },
    [persistWatchlists, watchlists],
  );

  const isWatched = useCallback(
    (companyId: number) => watchlists.some((list) => list.companyIds.includes(companyId)),
    [watchlists],
  );

  const setNote = useCallback((companyId: number, text: string) => {
    setNotes((prev) => {
      const trimmed = text.trim();
      const next = { ...prev };
      if (!trimmed) delete next[String(companyId)];
      else next[String(companyId)] = { text, updatedAt: new Date().toISOString() };
      writeNotes(next);
      return next;
    });
  }, []);

  const deleteNote = useCallback((companyId: number) => {
    setNote(companyId, "");
  }, [setNote]);

  const setPreferences = useCallback((update: Partial<Preferences>) => {
    setPreferencesState((prev) => {
      const updated = { ...prev, ...update };
      writePreferences(updated);
      return updated;
    });
  }, []);

  const exportAnnotations = useMemo(() => {
    if (!persistReady) return null;
    return buildAnnotationsExport(watchlists, notes, preferences);
  }, [notes, persistReady, preferences, watchlists]);

  const importAnnotations = useCallback(
    (jsonText: string) => {
      const parsed = parseAnnotationsImport(jsonText);
      const imported = parsed.watchlists.map((list) => ({
        ...list,
        id: list.id || createId(),
      }));
      persistWatchlists(imported);
      setNotes(parsed.notes);
      writeNotes(parsed.notes);
      setPreferencesState(parsed.preferences);
      writePreferences(parsed.preferences);
      setActiveWatchlistId(imported[0]?.id ?? null);
      return { imported: true as const, watchlists: imported.length, notes: Object.keys(parsed.notes).length };
    },
    [persistWatchlists],
  );

  const clearAllLocalData = useCallback(() => {
    persistWatchlists([]);
    setNotes({});
    writeNotes({});
    setActiveWatchlistId(null);
  }, [persistWatchlists]);

  const reload = useCallback(() => setReloadToken((t) => t + 1), []);

  const allCompanies = useMemo(() => dataset?.companiesFile.companies ?? [], [dataset]);
  const visibleCompanies = useMemo(
    () => allCompanies.filter((c) => c.base_tier !== "Unverified"),
    [allCompanies],
  );

  const value = useMemo<DashboardState>(
    () => ({
      dataset,
      loading,
      error,
      reload,
      allCompanies,
      visibleCompanies,
      route,
      activeCompanyId,
      navigate,
      openCompany,
      closeCompany,
      filters,
      setFilters,
      resetFilters,
      watchlists,
      activeWatchlistId,
      setActiveWatchlistId,
      createWatchlist,
      deleteWatchlist,
      toggleWatchlistCompany,
      isWatched,
      notes,
      setNote,
      deleteNote,
      preferences,
      setPreferences,
      exportAnnotations,
      importAnnotations,
      clearAllLocalData,
    }),
    [
      activeCompanyId,
      activeWatchlistId,
      allCompanies,
      clearAllLocalData,
      createWatchlist,
      dataset,
      deleteNote,
      deleteWatchlist,
      error,
      exportAnnotations,
      filters,
      importAnnotations,
      isWatched,
      loading,
      navigate,
      notes,
      openCompany,
      closeCompany,
      preferences,
      reload,
      resetFilters,
      route,
      setFilters,
      setNote,
      setPreferences,
      toggleWatchlistCompany,
      visibleCompanies,
      watchlists,
    ],
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export function useDashboard(): DashboardState {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error("useDashboard must be used within DashboardProvider");
  return ctx;
}

export function useCompanyLookup(): Map<number, Company> {
  const { dataset } = useDashboard();
  return useMemo(() => {
    const map = new Map<number, Company>();
    dataset?.companiesFile.companies.forEach((c) => map.set(c.id, c));
    return map;
  }, [dataset]);
}

export function activeWatchlist(watchlists: Watchlist[], activeId: string | null): Watchlist | null {
  if (!watchlists.length) return null;
  return watchlists.find((w) => w.id === activeId) ?? watchlists[0];
}
