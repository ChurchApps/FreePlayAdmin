import React from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Box, Stack, Typography } from "@mui/material";
import { Add as AddIcon, GridView as GridIcon, MailOutline as MailIcon, TableRowsOutlined as TableIcon } from "@mui/icons-material";
import { Locale, UserHelper } from "@churchapps/apphelper";
import { CountChip, EmptyState, FilterChip, HeaderPrimaryButton, HeaderSecondaryButton, PageContainer, PageHeader, ResultsBar, SearchField, Surface, ViewToggle } from "../components/ui";
import { usePageTitle } from "../components/PageTitle";
import { isOnline, isReadyForSunday, isScheduled, needsAttention, nowPlayingTitle, usePlaylists, useScheduleEntries, useScreenGroups, useScreens, type Screen } from "../helpers";
import { useProviders } from "../providers/useProviders";
import { GetStarted, type GetStartedStep } from "./components/GetStarted";
import { PairScreenForm } from "./components/PairScreenForm";
import { ReadinessEmailSheet } from "./components/ReadinessEmailSheet";
import { ScreenEditSheet, screenGroupId } from "./components/ScreenEditSheet";
import { ScreenTable } from "./components/ScreenTable";
import { fill, plural } from "../i18n";

type Filter = "all" | "scheduled" | "manual" | "attention" | string;

const VIEW_KEY = "freeplay.screens.view";

