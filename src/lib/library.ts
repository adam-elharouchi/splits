import type { Design } from "./design";
import { buildPosterData } from "./pipeline";
import type { Marker, ParsedTrack, PosterProps, PosterStyleId, Split, Units } from "./types";

/**
 * "My posters": a library saved in this browser only (IndexedDB). An entry holds
 * the TRIMMED route, stats, labels and design — enough to reopen, restyle and
 * re-export a poster — but never the raw GPX or the untrimmed ends.
 * Splits and markers are stored for both units so the unit toggle still works.
 */

type Base = Omit<PosterProps, "design" | "units" | "splits" | "markers" | "bib">;

export type SavedPoster = {
  id: string;
  savedAt: number;
  title: string;
  sourceName: string;
  style: PosterStyleId;
  units: Units;
  trimM: number;
  bib: string;
  design: Design;
  base: Base;
  byUnits: Record<Units, { splits: Split[]; markers: Marker[] }>;
  /** Small PNG data URL for the shelf; empty when it couldn't be rendered. */
  thumb: string;
};

export type SaveInput = {
  id?: string;
  parsed: ParsedTrack;
  title: string;
  labels: PosterProps["labels"];
  sourceName: string;
  style: PosterStyleId;
  units: Units;
  trimM: number;
  bib: string;
  design: Design;
  thumb: string;
  now?: number;
};

export function newId(): string {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Build a library entry from a parsed run. Returns null if the run is shorter than the trim. */
export function makeSaved(input: SaveInput): SavedPoster | null {
  const mi = buildPosterData(input.parsed, { units: "mi", trimM: input.trimM });
  const km = buildPosterData(input.parsed, { units: "km", trimM: input.trimM });
  if (!mi.ok || !km.ok) return null;
  const p = mi.poster;
  const rest: Base = {
    points: p.points,
    offsetM: p.offsetM,
    paceNorm: p.paceNorm,
    stats: p.stats,
    title: p.title,
    labels: p.labels,
  };
  return {
    id: input.id ?? newId(),
    savedAt: input.now ?? Date.now(),
    title: input.title,
    sourceName: input.sourceName,
    style: input.style,
    units: input.units,
    trimM: input.trimM,
    bib: input.bib,
    design: input.design,
    base: { ...rest, title: input.title, labels: input.labels },
    byUnits: {
      mi: { splits: mi.poster.splits, markers: mi.poster.markers },
      km: { splits: km.poster.splits, markers: km.poster.markers },
    },
    thumb: input.thumb,
  };
}

/** Same entry with a new design/style/units/bib/title (data unchanged). */
export function updateSaved(
  saved: SavedPoster,
  change: Partial<Pick<SavedPoster, "design" | "style" | "units" | "bib" | "title" | "thumb">>,
  now = Date.now(),
): SavedPoster {
  const title = change.title ?? saved.title;
  return { ...saved, ...change, title, base: { ...saved.base, title }, savedAt: now };
}

/** Poster data for a saved entry in either unit system (design is applied by the caller). */
export function restorePoster(saved: SavedPoster, units: Units): Omit<PosterProps, "design"> {
  return {
    ...saved.base,
    units,
    splits: saved.byUnits[units].splits,
    markers: saved.byUnits[units].markers,
    bib: saved.bib || null,
  };
}

// ---------- storage ----------

export type LibraryStore = {
  list(): Promise<SavedPoster[]>;
  put(entry: SavedPoster): Promise<void>;
  remove(id: string): Promise<void>;
};

/** In-memory store (tests, or when IndexedDB is unavailable). */
export function memoryStore(): LibraryStore {
  const items = new Map<string, SavedPoster>();
  return {
    list: async () => [...items.values()].sort((a, b) => b.savedAt - a.savedAt),
    put: async (e) => {
      items.set(e.id, e);
    },
    remove: async (id) => {
      items.delete(id);
    },
  };
}

const DB_NAME = "splits";
const STORE = "posters";

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** IndexedDB-backed store. Falls back to memory if the browser refuses (private mode). */
export function indexedDbStore(idb: IDBFactory | undefined = globalThis.indexedDB): LibraryStore {
  if (!idb) return memoryStore();
  let dbPromise: Promise<IDBDatabase> | null = null;
  const db = () => {
    dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
      const open = idb.open(DB_NAME, 1);
      open.onupgradeneeded = () => {
        if (!open.result.objectStoreNames.contains(STORE)) {
          open.result.createObjectStore(STORE, { keyPath: "id" });
        }
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    return dbPromise;
  };
  const store = async (mode: IDBTransactionMode) =>
    (await db()).transaction(STORE, mode).objectStore(STORE);
  /** Resolve only once the write has committed, so a reload right after can't lose it. */
  const write = async (op: (s: IDBObjectStore) => IDBRequest) => {
    const t = (await db()).transaction(STORE, "readwrite");
    op(t.objectStore(STORE));
    await new Promise<void>((resolve, reject) => {
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  };
  return {
    async list() {
      const all = await request((await store("readonly")).getAll());
      return all.filter(isSavedPoster).sort((a, b) => b.savedAt - a.savedAt);
    },
    async put(entry) {
      await write((st) => st.put(entry));
    },
    async remove(id) {
      await write((st) => st.delete(id));
    },
  };
}

/** Minimal shape check for entries read back from storage. */
export function isSavedPoster(v: unknown): v is SavedPoster {
  return (
    !!v &&
    typeof v === "object" &&
    "id" in v &&
    typeof v.id === "string" &&
    "base" in v &&
    "byUnits" in v &&
    "design" in v &&
    "style" in v &&
    (v.style === "bib" || v.style === "survey" || v.style === "swiss")
  );
}
