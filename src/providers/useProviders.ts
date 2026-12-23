import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ApiHelper } from "@churchapps/apphelper";
import { getAvailableProviders, onProvidersChanged, type ContentFile, type ContentFolder, type ContentItem, type ProviderInfo } from "@churchapps/content-providers";
import { ContentProviderAuthHelper, CustomProvidersHelper, FREEPLAY_PROVIDER_IDS, folderTitleMapKey, type ContentProviderAuthInterface } from "../helpers";

export const LINKED_PROVIDERS_KEY = ["/contentProviderAuths/church", "DoingApi"];

export const isLanProvider = (p: ProviderInfo) => p.id === "freeshow" || p.authTypes.includes("network_discovery");

/** Curated FreePlay providers in order, then newly synced official providers, then the church's custom providers. */
export const getFreePlayProviders = (): ProviderInfo[] => {
  const available = getAvailableProviders();
  const curated = FREEPLAY_PROVIDER_IDS.map((id) => available.find((p) => p.id === id)).filter((p): p is ProviderInfo => !!p);
  const synced = available.filter((p) => !FREEPLAY_PROVIDER_IDS.includes(p.id) && !CustomProvidersHelper.isCustomProvider(p.id) && p.implemented && !CustomProvidersHelper.isBundledProvider(p.id));
  const custom = available.filter((p) => !FREEPLAY_PROVIDER_IDS.includes(p.id) && CustomProvidersHelper.isCustomProvider(p.id));
  return [...curated, ...synced, ...custom];
};

/** Bumps whenever providers are registered or removed (remote sync, custom providers) or the church's custom list changes. */
export const useProviderRegistryVersion = () => {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const offRegistry = onProvidersChanged(bump);
    const offCustom = CustomProvidersHelper.subscribe(bump);
    return () => { offRegistry(); offCustom(); };
  }, []);
  return version;
};

export const useProviders = () => {
  const version = useProviderRegistryVersion();
  const all = useMemo(() => getFreePlayProviders(), [version]);
  const linkedQuery = useQuery<ContentProviderAuthInterface[]>({ queryKey: LINKED_PROVIDERS_KEY, queryFn: () => ContentProviderAuthHelper.getLinked(), placeholderData: [] });
  const linked = linkedQuery.data || [];
  const browsable = useMemo(() => all.filter((p) => p.implemented && !isLanProvider(p) && (!p.requiresAuth || linked.some((l) => l.providerId === p.id))), [all, linked]);
  return { all, linked, browsable, refetch: linkedQuery.refetch, isLoading: linkedQuery.isLoading };
};

export const providerName = (all: ProviderInfo[], id?: string) => all.find((p) => p.id === id)?.name || id || "";

export const browseProvider = async (providerId: string, path: string): Promise<ContentItem[]> => {
  const result = await ApiHelper.post("/providerProxy/browse", { providerId, path: path || null }, "DoingApi");
  return Array.isArray(result) ? result : [];
};

export const getProviderPlaylist = async (providerId: string, path: string, ministryId?: string): Promise<ContentFile[]> => {
  const result = await ApiHelper.post("/providerProxy/getPlaylist", { providerId, path, ministryId }, "DoingApi");
  return Array.isArray(result) ? result : [];
};

const EXPIRING_THUMBNAIL_PROVIDERS = ["googledrive", "onedrive"];

export const thumbnailKey = (providerId?: string, fileId?: string) => (providerId || "") + "|" + (fileId || "");

/** Drive and OneDrive thumbnail links expire after a few hours, so re-read each item's folder and use the current thumbnails, keyed by thumbnailKey. */
export const useFreshThumbnails = (items: { id?: string; providerId?: string; providerPath?: string }[]) => {
  const folders = useMemo(() => {
    const seen = new Map<string, { providerId: string; path: string }>();
    items.forEach((i) => {
      if (!i.id || !i.providerId || !i.providerPath || !EXPIRING_THUMBNAIL_PROVIDERS.includes(i.providerId)) return;
      seen.set(i.providerId + "|" + i.providerPath, { providerId: i.providerId, path: i.providerPath });
    });
    return [...seen.values()];
  }, [items]);
  const results = useQueries({ queries: folders.map((f) => ({ queryKey: ["providerPlaylist", f.providerId, f.path], queryFn: () => getProviderPlaylist(f.providerId, f.path), staleTime: 30 * 60 * 1000, retry: false })) });
  const thumbs: Record<string, string> = {};
  folders.forEach((f, idx) => { (results[idx]?.data || []).forEach((file) => { if (file.thumbnail) thumbs[thumbnailKey(f.providerId, file.id)] = file.thumbnail; }); });
  return thumbs;
};

