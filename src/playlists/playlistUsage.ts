import { ApiHelper, Locale } from "@churchapps/apphelper";
import { type Playlist, type ScheduleEntry, type ScreenGroup } from "../helpers";
import { fill, plural } from "../i18n";

export const playlistUsage = (playlist: Playlist, entries: ScheduleEntry[], groups: ScreenGroup[]) => {
  const schedules = entries.filter((e) => e.targetType === "playlist" && e.targetId === playlist.id).length;
  const loops = groups.filter((g) => g.defaultPlaylistId === playlist.id);
  return { schedules, loops };
};

export const usageLabel = (playlist: Playlist, entries: ScheduleEntry[], groups: ScreenGroup[]) => {
  const { schedules, loops } = playlistUsage(playlist, entries, groups);
  const parts: string[] = [];
  if (loops.length) parts.push(Locale.label("calendars.defaultLoop") + " · " + loops.map((g) => g.name).join(", "));
  if (schedules) parts.push(plural(schedules, Locale.label("playlists.events.one"), Locale.label("playlists.events.other")));
  return parts.join(" · ");
};

export const duplicatePlaylist = async (playlist: Playlist): Promise<Playlist | undefined> => {
  const saved: Playlist[] = await ApiHelper.post("/playlists", [{ name: fill(Locale.label("playlists.copyName"), { name: playlist.name || Locale.label("targets.playlist") }), items: playlist.items || [] }], "DoingApi");
  return saved?.[0];
};
