import React from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import { Box, Button, IconButton, Snackbar, Stack, Typography } from "@mui/material";
import { Add as AddIcon, ChevronLeft as PrevIcon, ChevronRight as NextIcon, Settings as SettingsIcon, Sync as SyncIcon } from "@mui/icons-material";
import { ApiHelper } from "@churchapps/apphelper";
import { EmptyState, HeaderPrimaryButton, PageContainer, PageHeader, PillTabs, Surface, TextAction, VerbRow } from "../components/ui";
import { usePageTitle } from "../components/PageTitle";
import {
  TARGET_COLORS, describeTarget, expandEntries, formatWallDate, invalidate, isScheduled, keys, nowWall, useChurchTimeZone, useGroupEntries, useMinistries, usePlanTypes, usePlaylists, useScreenGroups, useScreens,
  type ScheduleEntry, type ScreenGroup
} from "../helpers";
import { useFolderTitles, useProviders } from "../providers/useProviders";
import { screenGroupId } from "../screens/components/ScreenEditSheet";
import { CalendarSheet } from "./CalendarSheet";
import { ScheduleSheet } from "./ScheduleSheet";
import { WeekGrid, hatchSx } from "./WeekGrid";

const DAY_MS = 86400000;
const NEW_CALENDAR = "__new";

const mondayOf = (d: Date) => {
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start;
};

const Legend: React.FC<{ color?: string; hatch?: boolean; label: string }> = ({ color, hatch, label }) => (
  <Stack direction="row" spacing={0.75} alignItems="center">
    <Box sx={{ width: 14, height: 14, borderRadius: "3px", bgcolor: color, border: hatch ? 1 : 0, borderColor: "divider", ...(hatch ? hatchSx : {}) }} />
    <Typography variant="body2" color="text.secondary">{label}</Typography>
  </Stack>
);

