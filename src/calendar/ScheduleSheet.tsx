import React from "react";
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormControlLabel, FormHelperText, FormLabel, InputLabel, ListSubheader, MenuItem, Radio, RadioGroup, Select, Stack, Switch, TextField,
  ToggleButton, ToggleButtonGroup, Typography
} from "@mui/material";
import { Warning as WarningIcon } from "@mui/icons-material";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { type GroupInterface } from "@churchapps/helpers";
import { type ProviderInfo } from "@churchapps/content-providers";
import { TextAction } from "../components/ui";
import {
  buildRule, folderLabel, folderTitleMapKey, formatWall, formatWallDate, invalidateSchedule, parseRule, parseWall, planTypeLabel, wallDateKey, wallTimeKey, withoutWeek,
  type EndBehavior, type PlanTypeInterface, type Playlist, type ScheduleEntry
} from "../helpers";
import { ProviderBrowseDialog } from "../providers/ProviderBrowser";
import { folderTitleKey, useFolderTitles } from "../providers/useProviders";
import { queryClient } from "../queryClient";
import { dateLocale, fill } from "../i18n";

// Sunday first; 2023-01-01 was a Sunday.
const dayNames = (weekday: "narrow" | "long") => Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2023, 0, 1 + i)).toLocaleDateString(dateLocale(), { weekday, timeZone: "UTC" }));
const FOLDER = "providerFolder";

interface Props {
  open: boolean;
  entry: ScheduleEntry | null;
  /** Start of the week's event that was clicked; a repeating entry is one record for every week. */
  occurrence?: Date;
  initial?: { day: Date; minutes: number };
  screenGroupId: string;
  calendarName: string;
  today: Date;
  playlists: Playlist[];
  planTypes: PlanTypeInterface[];
  ministries: GroupInterface[];
  providers: ProviderInfo[];
  browsable: ProviderInfo[];
  overlaps: boolean;
  onClose: () => void;
}

interface FormState {
  target: string;
  providerId: string;
  providerPath: string;
  days: number[];
  oneTime: boolean;
  date: string;
  startTime: string;
  endTime: string;
  endBehavior: EndBehavior;
  starts: string;
  endsOn: boolean;
  until: string;
}

const option = (title: string, detail?: string) => (
  <Box sx={{ py: 0.5 }}>
    <Typography sx={{ fontWeight: 600 }}>{title}</Typography>
    {detail && <Typography variant="body2" color="text.secondary">{detail}</Typography>}
  </Box>
);

