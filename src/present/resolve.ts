import { ApiHelper, Locale } from "@churchapps/apphelper";
import { type PlanTypeInterface, type PlaylistItem, type Playlist, type ScheduleEntry } from "../helpers";
import { folderTitleKey, getPlayableUrl, getProviderPlaylist, lookupFolderTitle } from "../providers/useProviders";
import { queryClient } from "../queryClient";
import { mergePlanMessages, providerItems, type PlanItem, type SignageFile, type SignageMessage } from "./planFeed";

const VIDEO_EXT = /\.(mp4|webm|mov|m4v|m3u8)(\?|#|$)/i;

export const guessMediaType = (url?: string): PlaylistItem["mediaType"] => (url && VIDEO_EXT.test(url) ? "video" : "image");

const fromFiles = (files: { id?: string; title?: string; name?: string; url?: string; mediaType?: PlaylistItem["mediaType"]; seconds?: number; loopVideo?: boolean; thumbnail?: string }[], providerId?: string, providerPath?: string): PlaylistItem[] => files
  .filter((f) => f.url)
  .map((f) => ({ id: f.id, title: f.title || f.name, url: f.url, mediaType: f.mediaType || guessMediaType(f.url), seconds: f.seconds, loopVideo: f.loopVideo, thumbnail: f.thumbnail, providerId, providerPath }));

// The signage feed is public, so it leaves out media that needs the church's provider login (GO Curriculum and the like).
// The TV gets that media through its own sign-in; look it up here with the user's.
const resolvePlanType = async (planTypeId: string, ministryId?: string): Promise<{ name: string; items: PlaylistItem[] }> => {
  // Play what loads; a failed lookup only matters when it leaves nothing to play.
  let error: unknown = null;
  const attempt = <T>(work: Promise<T>): Promise<T | null> => work.catch((e) => { error = e; return null; });
  const [feed, plan] = await Promise.all([
    attempt(ApiHelper.getAnonymous("/planFeed/signage/" + planTypeId, "DoingApi")),
    attempt(ApiHelper.get("/plans/public/current/" + planTypeId, "DoingApi"))
  ]);
  const name = feed?.planName || plan?.name || feed?.lessonName || Locale.label("targets.currentPlanName");
  let messages: SignageMessage[] = feed?.messages || [];
  let lesson: PlaylistItem[] = [];
  if (plan?.id) {
    const tree: PlanItem[] = (await attempt(ApiHelper.get("/planItems/plan/" + plan.id, "DoingApi"))) || [];
    const files = await providerItems(tree, (providerId, path) => attempt(ApiHelper.post("/providerProxy/getInstructions", { providerId, path, ministryId }, "DoingApi")));
    if (files.size > 0) messages = mergePlanMessages(tree, files, messages);
    if (messages.length === 0 && plan.providerId && plan.providerPlanId && plan.providerId !== "lessonschurch") {
      lesson = fromFiles((await attempt(getProviderPlaylist(plan.providerId, plan.providerPlanId, ministryId))) || [], plan.providerId, plan.providerPlanId);
    }
  }
  const items = [...messages.flatMap((m) => m.files.flatMap((f: SignageFile) => fromFiles([{ ...f, id: f.fileId, name: f.name || m.name }], f.providerId, f.providerPath))), ...lesson];
  if (items.length === 0 && error) throw error;
  return { name, items: items.map((i) => (i.providerId ? { ...i, ministryId } : i)) };
};

export const resolveTarget = async (entry: ScheduleEntry, playlists: Playlist[], planTypes: PlanTypeInterface[]): Promise<{ name: string; items: PlaylistItem[] }> => {
  if (entry.targetType === "planType" && entry.targetId) return resolvePlanType(entry.targetId, planTypes.find((p) => p.id === entry.targetId)?.ministryId);
  if (entry.targetType === "providerFolder" && entry.providerId && entry.providerPath) {
    const { providerId, providerPath } = entry;
    const [files, title] = await Promise.all([
      getProviderPlaylist(providerId, providerPath),
      queryClient.fetchQuery({ queryKey: folderTitleKey(providerId, providerPath), queryFn: () => lookupFolderTitle(providerId, providerPath), staleTime: 60 * 60 * 1000 }).catch(() => null)
    ]);
    return { name: title || decodeURIComponent(providerPath.split("/").filter(Boolean).pop() || Locale.label("targets.providerFolder")), items: fromFiles(files, entry.providerId, entry.providerPath) };
  }
  const playlist = playlists.find((p) => p.id === entry.targetId);
  return { name: playlist?.name || Locale.label("targets.playlist"), items: playlist?.items || [] };
};

// Provider links can expire (Drive, OneDrive, Dropbox temp links); re-read the folder and match the file id.
export const refreshItemUrl = async (item: PlaylistItem): Promise<string | null> => {
  if (!item.providerId || !item.providerPath) return null;
  try {
    const files = await getProviderPlaylist(item.providerId, item.providerPath, item.ministryId);
    const match = files.find((f) => f.id === item.id) || files.find((f) => f.title === item.title);
    return match?.url && match.url !== item.url ? match.url : null;
  } catch {
    return null;
  }
};

const DIRECT_LINK_PROVIDERS = ["onedrive", "googledrive"];

/** Drive and OneDrive urls need a sign-in an <img>/<video> cannot send, so these items play from a link the Api resolves, as on the TV. */
export const needsPlayableUrl = (item?: PlaylistItem | null) => !!item?.id && DIRECT_LINK_PROVIDERS.includes(item.providerId || "");

/** A url the browser can play: OneDrive's pre-signed link, or the Drive file fetched with its header into an object url (caller revokes blob: urls). */
export const resolvePlayableSrc = async (item: PlaylistItem): Promise<string | null> => {
  try {
    const link = await getPlayableUrl(item.providerId || "", item.id || "", item.ministryId);
    if (!link) return null;
    if (!link.headers) return link.url;
    const res = await fetch(link.url, { headers: link.headers });
    if (!res.ok) return null;
    return URL.createObjectURL(await res.blob());
  } catch {
    return null;
  }
};
