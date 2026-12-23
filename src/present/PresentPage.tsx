import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  describeTarget, expandEntries, formatWallDay, formatWallTime, keys, nowWall, occurrenceKey, occurrenceToPresent, useChurchTimeZone, useGroupEntries, useMinistries, usePlanTypes, usePlaylists, useScreenGroups, useScreens,
  wallDateKey, type Occurrence, type Playlist, type PlaylistItem
} from "../helpers";
import { useFolderTitles, useProviders } from "../providers/useProviders";
import { screenGroupId } from "../screens/components/ScreenEditSheet";
import { Player } from "./Player";
import { resolveTarget } from "./resolve";

const useExit = () => {
  const navigate = useNavigate();
  return React.useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (window.history.length > 1) navigate(-1);
    else navigate("/screens");
  }, [navigate]);
};

export const PresentPlaylistPage: React.FC = () => {
  const { id = "" } = useParams();
  const onExit = useExit();
  const playlist = useQuery<Playlist>({ queryKey: keys.playlist(id), enabled: !!id });
  return (
    <Player
      name={playlist.data?.name || "Playlist"}
      items={playlist.data?.items || []}
      segmentKey={id}
      message={playlist.isFetching ? "Loading…" : "This playlist is empty."}
      onExit={onExit}
    />
  );
};

const HOUR = 3600000;
const RETRY_MS = 30000;

export const PresentScreenPage: React.FC = () => {
  const { deviceId = "" } = useParams();
  const onExit = useExit();
  const tz = useChurchTimeZone();
  const screensQuery = useScreens();
  const screen = (screensQuery.data || []).find((s) => s.deviceId === deviceId);
  const groupId = screen ? screenGroupId(screen) : "";
  const group = (useScreenGroups().data || []).find((g) => g.id === groupId);
  const entries = useGroupEntries(groupId || undefined).data || [];
  const playlists = usePlaylists().data || [];
  const planTypesQuery = usePlanTypes();
  const planTypes = planTypesQuery.data || [];
  const ministries = useMinistries().data || [];
  const { all: providers } = useProviders();

  const [at, setAt] = React.useState(() => new Date());
  const now = nowWall(tz, at);
  const [resolved, setResolved] = React.useState<{ key: string; name: string; items: PlaylistItem[]; failed?: boolean } | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  // The event on screen, with the zone it was picked in: until the church's zone loads, the pick can be wrong.
  const [onScreen, setOnScreen] = React.useState<{ occurrence: Occurrence; tz: string } | null>(null);
  const [doneKey, setDoneKey] = React.useState("");

  React.useEffect(() => {
    const t = setInterval(() => setAt(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const hourKey = wallDateKey(now) + now.getUTCHours();
  const occurrences = React.useMemo(() => expandEntries(entries, new Date(now.getTime() - 24 * HOUR), new Date(now.getTime() + 48 * HOUR)), [entries, hourKey]);
  const kept = onScreen?.tz === tz ? onScreen.occurrence : null;
  const active = occurrenceToPresent(occurrences, now, kept, !!kept && occurrenceKey(kept) === doneKey);
  const segmentKey = active ? occurrenceKey(active) : "fallback";
  const next = occurrences.find((o) => o.start > now && o !== active);

  // Only reload when what the event plays from changes, so an unrelated edit doesn't restart the lesson.
  const content = active?.entry.targetType === "playlist" ? playlists : active?.entry.targetType === "planType" ? planTypes.find((p) => p.id === active.entry.targetId)?.ministryId : null;

  // The plan's ministry decides whose provider login is used.
  const waiting = active?.entry.targetType === "planType" && !planTypesQuery.isFetched;

  React.useEffect(() => {
    if (!active || waiting) return;
    let cancelled = false;
    resolveTarget(active.entry, playlists, planTypes)
      .then((r) => { if (!cancelled) setResolved({ key: segmentKey, ...r }); })
      .catch(() => { if (!cancelled) setResolved({ key: segmentKey, name: "Unavailable", items: [], failed: true }); });
    return () => { cancelled = true; };
  }, [segmentKey, content, waiting, attempt]);

  const ready = !!active && resolved?.key === segmentKey;
  const playing = ready && resolved.items.length > 0;

  React.useEffect(() => { setOnScreen(playing && active ? { occurrence: active, tz } : null); }, [playing, segmentKey, tz]);

  // An outage or a plan that isn't filled in yet: keep looking instead of staying blank for the whole event.
  React.useEffect(() => {
    if (!ready || playing) return;
    const t = setTimeout(() => setAttempt((a) => a + 1), RETRY_MS);
    return () => clearTimeout(t);
  }, [ready, playing, attempt, resolved]);

  const onDone = React.useCallback((done: boolean) => setDoneKey(done ? segmentKey : ""), [segmentKey]);

  const fallback = playlists.find((p) => p.id === group?.defaultPlaylistId);
  const folderTitles = useFolderTitles(entries, providers);
  const ctx = { playlists, planTypes, ministries, providers, folderTitles };
  const label = screen?.label || "this screen";
  const subtitle = `Following ${label}'s calendar` + (next ? ` · next: ${describeTarget(next.entry, ctx)} at ${formatWallTime(next.start)} ${formatWallDay(next.start)}` : "");

  if (!screen) {
    return <Player name="FreePlay" items={[]} segmentKey="none" message={screensQuery.isFetching ? "Loading…" : "That screen isn't paired to this church."} onExit={onExit} />;
  }

  if (active) {
    return (
      <Player
        name={ready && !resolved.failed ? resolved.name : describeTarget(active.entry, ctx)}
        items={ready ? resolved.items : []}
        endBehavior={active.entry.endBehavior}
        fallbackName={fallback?.name}
        fallbackItems={fallback?.items || []}
        segmentKey={segmentKey + (ready ? ":ready" : "")}
        subtitle={subtitle}
        message={!ready ? "Loading…" : resolved.failed ? "Can't connect to load this event. Trying again…" : "Nothing to play for this schedule."}
        onDone={onDone}
        onExit={onExit}
      />
    );
  }

  return (
    <Player
      name={fallback?.name || group?.name || "FreePlay"}
      items={fallback?.items || []}
      segmentKey="fallback"
      subtitle={subtitle}
      message={group ? "Nothing scheduled and no default loop." : "This screen isn't paired to a calendar."}
      onExit={onExit}
    />
  );
};