const timeKey = (minutes: number) => {
  const m = ((minutes % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
};

const initialState = (entry: ScheduleEntry | null, today: Date, playlists: Playlist[], initial?: { day: Date; minutes: number }): FormState => {
  if (!entry?.id) {
    const day = initial?.day || today;
    const dayKey = wallDateKey(day);
    const startMinutes = initial ? initial.minutes : 9 * 60;
    return { target: playlists[0]?.id ? "playlist:" + playlists[0].id : "", providerId: "", providerPath: "", days: [day.getUTCDay()], oneTime: false, date: dayKey, startTime: timeKey(startMinutes), endTime: timeKey(startMinutes + 60), endBehavior: "loop", starts: dayKey, endsOn: false, until: "" };
  }
  const start = parseWall(entry.start) || today;
  const end = parseWall(entry.end) || start;
  const rule = parseRule(entry.recurrenceRule || undefined);
  const target = entry.targetType === FOLDER ? FOLDER : entry.targetType + ":" + (entry.targetId || "");
  return {
    target,
    providerId: entry.providerId || "",
    providerPath: entry.providerPath || "",
    days: rule?.days.length ? rule.days : [start.getUTCDay()],
    oneTime: !rule,
    date: wallDateKey(start),
    startTime: wallTimeKey(start),
    endTime: wallTimeKey(end),
    endBehavior: entry.endBehavior === "holdLast" ? "teacherPaced" : (entry.endBehavior || "loop"),
    starts: wallDateKey(start),
    endsOn: !!rule?.until,
    until: rule?.until || ""
  };
};

export const ScheduleSheet: React.FC<Props> = ({ open, entry, occurrence, initial, screenGroupId, calendarName, today, playlists, planTypes, ministries, providers, browsable, overlaps, onClose }) => {
  const [form, setForm] = React.useState<FormState>(() => initialState(entry, today, playlists, initial));
  const [browsing, setBrowsing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const [asking, setAsking] = React.useState<"save" | "delete" | null>(null);
  const dayLetters = React.useMemo(() => dayNames("narrow"), []);
  const dayLabels = React.useMemo(() => dayNames("long"), []);
  const repeats = !!entry?.id && !!entry.recurrenceRule && !!occurrence;

  React.useEffect(() => {
    if (!open) return;
    setForm(initialState(entry, today, playlists, initial));
    setError("");
    setAsking(null);
  }, [open, entry, initial]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const handleTarget = (value: string) => {
    if (value === FOLDER) {
      setBrowsing(true);
      return;
    }
    set("target", value);
  };

  const validate = () => {
    if (!form.target) return Locale.label("events.chooseTarget");
    if (form.target === FOLDER && !form.providerPath) return Locale.label("events.chooseFolderError");
    if (!form.oneTime && form.days.length === 0) return Locale.label("events.pickDay");
    if (!form.startTime || !form.endTime) return Locale.label("events.enterTimes");
    if (form.endTime === form.startTime) return Locale.label("events.sameTimes");
    if (!form.oneTime && form.endsOn && (!form.until || form.until < form.starts)) return Locale.label("events.endAfterStart");
    return "";
  };

  // A change to what plays or when can be for one week; a change to how it repeats is always for the whole event.
  const canChangeOneWeek = () => {
    if (!repeats) return false;
    const before = initialState(entry, today, playlists, initial);
    const changed = (fields: (keyof FormState)[]) => fields.some((k) => JSON.stringify(form[k]) !== JSON.stringify(before[k]));
    return changed(["target", "providerId", "providerPath", "startTime", "endTime", "endBehavior"]) && !changed(["days", "oneTime", "starts", "endsOn", "until"]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validate();
    if (problem) { setError(problem); return; }
    if (canChangeOneWeek()) setAsking("save"); else save(false);
  };

  const buildRecord = (day: string): ScheduleEntry => {
    const start = parseWall(`${day}T${form.startTime}:00`)!;
    const end = parseWall(`${day}T${form.endTime}:00`)!;
    if (end <= start) end.setUTCDate(end.getUTCDate() + 1);
    const [targetType, targetId] = form.target === FOLDER ? [FOLDER, null] : form.target.split(":");
    return {
      ...(entry?.id ? entry : {}),
      screenGroupId,
      targetType: targetType as ScheduleEntry["targetType"],
      targetId: targetType === FOLDER ? null : targetId,
      providerId: targetType === FOLDER ? form.providerId : null,
      providerPath: targetType === FOLDER ? form.providerPath : null,
      start: formatWall(start),
      end: formatWall(end),
      recurrenceRule: form.oneTime ? null : buildRule(form.days, form.endsOn ? form.until : undefined),
      endBehavior: form.endBehavior,
      enabled: entry?.enabled ?? true
    };
  };

  const run = async (action: () => Promise<unknown>, failure: string) => {
    setAsking(null);
    setSaving(true);
    setError("");
    try {
      await action();
      await invalidateSchedule();
      onClose();
    } catch {
      setError(failure);
    } finally {
      setSaving(false);
    }
  };

  const save = (thisWeek: boolean) => {
    const records = thisWeek
      ? [withoutWeek(entry!, occurrence!), { ...buildRecord(wallDateKey(occurrence!)), id: undefined, recurrenceRule: null, exceptionDates: undefined }]
      : [buildRecord(form.oneTime ? form.date : form.starts)];
    return run(() => ApiHelper.post("/scheduleEntries", records, "DoingApi"), Locale.label("events.saveFailed"));
  };

  const remove = (thisWeek: boolean) => run(
    () => (thisWeek ? ApiHelper.post("/scheduleEntries", [withoutWeek(entry!, occurrence!)], "DoingApi") : ApiHelper.delete("/scheduleEntries/" + entry!.id, "DoingApi")),
    Locale.label("events.deleteFailed")
  );

  const answer = (thisWeek: boolean) => (asking === "delete" ? remove(thisWeek) : save(thisWeek));

  const folderChip = form.target === FOLDER && form.providerPath;
  const folderTitles = useFolderTitles([{ targetType: FOLDER, providerId: form.providerId, providerPath: form.providerPath }], providers);
  const currentFolderLabel = folderLabel(providers, form.providerId, form.providerPath, folderTitles[folderTitleMapKey(form.providerId, form.providerPath)]);

  return (
    <>
      <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="schedule-sheet-title">
        <form onSubmit={handleSubmit} noValidate data-testid="schedule-sheet">
          <DialogTitle id="schedule-sheet-title">{(entry?.id ? Locale.label("events.edit") : Locale.label("events.add")) + (calendarName ? " · " + calendarName : "")}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {error && <Alert severity="error">{error}</Alert>}
              {overlaps && <Chip color="warning" variant="outlined" icon={<WarningIcon />} label={Locale.label("events.overlaps")} sx={{ alignSelf: "flex-start" }} />}
              <FormControl fullWidth margin="none">
                <InputLabel id="schedule-play-label">{Locale.label("events.play")}</InputLabel>
                <Select labelId="schedule-play-label" label={Locale.label("events.play")} value={form.target} onChange={(e) => handleTarget(e.target.value)} data-testid="schedule-play" renderValue={(v) => (v === FOLDER ? currentFolderLabel : v.startsWith("planType:") ? fill(Locale.label("targets.currentPlan"), { name: planTypeLabel(planTypes.find((p) => "planType:" + p.id === v) || {}, ministries) }) : playlists.find((p) => "playlist:" + p.id === v)?.name || "")}>
                  <ListSubheader>{Locale.label("sections.playlists")}</ListSubheader>
                  {playlists.length === 0 && <MenuItem disabled value="">{Locale.label("events.noPlaylists")}</MenuItem>}
                  {playlists.map((p) => <MenuItem key={p.id} value={"playlist:" + p.id}>{p.name}</MenuItem>)}
                  {planTypes.length > 0 && <ListSubheader>{Locale.label("events.servicePlans")}</ListSubheader>}
                  {planTypes.map((pt) => <MenuItem key={pt.id} value={"planType:" + pt.id}>{fill(Locale.label("targets.currentPlan"), { name: planTypeLabel(pt, ministries) })}</MenuItem>)}
                  <ListSubheader>{Locale.label("targets.providerFolder")}</ListSubheader>
                  <MenuItem value={FOLDER} onClick={() => { if (form.target === FOLDER) setBrowsing(true); }}>{Locale.label("events.pickFolder")}</MenuItem>
                </Select>
                <FormHelperText>{Locale.label("events.playHelp")}</FormHelperText>
              </FormControl>
              {folderChip && (
                <Stack direction="row" spacing={1} alignItems="center">
                  <Chip label={currentFolderLabel} />
                  <TextAction small onClick={() => setBrowsing(true)}>{Locale.label("common.change")}</TextAction>
                </Stack>
              )}
              <Box>
                <FormLabel sx={{ display: "block", mb: 1, fontWeight: 500 }}>{form.oneTime ? Locale.label("events.happensOnce") : Locale.label("events.repeatsOn")}</FormLabel>
                <Stack direction="row" spacing={2} alignItems="center" useFlexGap flexWrap="wrap">
                  {!form.oneTime && (
                    <ToggleButtonGroup size="small" value={form.days} onChange={(_, v: number[]) => set("days", v)} aria-label={Locale.label("events.daysOfWeek")} data-testid="schedule-days">
                      {dayLetters.map((l, i) => <ToggleButton key={i} value={i} aria-label={dayLabels[i]} sx={{ width: 40 }} data-testid={"day-" + i}>{l}</ToggleButton>)}
                    </ToggleButtonGroup>
                  )}
                  <FormControlLabel control={<Switch checked={form.oneTime} onChange={(e) => set("oneTime", e.target.checked)} data-testid="schedule-one-time" />} label={Locale.label("events.oneTime")} />
                </Stack>
              </Box>
              {form.oneTime && <TextField fullWidth margin="none" type="date" label={Locale.label("events.date")} value={form.date} onChange={(e) => set("date", e.target.value)} />}
              <Stack direction="row" spacing={2}>
                <TextField fullWidth margin="none" type="time" label={Locale.label("events.start")} value={form.startTime} onChange={(e) => set("startTime", e.target.value)} slotProps={{ htmlInput: { step: 300, "data-testid": "schedule-start" } }} />
                <TextField fullWidth margin="none" type="time" label={Locale.label("events.end")} value={form.endTime} onChange={(e) => set("endTime", e.target.value)} slotProps={{ htmlInput: { step: 300, "data-testid": "schedule-end" } }} />
              </Stack>
              {form.startTime && form.endTime && form.endTime < form.startTime && (
                <Typography variant="caption" color="text.secondary">{Locale.label("events.pastMidnight")}</Typography>
              )}
              <FormControl margin="none">
                <FormLabel sx={{ fontWeight: 500 }}>{Locale.label("events.howItPlays")}</FormLabel>
                <RadioGroup value={form.endBehavior} onChange={(e) => set("endBehavior", e.target.value as EndBehavior)}>
                  <FormControlLabel value="loop" control={<Radio />} sx={{ alignItems: "flex-start", "& .MuiRadio-root": { pt: 1 } }} label={option(Locale.label("events.loop"), Locale.label("events.loopHelp"))} />
                  <FormControlLabel value="teacherPaced" control={<Radio />} sx={{ alignItems: "flex-start", "& .MuiRadio-root": { pt: 1 } }} label={option(Locale.label("events.teacherPaced"), Locale.label("events.teacherPacedHelp"))} />
                  <FormControlLabel value="fallback" control={<Radio />} sx={{ alignItems: "flex-start", "& .MuiRadio-root": { pt: 1 } }} label={option(Locale.label("events.playOnce"))} />
                </RadioGroup>
              </FormControl>
              {!form.oneTime && (
                <Stack direction="row" spacing={2}>
                  <TextField fullWidth margin="none" type="date" label={Locale.label("events.starts")} value={form.starts} onChange={(e) => set("starts", e.target.value)} />
                  <FormControl fullWidth margin="none">
                    <InputLabel id="schedule-ends-label">{Locale.label("events.ends")}</InputLabel>
                    <Select labelId="schedule-ends-label" label={Locale.label("events.ends")} value={form.endsOn ? "on" : "never"} onChange={(e) => set("endsOn", e.target.value === "on")}>
                      <MenuItem value="never">{Locale.label("events.never")}</MenuItem>
                      <MenuItem value="on">{Locale.label("events.onDate")}</MenuItem>
                    </Select>
                  </FormControl>
                </Stack>
              )}
              {!form.oneTime && form.endsOn && <TextField fullWidth margin="none" type="date" label={Locale.label("events.endDate")} value={form.until} onChange={(e) => set("until", e.target.value)} />}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 3 }}>
            {entry?.id && <Box sx={{ mr: "auto" }}><TextAction onClick={() => (repeats ? setAsking("delete") : remove(false))} disabled={saving} data-testid="schedule-delete">{Locale.label("common.delete")}</TextAction></Box>}
            <Button variant="outlined" onClick={onClose} disabled={saving}>{Locale.label("common.cancel")}</Button>
            <Button variant="contained" type="submit" disabled={saving} data-testid="schedule-save">{saving ? Locale.label("common.saving") : Locale.label("common.save")}</Button>
          </DialogActions>
        </form>
      </Dialog>
      <Dialog open={open && !!asking} onClose={() => setAsking(null)} fullWidth maxWidth="xs" aria-labelledby="schedule-repeat-title" data-testid="schedule-repeat-dialog">
        <DialogTitle id="schedule-repeat-title">{asking === "delete" ? Locale.label("events.deleteRepeating") : Locale.label("events.changeRepeating")}</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            {fill(asking === "delete" ? Locale.label("events.deleteQuestion") : Locale.label("events.changeQuestion"), { date: occurrence ? formatWallDate(occurrence) : "" })}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, flexWrap: "wrap", rowGap: 1 }}>
          <Box sx={{ mr: "auto" }}><TextAction onClick={() => setAsking(null)}>{Locale.label("common.cancel")}</TextAction></Box>
          <Button variant="outlined" onClick={() => answer(false)} data-testid="schedule-every-week">{Locale.label("events.everyWeek")}</Button>
          <Button variant="contained" onClick={() => answer(true)} data-testid="schedule-this-week">{Locale.label("events.thisWeek")}</Button>
        </DialogActions>
      </Dialog>
      <ProviderBrowseDialog
        open={browsing}
        providers={browsable}
        initialProviderId={form.providerId || undefined}
        title={Locale.label("events.chooseFolder")}
        onClose={() => setBrowsing(false)}
        onSelectFolder={(providerId, path, _label, folderTitle) => {
          if (folderTitle) queryClient.setQueryData(folderTitleKey(providerId, path), folderTitle);
          setForm((f) => ({ ...f, target: FOLDER, providerId, providerPath: path }));
          setBrowsing(false);
        }}
      />
    </>
  );
};
