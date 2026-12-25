import { ApiHelper, Locale } from "@churchapps/apphelper";
import { type GenericSettingInterface } from "@churchapps/helpers";
import {
  fetchProviderConfig,
  getAllProviders,
  getProvider,
  hydrateCachedProviders,
  registerProviderFromConfig,
  syncProviders,
  unregisterProvider,
  type ManifestProvider,
  type ProviderManifest
} from "@churchapps/content-providers";
import { fill } from "../i18n";

// Same church setting B1Admin writes, so a provider added in either app shows up in both (and DoingApi resolves it server-side).
export const CUSTOM_CONTENT_PROVIDERS_SETTING_KEY = "customContentProviders";

export const CUSTOM_PROVIDERS_DOCS_URL = "https://github.com/ChurchApps/Packages/blob/main/content-providers/CUSTOM_PROVIDERS.md";

export interface CustomContentProviderEntry {
  id: string;
  name: string;
  url: string;
}

interface CachedCustomManifest {
  id: string;
  name: string;
  url: string;
  manifest: ProviderManifest;
  datasets: Record<string, unknown>;
  updatedAt: number;
}

// Snapshot the bundled provider IDs before any remote sync or custom provider registration runs.
const BUNDLED_PROVIDER_IDS = new Set<string>(getAllProviders().map((p) => p.id));

let officialSyncStarted = false;
let activeChurchId: string | null = null;
let churchEntries: CustomContentProviderEntry[] = [];
let churchCustomIds = new Set<string>();
const failedCustomUrls = new Map<string, string>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

const cacheKeyForChurch = (churchId: string) => `freeplayadmin:custom-content-providers:${churchId}:v1`;

