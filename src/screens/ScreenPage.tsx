import React from "react";
import { Link as RouterLink, useNavigate, useParams } from "react-router-dom";
import { Alert, Box, Button, Menu, MenuItem, Snackbar, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { Edit as EditIcon, ExpandMore as ExpandIcon, PlayArrow as PlayIcon, Sync as SyncIcon, Tv as TvIcon } from "@mui/icons-material";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { ConfirmDialog, PageContainer, Pill, RecordHeading, RecordLayout, StatusBadge, TextAction, tableScrollSx } from "../components/ui";
import { usePageTitle } from "../components/PageTitle";
import {
  activeOccurrence, describeTarget, expandEntries, formatBytes, formatLongDate, formatWallDay, formatWallTime, invalidate, isOnline, isScheduled, keys, missingCount, missingLabel, nowPlayingTitle, nowWall,
  parseDeviceInfo, relativeAgo, staleCount, staleLabel, targetKind, useChurchTimeZone, useGroupEntries, useMinistries, usePlanTypes, usePlaylists, useScreenGroups, useScreens, type Screen
} from "../helpers";
import { useFolderTitles, useProviders } from "../providers/useProviders";
import { ModeBadge } from "./components/ScreenTable";
import { ScreenEditSheet, screenGroupId } from "./components/ScreenEditSheet";
import { unpairScreen } from "./components/pairing";
import { dateLocale, fill, plural } from "../i18n";

const KeyValue: React.FC<{ k: string; children: React.ReactNode }> = ({ k, children }) => (
  <Box>
    <Typography variant="caption" color="text.secondary">{k}</Typography>
    <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{children}</Typography>
  </Box>
);

const statusLine = (screen: Screen) => {
  const ago = relativeAgo(screen.lastActiveDate);
  const seen = fill(Locale.label("screens.lastSeenAgo"), { ago: ago.charAt(0).toLowerCase() + ago.slice(1) });
  if (!isOnline(screen)) return <StatusBadge tone="danger" variant="dot">{Locale.label("screens.offline") + " · " + seen}</StatusBadge>;
  if (missingCount(screen) > 0) return <StatusBadge tone="warning" variant="dot">{missingLabel(screen) + " · " + seen}</StatusBadge>;
  if (staleCount(screen) > 0) return <StatusBadge tone="warning" variant="dot">{staleLabel(screen) + " · " + seen}</StatusBadge>;
  return <StatusBadge tone="success" variant="dot">{Locale.label("screens.online") + " · " + seen}</StatusBadge>;
};

export const ScreenPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const screensQuery = useScreens();
  const screen = (screensQuery.data || []).find((s) => s.id === id);
  usePageTitle(screen?.label || Locale.label("screens.screen"));

  const groups = useScreenGroups().data || [];
  const playlists = usePlaylists().data || [];
  const planTypes = usePlanTypes().data || [];
  const ministries = useMinistries().data || [];
  const { all: providers } = useProviders();
  const groupId = screen ? screenGroupId(screen) : "";
  const group = groups.find((g) => g.id === groupId);
  const entries = useGroupEntries(isScheduled(screen || {}) ? groupId : undefined).data || [];

  const [editing, setEditing] = React.useState(false);
  const [menuAnchor, setMenuAnchor] = React.useState<HTMLElement | null>(null);
  const [confirmUnpair, setConfirmUnpair] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);
  const [toast, setToast] = React.useState("");

  const tz = useChurchTimeZone();
  const folderTitles = useFolderTitles(entries, providers);
  const ctx = { playlists, planTypes, ministries, providers, folderTitles };

  const timeline = React.useMemo(() => {
    const now = nowWall(tz);
    const occurrences = expandEntries(entries, now, new Date(now.getTime() + 7 * 86400000));
    return { now, active: activeOccurrence(occurrences, now), upcoming: occurrences.filter((o) => o.start > now).slice(0, 6) };
  }, [entries, tz]);

  if (!screen) {
    return (
      <PageContainer>
        <Typography color="text.secondary">{screensQuery.isFetching ? Locale.label("common.loading") : Locale.label("screens.notFound")}</Typography>
        <TextAction component={RouterLink} to="/screens">{"← " + Locale.label("screens.back")}</TextAction>
      </PageContainer>
    );
  }

  const info = parseDeviceInfo(screen);
  const defaultLoop = playlists.find((p) => p.id === group?.defaultPlaylistId);
  const missingList = Array.isArray(screen.status?.missing) ? screen.status.missing : [];
  const recent = screen.status?.recent || [];
  const nowPlaying = screen.status?.nowPlaying;
  const nowThumb = typeof nowPlaying === "object" ? nowPlaying?.thumbnail : undefined;
  const status = screen.status;

  const handleUnpair = async () => {
    setConfirmUnpair(false);
    if (!screen.id) return;
    await unpairScreen(screen.id);
    await invalidate(keys.screens);
    navigate("/screens");
  };

  const handleSync = async () => {
    if (!screen.id || syncing) return;
    setSyncing(true);
    try {
      await ApiHelper.post("/screens/sync", { screenId: screen.id }, "DoingApi");
      await invalidate(keys.screens);
      setToast(Locale.label("screens.syncRequested"));
    } catch {
      setToast(Locale.label("screens.syncFailed"));
    } finally {
      setSyncing(false);
    }
  };


  const nowLabel = timeline.active ? describeTarget(timeline.active.entry, ctx) : defaultLoop?.name || Locale.label("screens.nothingPlaying");
  const nowDetail = timeline.active
    ? targetKind(timeline.active.entry.targetType) + " · " + fill(Locale.label("screens.until"), { time: `${formatWallTime(timeline.active.end)} ${formatWallDay(timeline.active.end)}` })
    : defaultLoop ? Locale.label("calendars.defaultLoop") + (timeline.upcoming[0] ? " · " + fill(Locale.label("screens.loopingUntil"), { time: `${formatWallTime(timeline.upcoming[0].start)} ${formatWallDay(timeline.upcoming[0].start)}` }) : "") : Locale.label("screens.noLoop");

  const identity = (
    <Stack spacing={1.5}>
      <Box sx={{ width: 88, height: 88, borderRadius: "var(--b1-radius-avatar)", bgcolor: "var(--b1-chip)", color: "var(--b1-on-chip)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <TvIcon sx={{ fontSize: 44 }} />
      </Box>
      <Box>
        <Typography variant="h1" sx={{ overflowWrap: "anywhere" }}>{screen.label || Locale.label("screens.unnamed")}</Typography>
        <Typography variant="body2" color="text.secondary">{[info.model || info.platform, screen.status?.appVersion && "FreePlay " + screen.status.appVersion].filter(Boolean).join(" · ")}</Typography>
      </Box>
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
        {group && isScheduled(screen) && <TextAction small component={RouterLink} to={"/calendars?calendar=" + group.id}><Pill tone="primary">{fill(Locale.label("screens.calendarName"), { name: group.name })}</Pill></TextAction>}
        <Pill>{isScheduled(screen) ? Locale.label("screens.scheduled") : Locale.label("screens.manual")}</Pill>
      </Stack>
      <Box>{statusLine(screen)}</Box>
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ pt: 1 }}>
        {isScheduled(screen) && <Button variant="contained" startIcon={<PlayIcon />} component={RouterLink} to={"/present/screen/" + screen.deviceId} data-testid="present-screen">{Locale.label("screens.presentInBrowser")}</Button>}
        {isScheduled(screen) && <Button variant="outlined" startIcon={<SyncIcon />} onClick={handleSync} disabled={syncing} data-testid="sync-screen">{syncing ? Locale.label("screens.requesting") : Locale.label("screens.syncNow")}</Button>}
        <Button variant="outlined" startIcon={<EditIcon />} onClick={() => setEditing(true)} data-testid="edit-screen">{Locale.label("common.edit")}</Button>
        <Button variant="outlined" endIcon={<ExpandIcon />} onClick={(e) => setMenuAnchor(e.currentTarget)} data-testid="screen-more">{Locale.label("common.more")}</Button>
      </Stack>
      <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
        <MenuItem onClick={() => { setMenuAnchor(null); setConfirmUnpair(true); }}>{Locale.label("screens.unpair")}</MenuItem>
      </Menu>
      <Box sx={{ pt: 2, mt: 1, borderTop: 1, borderColor: "divider" }}>
        <KeyValue k={Locale.label("screens.paired")}>{formatLongDate(screen.registrationDate) || "—"}</KeyValue>
      </Box>
    </Stack>
  );

  return (
    <PageContainer>
      <Box sx={{ mb: 2, typography: "body2", color: "text.secondary" }}>
        <TextAction small component={RouterLink} to="/screens">{Locale.label("sections.screens")}</TextAction> › {screen.label || Locale.label("screens.unnamed")}
      </Box>
      <RecordLayout identity={identity}>
        {isScheduled(screen) ? (
          <Box component="section">
            <RecordHeading label={Locale.label("screens.nowAndNext")}><TextAction small component={RouterLink} to={"/calendars?calendar=" + groupId}>{fill(Locale.label("screens.openCalendar"), { name: group?.name })}</TextAction></RecordHeading>
            <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
              <Box sx={{ width: 160, height: 90, borderRadius: "var(--b1-radius-control)", bgcolor: "var(--b1-wash)", flexShrink: 0, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }} data-testid="now-playing-thumb">
                {nowThumb ? <Box component="img" src={nowThumb} alt="" sx={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <TvIcon sx={{ fontSize: 40, color: "text.secondary" }} />}
              </Box>
              <Box>
                <Typography sx={{ fontWeight: 600 }}>{nowPlayingTitle(screen) || nowLabel}</Typography>
                <Typography variant="body2" color="text.secondary">{nowDetail}</Typography>
              </Box>
            </Stack>
            {timeline.upcoming.length === 0
              ? <Typography variant="body2" color="text.secondary">{Locale.label("screens.nothingElse")}</Typography>
              : (
                <Stack spacing={1}>
                  {timeline.upcoming.map((o) => (
                    <Stack key={(o.entry.id || "") + o.start.getTime()} direction="row" spacing={2} alignItems="center">
                      <Typography variant="body2" sx={{ fontWeight: 600, minWidth: 110 }}>{formatWallDay(o.start)} {formatWallTime(o.start)}</Typography>
                      <Typography variant="body2" sx={{ flex: 1 }}>{describeTarget(o.entry, ctx)}</Typography>
                      <StatusBadge>{targetKind(o.entry.targetType)}</StatusBadge>
                    </Stack>
                  ))}
                </Stack>
              )}
          </Box>
        ) : (
          <Box component="section">
            <RecordHeading label={Locale.label("screens.manualMode")} />
            <Typography color="text.secondary">{Locale.label("screens.manualHelp") + " " + Locale.label("screens.manualSwitch")}</Typography>
          </Box>
        )}
        {isScheduled(screen) && (
          <Box component="section">
            <RecordHeading label={Locale.label("screens.downloads")}>
              {missingCount(screen) > 0
                ? <StatusBadge tone="warning" variant="dot">{missingLabel(screen)}</StatusBadge>
                : screen.status?.readyThrough && <StatusBadge tone="success" variant="dot">{fill(Locale.label("screens.readyThroughDate"), { date: formatLongDate(screen.status.readyThrough) })}</StatusBadge>}
            </RecordHeading>
            {staleCount(screen) > 0 && (
              <Alert severity="warning" sx={{ mb: 2 }} data-testid="screen-stale">
                {plural(staleCount(screen), Locale.label("screens.staleHelp.one"), Locale.label("screens.staleHelp.other"))}
                {screen.status?.stale?.some(Boolean) && " " + screen.status.stale.filter(Boolean).join(", ")}
              </Alert>
            )}
            {missingList.length > 0 ? (
              <Box sx={tableScrollSx}>
                <Table size="small">
                  <TableHead><TableRow><TableCell>{Locale.label("screens.file")}</TableCell><TableCell>{Locale.label("screens.status")}</TableCell></TableRow></TableHead>
                  <TableBody>
                    {missingList.map((m, i) => (
                      <TableRow key={i}>
                        <TableCell>{m}</TableCell>
                        <TableCell><StatusBadge tone="danger">{Locale.label("screens.fileMissing")}</StatusBadge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary">
                {screen.status ? (missingCount(screen) > 0 ? Locale.label("screens.failedUnknown") : Locale.label("screens.allDownloaded")) : Locale.label("screens.noReport")}
              </Typography>
            )}
          </Box>
        )}
        <Box component="section">
          <RecordHeading label={Locale.label("screens.device")} />
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
            <KeyValue k={Locale.label("screens.deviceId")}><code>{screen.deviceId}</code></KeyValue>
            <KeyValue k={Locale.label("screens.platform")}>{[info.platform, info.os].filter(Boolean).join(" ") || "—"}</KeyValue>
            <KeyValue k={Locale.label("screens.model")}>{info.model || "—"}</KeyValue>
            <KeyValue k={Locale.label("screens.appVersion")}>{screen.status?.appVersion || "—"}</KeyValue>
            <KeyValue k={Locale.label("screens.ipAddress")}>{screen.ipAddress || "—"}</KeyValue>
            <KeyValue k={Locale.label("screens.scheduleSync")}>{isScheduled(screen) ? Locale.label("screens.everyFive") + (screen.status?.manifestRev ? " · " + fill(Locale.label("screens.revision"), { id: String(screen.status.manifestRev).slice(0, 7) }) : "") : Locale.label("screens.manualMode")}</KeyValue>
            <KeyValue k={Locale.label("screens.storage")}>{status?.freeBytes === undefined ? "—" : [status.usedBytes !== undefined && fill(Locale.label("screens.used"), { size: formatBytes(status.usedBytes) }), fill(Locale.label("screens.free"), { size: formatBytes(status.freeBytes) })].filter(Boolean).join(" · ")}</KeyValue>
            <KeyValue k={Locale.label("screens.lastSeen")}>{relativeAgo(screen.lastActiveDate)}</KeyValue>
            <KeyValue k={Locale.label("screens.mode")}><ModeBadge screen={screen} /></KeyValue>
          </Box>
        </Box>
        {recent.length > 0 && (
          <Box component="section">
            <RecordHeading label={Locale.label("screens.recent")} />
            <Stack spacing={0.5}>
              {recent.slice(0, 10).map((r, i) => (
                <Typography key={i} variant="body2" color="text.secondary">
                  {typeof r === "string" ? r : [r.date && new Date(r.date).toLocaleString(dateLocale(), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }), r.message].filter(Boolean).join(" — ")}
                </Typography>
              ))}
            </Stack>
          </Box>
        )}
      </RecordLayout>
      <ScreenEditSheet screen={editing ? screen : null} groups={groups} onClose={() => setEditing(false)} />
      <ConfirmDialog open={confirmUnpair} destructive title={screen.label ? fill(Locale.label("screens.unpairTitle"), { name: screen.label }) : Locale.label("screens.unpairThis")} message={Locale.label("screens.unpairMessage")} confirmLabel={Locale.label("screens.unpair")} onConfirm={handleUnpair} onCancel={() => setConfirmUnpair(false)} />
      <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast("")} message={toast} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} />
    </PageContainer>
  );
};
