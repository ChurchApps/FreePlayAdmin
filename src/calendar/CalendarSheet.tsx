import React from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormHelperText, InputLabel, MenuItem, Select, Stack, TextField } from "@mui/material";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { ConfirmDialog, TextAction } from "../components/ui";
import { invalidate, invalidateSchedule, keys, type Playlist, type ScreenGroup } from "../helpers";
import { fill, plural } from "../i18n";

interface Props {
  /** The calendar to edit; `{}` adds a new one; null keeps the sheet closed. */
  calendar: ScreenGroup | null;
  playlists: Playlist[];
  screenCount: number;
  onClose: () => void;
  onSaved?: (calendar: ScreenGroup) => void;
  onDeleted?: () => void;
}

// A calendar (screenGroup in the API): its name and the default loop its screens play between events.
export const CalendarSheet: React.FC<Props> = ({ calendar, playlists, screenCount, onClose, onSaved, onDeleted }) => {
  const [name, setName] = React.useState("");
  const [defaultPlaylistId, setDefaultPlaylistId] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const [confirming, setConfirming] = React.useState(false);

  React.useEffect(() => {
    if (!calendar) return;
    setName(calendar.name || "");
    setDefaultPlaylistId(calendar.defaultPlaylistId || "");
    setError("");
  }, [calendar]);

  const isNew = !calendar?.id;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calendar || !name.trim()) { setError(Locale.label("calendars.nameRequired")); return; }
    setSaving(true);
    setError("");
    try {
      const saved: ScreenGroup[] = await ApiHelper.post("/screenGroups", [{ ...calendar, name: name.trim(), defaultPlaylistId }], "DoingApi");
      await invalidate(keys.screenGroups);
      onSaved?.(saved?.[0] || { ...calendar, name: name.trim(), defaultPlaylistId });
      onClose();
    } catch {
      setError(Locale.label("calendars.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setConfirming(false);
    if (!calendar?.id) return;
    setSaving(true);
    try {
      await ApiHelper.delete("/screenGroups/" + calendar.id, "DoingApi");
      await invalidate(keys.screenGroups, keys.screens);
      await invalidateSchedule();
      onDeleted?.();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const screensLine = screenCount === 0
    ? Locale.label("calendars.deleteScreens.none")
    : plural(screenCount, Locale.label("calendars.deleteScreens.one"), Locale.label("calendars.deleteScreens.other"));

  return (
    <>
      <Dialog open={!!calendar} onClose={saving ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="calendar-sheet-title">
        <form onSubmit={save} noValidate data-testid="calendar-form">
          <DialogTitle id="calendar-sheet-title">{isNew ? Locale.label("calendars.add") : Locale.label("calendars.settingsTitle")}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {error && <Alert severity="error">{error}</Alert>}
              <TextField
                fullWidth
                autoFocus
                margin="none"
                label={Locale.label("common.name")}
                placeholder={Locale.label("calendars.namePlaceholder")}
                value={name}
                onChange={(e) => setName(e.target.value)}
                helperText={Locale.label("calendars.nameHelp")}
                slotProps={{ htmlInput: { "data-testid": "calendar-name" } }}
              />
              <FormControl fullWidth margin="none">
                <InputLabel id="calendar-loop-label">{Locale.label("calendars.defaultLoop")}</InputLabel>
                <Select labelId="calendar-loop-label" label={Locale.label("calendars.defaultLoop")} value={defaultPlaylistId} onChange={(e) => setDefaultPlaylistId(e.target.value)} displayEmpty data-testid="default-loop-select">
                  <MenuItem value="">{Locale.label("calendars.noLoop")}</MenuItem>
                  {playlists.map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
                </Select>
                <FormHelperText>{Locale.label("calendars.loopHelp")}</FormHelperText>
              </FormControl>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 3 }}>
            {!isNew && <Box sx={{ mr: "auto" }}><TextAction onClick={() => setConfirming(true)} disabled={saving} data-testid="calendar-delete">{Locale.label("common.delete")}</TextAction></Box>}
            <Button variant="outlined" onClick={onClose} disabled={saving}>{Locale.label("common.cancel")}</Button>
            <Button variant="contained" type="submit" disabled={saving || !name.trim()} data-testid="calendar-save">{saving ? Locale.label("common.saving") : isNew ? Locale.label("calendars.add") : Locale.label("common.save")}</Button>
          </DialogActions>
        </form>
      </Dialog>
      <ConfirmDialog
        open={confirming}
        destructive
        title={calendar?.name ? fill(Locale.label("common.deleteTitle"), { name: calendar.name }) : Locale.label("calendars.deleteTitle")}
        message={Locale.label("calendars.deleteEvents") + " " + screensLine}
        confirmLabel={Locale.label("common.delete")}
        onConfirm={remove}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
};