/** Drive and OneDrive files need the church's login; the Api answers with a link a browser can load (plus a header for Drive). */
export const getPlayableUrl = async (providerId: string, fileId: string, ministryId?: string): Promise<{ url: string; headers?: Record<string, string> } | null> => {
  const result = await ApiHelper.post("/providerProxy/getPlayableUrl", { providerId, fileId, ministryId }, "DoingApi");
  return result?.url ? result : null;
};

const pathSegments = (path?: string | null) => (path || "").split("/").filter(Boolean);

export const folderTitleKey = (providerId: string, path: string) => ["providerFolderTitle", providerId, "/" + pathSegments(path).join("/")];

/** A stored folder path ends in an id for some providers (Lessons.church); find its title by browsing the parent, as the Api does for the TV. */
export const lookupFolderTitle = async (providerId: string, path: string): Promise<string | null> => {
  const segments = pathSegments(path);
  if (!providerId || !segments.length || providerId === "freeshow") return null;
  const parentPath = segments.length > 1 ? "/" + segments.slice(0, -1).join("/") : "";
  const normalized = "/" + segments.join("/");
  try {
    const items = await browseProvider(providerId, parentPath);
    const folder = items.find((i) => i.type === "folder" && "/" + pathSegments(i.path).join("/") === normalized);
    return folder?.title || null;
  } catch {
    return null;
  }
};

/** Folder titles for the provider-folder entries, keyed by folderTitleMapKey. Missing while loading or when the lookup fails. */
export const useFolderTitles = (entries: { targetType?: string; providerId?: string | null; providerPath?: string | null }[], providers: ProviderInfo[]) => {
  const folders = useMemo(() => {
    const seen = new Map<string, { providerId: string; path: string }>();
    entries.forEach((e) => {
      if (e.targetType !== "providerFolder" || !e.providerId || !e.providerPath) return;
      const provider = providers.find((p) => p.id === e.providerId);
      if (provider && isLanProvider(provider)) return;
      seen.set(folderTitleMapKey(e.providerId, e.providerPath), { providerId: e.providerId, path: e.providerPath });
    });
    return [...seen.entries()];
  }, [entries, providers]);
  const results = useQueries({ queries: folders.map(([, f]) => ({ queryKey: folderTitleKey(f.providerId, f.path), queryFn: () => lookupFolderTitle(f.providerId, f.path), staleTime: 60 * 60 * 1000 })) });
  const titles: Record<string, string> = {};
  folders.forEach(([key], i) => { const t = results[i]?.data; if (t) titles[key] = t; });
  return titles;
};

export interface Crumb { title: string; path: string; leaf?: boolean }

export const useBrowser = () => {
  const [providerId, setProviderId] = useState("");
  const [crumbs, setCrumbs] = useState<Crumb[]>([]);
  const [folders, setFolders] = useState<ContentFolder[]>([]);
  const [files, setFiles] = useState<ContentFile[]>([]);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async (pid: string, path: string, leaf = false) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      let items = await browseProvider(pid, path);
      if (leaf && items.length === 0) items = (await getProviderPlaylist(pid, path)).map((f) => ({ ...f, type: "file" as const }));
      if (mine !== seq.current) return;
      setFolders(items.filter((i): i is ContentFolder => i.type === "folder"));
      setFiles(items.filter((i): i is ContentFile => i.type === "file"));
    } catch {
      if (mine !== seq.current) return;
      setFolders([]);
      setFiles([]);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);

  const selectProvider = useCallback((pid: string) => {
    setProviderId(pid);
    setCrumbs([]);
    setFolders([]);
    setFiles([]);
    if (pid) load(pid, "");
  }, [load]);

  const openFolder = useCallback((folder: ContentFolder) => {
    setCrumbs((c) => [...c, { title: folder.title, path: folder.path, leaf: !!folder.isLeaf }]);
    load(providerId, folder.path, !!folder.isLeaf);
  }, [load, providerId]);

  const goTo = useCallback((index: number) => {
    const next = index < 0 ? [] : crumbs.slice(0, index + 1);
    setCrumbs(next);
    const last = next[next.length - 1];
    load(providerId, last?.path || "", !!last?.leaf);
  }, [crumbs, load, providerId]);

  const currentPath = crumbs.length ? crumbs[crumbs.length - 1].path : "";

  return { providerId, selectProvider, crumbs, folders, files, loading, openFolder, goTo, currentPath };
};
