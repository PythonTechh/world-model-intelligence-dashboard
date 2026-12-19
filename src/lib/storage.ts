import type { AnnotationsExport, CompanyNote, Preferences, Watchlist } from "./types";

const KEYS = {
  watchlists: "wmi.v1.watchlists",
  notes: "wmi.v1.notes",
  prefs: "wmi.v1.prefs",
};

export function readWatchlists(): Watchlist[] {
  return readJson<Watchlist[]>(KEYS.watchlists, []).filter(isWatchlist);
}

export function writeWatchlists(lists: Watchlist[]): void {
  writeJson(KEYS.watchlists, lists);
}

export function readNotes(): Record<string, CompanyNote> {
  const raw = readJson<Record<string, CompanyNote>>(KEYS.notes, {});
  const clean: Record<string, CompanyNote> = {};
  for (const [id, note] of Object.entries(raw)) {
    if (note && typeof note.text === "string") {
      clean[id] = { text: note.text, updatedAt: String(note.updatedAt ?? "") };
    }
  }
  return clean;
}

export function writeNotes(notes: Record<string, CompanyNote>): void {
  writeJson(KEYS.notes, notes);
}

export const DEFAULT_PREFERENCES: Preferences = { pageSize: 20, theme: "dark" };

export function readPreferences(): Preferences {
  const raw = readJson<Partial<Preferences>>(KEYS.prefs, {});
  return {
    pageSize: typeof raw.pageSize === "number" && raw.pageSize > 0 ? raw.pageSize : DEFAULT_PREFERENCES.pageSize,
    theme: raw.theme === "light" ? "light" : "dark",
  };
}

export function writePreferences(prefs: Preferences): void {
  writeJson(KEYS.prefs, prefs);
}

export function buildAnnotationsExport(
  watchlists: Watchlist[],
  notes: Record<string, CompanyNote>,
  preferences: Preferences,
): AnnotationsExport {
  return {
    app: "world-model-intelligence-dashboard",
    version: 1,
    exported_at: new Date().toISOString(),
    watchlists,
    notes,
    preferences,
  };
}

export function parseAnnotationsImport(text: string): AnnotationsExport {
  const parsed = JSON.parse(text) as Partial<AnnotationsExport>;
  if (!parsed || parsed.app !== "world-model-intelligence-dashboard" || parsed.version !== 1) {
    throw new Error("File is not a World Model Intelligence annotations export.");
  }
  const watchlists = Array.isArray(parsed.watchlists) ? parsed.watchlists.filter(isWatchlist) : [];
  const notes: Record<string, CompanyNote> = {};
  if (parsed.notes && typeof parsed.notes === "object") {
    for (const [id, note] of Object.entries(parsed.notes)) {
      if (note && typeof note.text === "string") {
        notes[id] = { text: note.text, updatedAt: String(note.updatedAt ?? "") };
      }
    }
  }
  const preferences: Preferences = {
    pageSize:
      parsed.preferences && typeof parsed.preferences.pageSize === "number"
        ? parsed.preferences.pageSize
        : DEFAULT_PREFERENCES.pageSize,
    theme: parsed.preferences?.theme === "light" ? "light" : "dark",
  };
  return {
    app: "world-model-intelligence-dashboard",
    version: 1,
    exported_at: typeof parsed.exported_at === "string" ? parsed.exported_at : new Date().toISOString(),
    watchlists,
    notes,
    preferences,
  };
}

function isWatchlist(value: unknown): value is Watchlist {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Watchlist).id === "string" &&
    typeof (value as Watchlist).name === "string" &&
    Array.isArray((value as Watchlist).companyIds)
  );
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be unavailable (private mode, quota); persistence is best-effort.
  }
}

export function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `wl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