function readLocalCache(churchId: string): Record<string, CachedCustomManifest> {
  try {
    const raw = localStorage.getItem(cacheKeyForChurch(churchId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalCache(churchId: string, cache: Record<string, CachedCustomManifest>): void {
  try {
    localStorage.setItem(cacheKeyForChurch(churchId), JSON.stringify(cache));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function parseCustomProvidersSetting(raw?: string | null): CustomContentProviderEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: CustomContentProviderEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const id = typeof item.id === "string" ? item.id.trim() : "";
      const url = typeof item.url === "string" ? item.url.trim() : "";
      const name = typeof item.name === "string" && item.name.trim() ? item.name.trim() : id;
      if (!id || !url.startsWith("https://") || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, name, url });
    }
    return out;
  } catch {
    return [];
  }
}

const loadAllSettings = async () => ((await ApiHelper.get("/settings", "MembershipApi")) || []) as GenericSettingInterface[];
const saveSettings = (settings: GenericSettingInterface[]) => ApiHelper.post("/settings", settings, "MembershipApi");

const saveEntries = async (churchId: string, update: (current: CustomContentProviderEntry[]) => CustomContentProviderEntry[]) => {
  const all = await loadAllSettings();
  const existing = all.find((s) => s.keyName === CUSTOM_CONTENT_PROVIDERS_SETTING_KEY) || null;
  const updated = update(parseCustomProvidersSetting(existing?.value));
  const setting: GenericSettingInterface = existing
    ? { ...existing, public: 1, value: JSON.stringify(updated) }
    : { churchId, keyName: CUSTOM_CONTENT_PROVIDERS_SETTING_KEY, public: 1, value: JSON.stringify(updated) };
  await saveSettings([setting]);
  return updated;
};

export class CustomProvidersHelper {
  /** Called when the church's custom provider list or load status changes. Returns an unsubscribe function. */
  static subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }

  static isBundledProvider(providerId: string): boolean {
    return BUNDLED_PROVIDER_IDS.has(providerId);
  }

  static isCustomProvider(providerId: string): boolean {
    return churchCustomIds.has(providerId);
  }

  static getChurchCustomProviders(): CustomContentProviderEntry[] {
    return [...churchEntries];
  }

  static getLoadError(url: string): string | undefined {
    return failedCustomUrls.get(url);
  }

  static syncOfficialProviders(): void {
    if (officialSyncStarted) return;
    officialSyncStarted = true;
    hydrateCachedProviders().catch(() => {});
    // Same-origin copy of the package's manifests (copied to public/providers/v1 on install), so no CORS is needed.
    syncProviders({ indexUrl: `${window.location.origin}/providers/v1/index.json`, timeoutMs: 8000 }).catch(() => {});
  }

  /** Registers the church's saved custom providers: cached manifests first, then a fresh fetch of each. */
  static async applyChurchCustomProviders(churchId: string, rawSetting?: string | null): Promise<CustomContentProviderEntry[]> {
    this.syncOfficialProviders();

    const nextEntries = parseCustomProvidersSetting(rawSetting);
    const nextIds = new Set(nextEntries.map((e) => e.id));
    for (const prevId of churchCustomIds) {
      if (!nextIds.has(prevId) && !BUNDLED_PROVIDER_IDS.has(prevId)) unregisterProvider(prevId);
    }

    activeChurchId = churchId;
    churchEntries = nextEntries;
    churchCustomIds = nextIds;
    failedCustomUrls.clear();
    notify();
    if (nextEntries.length === 0) return [];

    // Never let a saved entry replace a built-in provider of the same id.
    const loadable = nextEntries.filter((e) => !BUNDLED_PROVIDER_IDS.has(e.id));
    const cache = readLocalCache(churchId);
    for (const entry of loadable) {
      const cached = cache[entry.id];
      if (cached?.manifest && cached.url === entry.url) {
        try {
          registerProviderFromConfig(cached.manifest, { datasets: cached.datasets || {} });
        } catch {
          // Re-fetched below
        }
      }
    }

    const nextCache: Record<string, CachedCustomManifest> = {};
    await Promise.all(loadable.map(async (entry) => {
      try {
        const fetched = await fetchProviderConfig(entry.url, { allowUnverified: true, register: false });
        if (activeChurchId !== churchId || BUNDLED_PROVIDER_IDS.has(fetched.manifest.id)) return;
        registerProviderFromConfig(fetched.manifest, { datasets: fetched.datasets });
        nextCache[fetched.manifest.id] = { id: fetched.manifest.id, name: fetched.manifest.name, url: entry.url, manifest: fetched.manifest, datasets: fetched.datasets, updatedAt: Date.now() };
        failedCustomUrls.delete(entry.url);
      } catch (err) {
        if (activeChurchId !== churchId) return;
        failedCustomUrls.set(entry.url, err instanceof Error ? err.message : "Failed to load provider");
        if (cache[entry.id]) nextCache[entry.id] = cache[entry.id];
      }
    }));

    if (activeChurchId === churchId) {
      writeLocalCache(churchId, nextCache);
      notify();
    }
    return [...churchEntries];
  }

  /** Validates and registers the manifest at `rawUrl`, then saves it to the church's settings. Throws a user-facing message on failure. */
  static async addChurchCustomProvider(churchId: string, rawUrl: string): Promise<{ entry: CustomContentProviderEntry; provider: ManifestProvider }> {
    const url = rawUrl.trim();
    if (!url) throw new Error(Locale.label("customProviders.urlRequired"));
    if (!url.startsWith("https://")) throw new Error(Locale.label("customProviders.urlHttps"));
    try {
      new URL(url);
    } catch {
      throw new Error(Locale.label("customProviders.urlInvalid"));
    }

    // Fetch without registering so a manifest reusing a built-in id can't replace that provider.
    const fetched = await fetchProviderConfig(url, { allowUnverified: true, register: false });
    if (BUNDLED_PROVIDER_IDS.has(fetched.manifest.id)) {
      throw new Error(fill(Locale.label("customProviders.builtInId"), { id: fetched.manifest.id }));
    }
    const entry: CustomContentProviderEntry = { id: fetched.manifest.id, name: fetched.manifest.name, url };
    const updated = await saveEntries(churchId, (current) => [...current.filter((e) => e.id !== entry.id && e.url !== url), entry]);

    const cache = readLocalCache(churchId);
    cache[entry.id] = { id: entry.id, name: entry.name, url, manifest: fetched.manifest, datasets: fetched.datasets, updatedAt: Date.now() };
    writeLocalCache(churchId, cache);

    const nextIds = new Set(updated.map((e) => e.id));
    // Re-adding a URL whose manifest now has a different id drops the old id.
    for (const prevId of churchCustomIds) {
      if (!nextIds.has(prevId) && !BUNDLED_PROVIDER_IDS.has(prevId)) unregisterProvider(prevId);
    }
    activeChurchId = churchId;
    churchEntries = updated;
    churchCustomIds = nextIds;
    failedCustomUrls.delete(url);
    // Register last so change listeners already see it as a custom provider.
    const provider = registerProviderFromConfig(fetched.manifest, { datasets: fetched.datasets });
    notify();
    return { entry, provider };
  }

  static async refreshChurchCustomProvider(churchId: string, id: string): Promise<CustomContentProviderEntry> {
    const existing = churchEntries.find((e) => e.id === id);
    if (!existing) throw new Error(Locale.label("customProviders.notFound"));
    const { entry } = await this.addChurchCustomProvider(churchId, existing.url);
    return entry;
  }

  static async removeChurchCustomProvider(churchId: string, id: string): Promise<CustomContentProviderEntry[]> {
    const removed = churchEntries.find((e) => e.id === id);
    const updated = await saveEntries(churchId, (current) => current.filter((e) => e.id !== id));

    const cache = readLocalCache(churchId);
    delete cache[id];
    writeLocalCache(churchId, cache);

    if (removed) failedCustomUrls.delete(removed.url);
    activeChurchId = churchId;
    churchEntries = updated;
    churchCustomIds = new Set(updated.map((e) => e.id));
    if (!BUNDLED_PROVIDER_IDS.has(id) && getProvider(id)) unregisterProvider(id);
    notify();
    return [...churchEntries];
  }
}
