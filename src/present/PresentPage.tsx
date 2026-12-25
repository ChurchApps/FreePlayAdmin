import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Locale } from "@churchapps/apphelper";
import {
  describeTarget, expandEntries, formatWallDay, formatWallTime, keys, nowWall, occurrenceKey, occurrenceToPresent, useChurchTimeZone, useGroupEntries, useMinistries, usePlanTypes, usePlaylists, useScreenGroups, useScreens,
  wallDateKey, type Occurrence, type Playlist, type PlaylistItem
} from "../helpers";
import { useFolderTitles, useProviders } from "../providers/useProviders";
import { screenGroupId } from "../screens/components/ScreenEditSheet";
import { Player } from "./Player";
import { resolveTarget } from "./resolve";
import { fill } from "../i18n";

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
      name={playlist.data?.name || Locale.label("targets.playlist")}
      items={playlist.data?.items || []}
      segmentKey={id}
      message={playlist.isFetching ? Locale.label("common.loading") : Locale.label("player.emptyPlaylist")}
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
      .catch(() => { if (!cancelled) setResolved({ key: segmentKey, name: Locale.label("player.unavailable"), items: [], failed: true }); });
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
  const following = screen?.label ? fill(Locale.label("player.following"), { screen: screen.label }) : Locale.label("player.followingThis");
  const subtitle = following + (next ? " · " + fill(Locale.label("player.nextEvent"), { title: describeTarget(next.entry, ctx), time: `${formatWallTime(next.start)} ${formatWallDay(next.start)}` }) : "");

  if (!screen) {
    return <Player name="FreePlay" items={[]} segmentKey="none" message={screensQuery.isFetching ? Locale.label("common.loading") : Locale.label("screens.notFound")} onExit={onExit} />;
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
        message={!ready ? Locale.label("common.loading") : resolved.failed ? Locale.label("player.cantConnect") : Locale.label("player.nothingForEvent")}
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
      message={group ? Locale.label("player.nothingScheduled") : Locale.label("player.noCalendar")}
      onExit={onExit}
    />
  );
};