export const CalendarPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tz = useChurchTimeZone();
  const groups = useScreenGroups().data || [];
  const screens = useScreens().data || [];
  const playlists = usePlaylists().data || [];
  const planTypes = usePlanTypes().data || [];
  const ministries = useMinistries().data || [];
  const { all: providers, browsable } = useProviders();

  const groupId = searchParams.get("calendar") || searchParams.get("group") || "";
  const today = React.useMemo(() => nowWall(tz), [tz]);
  const [weekStart, setWeekStart] = React.useState(() => mondayOf(nowWall(tz)));
  const [sheetEntry, setSheetEntry] = React.useState<ScheduleEntry | null>(null);
  const [sheetWeek, setSheetWeek] = React.useState<Date | undefined>();
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [sheetInitial, setSheetInitial] = React.useState<{ day: Date; minutes: number } | undefined>();
  const [editingCalendar, setEditingCalendar] = React.useState<ScreenGroup | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  const [toast, setToast] = React.useState("");

  const selectCalendar = React.useCallback((id: string) => {
    const next = new URLSearchParams(searchParams);
    next.delete("group");
    if (id) next.set("calendar", id); else next.delete("calendar");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  React.useEffect(() => { setWeekStart(mondayOf(nowWall(tz))); }, [tz]);

  React.useEffect(() => {
    if (!groups.length) return;
    if (!groupId || !groups.some((g) => g.id === groupId)) selectCalendar(groups[0].id || "");
  }, [groups, groupId]);

  const group = groups.find((g) => g.id === groupId);
  usePageTitle(group?.name);
  const entries = useGroupEntries(groupId || undefined).data || [];
  const defaultLoop = playlists.find((p) => p.id === group?.defaultPlaylistId);
  const folderTitles = useFolderTitles(entries, providers);
  const ctx = { playlists, planTypes, ministries, providers, folderTitles };
  const followers = (id?: string) => screens.filter((s) => isScheduled(s) && screenGroupId(s) === id);
  const groupScreens = followers(groupId);

  const occurrences = React.useMemo(() => expandEntries(entries, weekStart, new Date(weekStart.getTime() + 7 * DAY_MS)), [entries, weekStart]);

  const openAdd = React.useCallback((initial?: { day: Date; minutes: number }) => {
    setSheetInitial(initial);
    setSheetEntry(null);
    setSheetOpen(true);
  }, []);

  React.useEffect(() => {
    if (searchParams.get("add") === "1") {
      if (groups.length === 0) return;
      openAdd();
      const next = new URLSearchParams(searchParams);
      next.delete("add");
      setSearchParams(next, { replace: true });
    } else if (searchParams.get("new") === "1") {
      setEditingCalendar({});
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, groups.length]);

  const overlaps = React.useMemo(() => {
    if (!sheetEntry?.id) return false;
    const mine = occurrences.filter((o) => o.entry.id === sheetEntry.id);
    return occurrences.some((o) => o.entry.id !== sheetEntry.id && mine.some((m) => m.start < o.end && o.start < m.end));
  }, [sheetEntry, occurrences]);

  const syncCalendar = async () => {
    if (!group?.id || syncing) return;
    setSyncing(true);
    try {
      const res = await ApiHelper.post("/screens/sync", { screenGroupId: group.id }, "DoingApi") as { requested?: number };
      await invalidate(keys.screens);
      const count = res?.requested ?? 0;
      setToast(count > 0 ? `Sync requested for ${count} screen${count === 1 ? "" : "s"} — they'll pick up changes within 5 minutes.` : `No screens follow ${group.name} yet.`);
    } catch {
      setToast("Couldn't request a sync. Please try again.");
    } finally {
      setSyncing(false);
    }
  };

  const weekEnd = new Date(weekStart.getTime() + 6 * DAY_MS);

  const tabOptions = [
    ...groups.map((g) => ({ value: g.id || "", label: g.name || "Untitled", "data-testid": "calendar-tab-" + g.id })),
    { value: NEW_CALENDAR, label: <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}><AddIcon sx={{ fontSize: 18 }} />Add calendar</Box>, "data-testid": "add-calendar-tab" }
  ];

  return (
    <>
      <PageHeader title="Calendars" subtitle={"Each calendar is a weekly schedule. Screens paired to a calendar play what's on it. · Times in " + tz}>
        {group && <HeaderPrimaryButton startIcon={<AddIcon />} onClick={() => openAdd()} data-testid="add-schedule-button">Add event</HeaderPrimaryButton>}
      </PageHeader>
      <PageContainer>
        {groups.length === 0 ? (
          <EmptyState
            title="No calendars yet"
            description="A calendar is a weekly schedule, usually for one place like the Lobby. Add one, schedule what plays, then pair screens to it."
            action={<Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditingCalendar({})} data-testid="add-calendar-button">Add calendar</Button>}
          />
        ) : (
          <Stack spacing={3}>
            <PillTabs
              tabs
              value={groupId}
              onChange={(v) => (v === NEW_CALENDAR ? setEditingCalendar({}) : selectCalendar(v))}
              aria-label="Calendars"
              options={tabOptions}
            />
            <Surface disablePadding>
              <Stack direction={{ xs: "column", md: "row" }} spacing={{ xs: 1.5, md: 3 }} alignItems={{ md: "center" }} sx={{ px: 3, py: 2, borderBottom: 1, borderColor: "divider" }} data-testid="calendar-summary">
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="caption" color="text.secondary">Screens on this calendar</Typography>
                  {groupScreens.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      None yet ·{" "}
                      <TextAction small component={RouterLink} to={"/screens?pair=1&calendar=" + groupId}>Pair a screen</TextAction>
                    </Typography>
                  ) : (
                    <VerbRow>
                      {groupScreens.map((s) => <TextAction key={s.id} small component={RouterLink} to={"/screens/" + s.id}>{s.label || "Unnamed screen"}</TextAction>)}
                    </VerbRow>
                  )}
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="caption" color="text.secondary">Between events</Typography>
                  <Typography variant="body2" data-testid="default-loop-summary">
                    {defaultLoop ? "Plays " + defaultLoop.name : "Screens go dark"}
                    {" · "}
                    <TextAction small onClick={() => setEditingCalendar(group || null)} data-testid="default-loop-button">{defaultLoop ? "Change" : "Set a default loop"}</TextAction>
                  </Typography>
                </Box>
                <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
                  {groupScreens.length > 0 && <Button variant="outlined" size="small" startIcon={<SyncIcon />} onClick={syncCalendar} disabled={syncing} data-testid={"sync-calendar-" + groupId}>{syncing ? "Requesting…" : "Sync screens"}</Button>}
                  <Button variant="outlined" size="small" startIcon={<SettingsIcon />} onClick={() => setEditingCalendar(group || null)} data-testid="calendar-settings">Settings</Button>
                </Stack>
              </Stack>
              <Stack direction="row" spacing={2} alignItems="center" useFlexGap flexWrap="wrap" sx={{ px: 3, py: 2, borderBottom: 1, borderColor: "divider" }}>
                <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap">
                  {defaultLoop && <Legend hatch label={"Default loop · " + defaultLoop.name} />}
                  <Legend color={TARGET_COLORS.playlist} label="Playlist" />
                  <Legend color={TARGET_COLORS.planType} label="Service plan" />
                  <Legend color={TARGET_COLORS.providerFolder} label="Provider folder" />
                </Stack>
                <Box sx={{ flex: 1 }} />
                <IconButton size="small" aria-label="Previous week" onClick={() => setWeekStart(new Date(weekStart.getTime() - 7 * DAY_MS))}><PrevIcon /></IconButton>
                <Typography variant="body2" sx={{ fontWeight: 700 }} data-testid="week-label">
                  {weekStart.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })} – {formatWallDate(weekEnd)}
                </Typography>
                <IconButton size="small" aria-label="Next week" onClick={() => setWeekStart(new Date(weekStart.getTime() + 7 * DAY_MS))}><NextIcon /></IconButton>
                <TextAction small onClick={() => setWeekStart(mondayOf(nowWall(tz)))}>Today</TextAction>
              </Stack>
              <Box sx={{ p: { xs: 1, md: 2 } }}>
                {entries.length === 0 && (
                  <Typography variant="body2" color="text.secondary" sx={{ px: 1, pb: 1.5 }}>
                    Nothing scheduled yet. Click a time slot or Add event to choose what plays when.
                  </Typography>
                )}
                <WeekGrid
                  weekStart={weekStart}
                  today={today}
                  occurrences={occurrences}
                  hasDefaultLoop={!!defaultLoop}
                  describe={(e) => describeTarget(e, ctx)}
                  onSelect={(o) => { setSheetEntry(o.entry); setSheetWeek(o.start); setSheetOpen(true); }}
                  onEmptyClick={(day, minutes) => openAdd({ day, minutes })}
                />
              </Box>
            </Surface>
          </Stack>
        )}
      </PageContainer>
      {group && (
        <ScheduleSheet
          open={sheetOpen}
          entry={sheetEntry}
          occurrence={sheetWeek}
          initial={sheetInitial}
          screenGroupId={group.id || ""}
          calendarName={group.name || ""}
          today={today}
          playlists={playlists}
          planTypes={planTypes}
          ministries={ministries}
          providers={providers}
          browsable={browsable}
          overlaps={overlaps}
          onClose={() => setSheetOpen(false)}
        />
      )}
      <CalendarSheet
        calendar={editingCalendar}
        playlists={playlists}
        screenCount={followers(editingCalendar?.id).length}
        onClose={() => setEditingCalendar(null)}
        onSaved={(c) => { if (c.id) selectCalendar(c.id); }}
        onDeleted={() => selectCalendar("")}
      />
      <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast("")} message={toast} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} />
    </>
  );
};
