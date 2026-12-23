import { navigateToPath, type InstructionItem, type Instructions } from "@churchapps/content-providers";
import { type MediaType } from "../helpers/interfaces";

export interface PlanItem {
  id?: string;
  itemType?: string;
  label?: string;
  link?: string;
  relatedId?: string;
  providerId?: string;
  providerPath?: string;
  providerContentPath?: string;
  children?: PlanItem[];
}

export interface SignageFile {
  name?: string;
  url: string;
  seconds?: number;
  loopVideo?: boolean;
  mediaType?: MediaType;
  providerId?: string;
  providerPath?: string;
  fileId?: string;
}

export interface SignageMessage { name: string; files: SignageFile[] }

const SECTION_TYPES = ["lessonSection", "section", "providerSection"];

const ACTION_TYPES = ["lessonAction", "action", "lessonAddOn", "addon"];
const LINK_TYPES = ["providerFile", "providerPresentation"];

// Items the public feed can have files for.
const inFeed = (i: PlanItem) => (LINK_TYPES.includes(i.itemType || "") ? !!i.link : ACTION_TYPES.includes(i.itemType || "") && !!i.relatedId);

const flatten = (items: PlanItem[]): PlanItem[] => items.flatMap((i) => [i, ...flatten(i.children || [])]);

/** Files for the plan items that point into a provider's lesson and carry no link of their own (customized plans). */
export const providerItems = async (tree: PlanItem[], getInstructions: (providerId: string, path: string) => Promise<Instructions | null>): Promise<Map<PlanItem, SignageFile[]>> => {
  const result = new Map<PlanItem, SignageFile[]>();
  const lessons = new Map<string, Promise<Instructions | null>>();
  const linked = flatten(tree).filter((i) => !i.link && i.providerId && i.providerPath && i.providerContentPath && i.providerId !== "lessonschurch" && i.providerId !== "freeshow");
  await Promise.all(linked.map(async (item) => {
    const providerId = item.providerId || "";
    const providerPath = item.providerPath || "";
    const key = providerId + "|" + providerPath;
    if (!lessons.has(key)) lessons.set(key, getInstructions(providerId, providerPath));
    const instructions = await lessons.get(key);
    const node = instructions ? navigateToPath(instructions, item.providerContentPath || "") : null;
    const files: SignageFile[] = [];
    const walk = (n: InstructionItem) => {
      if (n.downloadUrl && (n.itemType === "file" || !n.children?.length)) files.push({ name: n.label, url: n.downloadUrl, seconds: n.seconds, mediaType: n.mediaType, providerId, providerPath, fileId: n.id || n.relatedId });
      (n.children || []).forEach(walk);
    };
    if (node) walk(node);
    if (files.length > 0) result.set(item, files);
  }));
  return result;
};

/** Puts the provider files back among the feed's own messages, in plan order (the walk SignageFeedHelper does in the Api). */
export const mergePlanMessages = (tree: PlanItem[], files: Map<PlanItem, SignageFile[]>, feed: SignageMessage[]): SignageMessage[] => {
  const result: SignageMessage[] = [];
  let next = 0;
  // The feed holds one message per section or item that has files, in the same order, so the next one belongs here if the name matches.
  const fromFeed = (name: string) => (feed[next]?.name === name ? feed[next++].files : []);
  const add = (name: string, found: SignageFile[]) => { if (found.length > 0) result.push({ name, files: found }); return found.length > 0; };

  const section = (item: PlanItem, name: string) => {
    const children = item.children || [];
    if (children.length === 0) return add(name, files.get(item) || (item.relatedId ? fromFeed(name) : []));
    const others = children.filter((c) => !files.has(c) && inFeed(c));
    const rest = others.length > 0 ? [...fromFeed(name)] : [];
    const links = others.map((c) => c.link).filter(Boolean);
    return add(name, children.flatMap((c) => {
      const own = files.get(c);
      if (own) return own;
      if (!others.includes(c)) return [];
      // The feed doesn't say which lesson action a file came from, so they all go where the first one is.
      const mine = c.link ? rest.filter((f) => f.url === c.link).slice(0, 1) : rest.filter((f) => !links.includes(f.url));
      mine.forEach((f) => rest.splice(rest.indexOf(f), 1));
      return mine;
    }));
  };

  const walk = (items: PlanItem[]) => {
    for (const item of items) {
      if (SECTION_TYPES.includes(item.itemType || "")) section(item, item.label || "Section");
      else {
        const own = files.get(item);
        const name = item.label || "Item";
        const found = own || (inFeed(item) ? fromFeed(name) : []);
        if (!add(name, found)) walk(item.children || []);
      }
    }
  };
  walk(tree);
  return result;
};