export const ScreensPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  usePageTitle("");

  const screens = useScreens().data || [];
  const groups = useScreenGroups().data || [];
  const playlists = usePlaylists().data || [];
  const entries = useScheduleEntries().data || [];
  const { browsable, linked } = useProviders();

  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState<Filter>("all");
  const [pairing, setPairing] = React.useState(searchParams.get("pair") === "1");
  const [pairCode, setPairCode] = React.useState(searchParams.get("code") || "");
  const [pairCalendar, setPairCalendar] = React.useState(searchParams.get("calendar") || "");
  const [emailOpen, setEmailOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Screen | null>(null);
  const [view, setView] = React.useState<"table" | "grid">(() => {
    try { return localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "table"; } catch { return "table"; }
  });

  const openPair = React.useCallback(() => {
    setPairing(true);
    setTimeout(() => document.getElementById("pairScreenForm")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }, []);

  React.useEffect(() => {
    if (searchParams.get("pair") === "1") {
      openPair();
      if (searchParams.get("code")) setPairCode(searchParams.get("code") || "");
      if (searchParams.get("calendar")) setPairCalendar(searchParams.get("calendar") || "");
      const next = new URLSearchParams(searchParams);
      next.delete("pair");
      next.delete("code");
      next.delete("calendar");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams]);

  const changeView = (next: "table" | "grid") => {
    setView(next);
    try { localStorage.setItem(VIEW_KEY, next); } catch { /* storage unavailable */ }
  };

  const groupName = React.useCallback((s: Screen) => (isScheduled(s) ? s.screenGroupName || groups.find((g) => g.id === screenGroupId(s))?.name || "—" : "—"), [groups]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return screens.filter((s) => {
      if (q && !((s.label || "") + " " + groupName(s) + " " + nowPlayingTitle(s)).toLowerCase().includes(q)) return false;
      if (filter === "scheduled") return isScheduled(s);
      if (filter === "manual") return !isScheduled(s);
      if (filter === "attention") return needsAttention(s);
      if (filter !== "all") return isScheduled(s) && screenGroupId(s) === filter;
      return true;
    });
  }, [screens, search, filter, groupName]);

  const scheduled = screens.filter(isScheduled);
  const churchName = UserHelper.currentUserChurch?.church?.name;
  const groupCount = groups.length;
  const subtitle = [plural(screens.length, Locale.label("screens.count.one"), Locale.label("screens.count.other")), plural(groupCount, Locale.label("calendars.count.one"), Locale.label("calendars.count.other")), churchName].filter(Boolean).join(" · ");

  const groupWithoutLoop = groups.find((g) => !g.defaultPlaylistId);
  const calendarDone = entries.length > 0 || (groups.length > 0 && !groupWithoutLoop);
  const steps: GetStartedStep[] = [
    {
      title: Locale.label("getStarted.provider"),
      done: linked.length > 0,
      detail: linked.length
        ? plural(linked.length, Locale.label("getStarted.providerDone.one"), Locale.label("getStarted.providerDone.other"), { ready: browsable.length })
        : fill(Locale.label("getStarted.providerHelp"), { count: browsable.length }),
      verb: { label: Locale.label("getStarted.openProviders"), to: "/providers" }
    },
    { title: Locale.label("getStarted.playlist"), done: playlists.length > 0, detail: playlists.length ? plural(playlists.length, Locale.label("playlists.count.one"), Locale.label("playlists.count.other")) : Locale.label("getStarted.playlistHelp"), verb: { label: Locale.label("playlists.add"), to: "/playlists?add=1" } },
    {
      title: Locale.label("getStarted.calendar"),
      done: calendarDone,
      detail: entries.length > 0
        ? plural(entries.length, Locale.label("getStarted.events.one"), Locale.label("getStarted.events.other")) + (groupWithoutLoop ? " · " + fill(Locale.label("getStarted.noLoop"), { name: groupWithoutLoop.name }) : "")
        : groupWithoutLoop ? fill(Locale.label("getStarted.noLoopYet"), { name: groupWithoutLoop.name }) : Locale.label("getStarted.calendarHelp"),
      verb: { label: Locale.label("getStarted.openCalendars"), to: groups.length ? "/calendars" : "/calendars?new=1" }
    },
    { title: Locale.label("pair.pairAScreen"), done: screens.length > 0, detail: Locale.label("getStarted.pairHelp"), verb: { label: Locale.label("pair.title"), onClick: openPair } }
  ];

  if (searchParams.get("view") === "groups") return <Navigate to="/calendars" replace />;

  const filterOptions: { value: Filter; label: string }[] = [
    { value: "all", label: Locale.label("screens.all") },
    { value: "scheduled", label: Locale.label("screens.scheduled") },
    { value: "manual", label: Locale.label("screens.manual") },
    { value: "attention", label: Locale.label("screens.needsAttention") },
    ...groups.map((g) => ({ value: g.id || "", label: g.name || "" }))
  ];

  return (
    <>
      <PageHeader
        title={Locale.label("sections.screens")}
        subtitle={subtitle}
        statistics={[
          { value: screens.filter(isOnline).length, label: Locale.label("screens.onlineNow") },
          { value: fill(Locale.label("screens.readyOf"), { ready: scheduled.filter(isReadyForSunday).length, total: scheduled.length }), label: Locale.label("screens.readyForSunday") },
          { value: screens.filter(needsAttention).length, label: Locale.label("screens.needsAttention") }
        ]}>
        <HeaderSecondaryButton startIcon={<MailIcon />} onClick={() => setEmailOpen(true)} data-testid="readiness-email-button">{Locale.label("readiness.title")}</HeaderSecondaryButton>
        <HeaderPrimaryButton startIcon={<AddIcon />} onClick={openPair} data-testid="pair-screen-button">{Locale.label("pair.title")}</HeaderPrimaryButton>
      </PageHeader>
      <PageContainer>
        <Surface>
          <Stack spacing={3}>
            <GetStarted steps={steps} />
            <SearchField value={search} onChange={setSearch} placeholder={Locale.label("screens.search")} data-testid="screens-search" />
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
              {filterOptions.map((o) => <FilterChip key={o.value} selected={filter === o.value} onClick={() => setFilter(o.value)}>{o.label}</FilterChip>)}
            </Stack>
            <Box>
              <ResultsBar end={<ViewToggle value={view} onChange={changeView} options={[{ value: "table", label: Locale.label("screens.table"), icon: <TableIcon /> }, { value: "grid", label: Locale.label("screens.grid"), icon: <GridIcon /> }]} />}>
                <CountChip count={filtered.length} />
                <Typography variant="body2" color="text.secondary">{filtered.length === 1 ? Locale.label("screens.noun.one") : Locale.label("screens.noun.other")}</Typography>
              </ResultsBar>
              {filtered.length === 0
                ? <Box sx={{ pt: 2 }}><EmptyState variant="plain" title={screens.length ? Locale.label("screens.noMatch") : Locale.label("screens.empty")} description={screens.length ? undefined : Locale.label("screens.emptyHelp")} /></Box>
                : <ScreenTable screens={filtered} groupName={groupName} onEdit={setEditing} view={view} />}
            </Box>
            {pairing && (
              <Box sx={{ borderTop: 1, borderColor: "divider", pt: 3 }}>
                <PairScreenForm groups={groups} initialCode={pairCode} initialCalendarId={pairCalendar} onDone={() => setPairing(false)} />
              </Box>
            )}
          </Stack>
        </Surface>
      </PageContainer>
      <ReadinessEmailSheet open={emailOpen} onClose={() => setEmailOpen(false)} />
      <ScreenEditSheet screen={editing} groups={groups} onClose={() => setEditing(null)} />
    </>
  );
};
