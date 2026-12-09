import React from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormHelperText, InputLabel, MenuItem, Select, Stack, TextField } from "@mui/material";
import { ApiHelper } from "@churchapps/apphelper";
import { ConfirmDialog, TextAction } from "../components/ui";
import { invalidate, invalidateSchedule, keys, type Playlist, type ScreenGroup } from "../helpers";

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
    if (!calendar || !name.trim()) { setError("Name the calendar."); return; }
    setSaving(true);
    setError("");
    try {
      const saved: ScreenGroup[] = await ApiHelper.post("/screenGroups", [{ ...calendar, name: name.trim(), defaultPlaylistId }], "DoingApi");
      await invalidate(keys.screenGroups);
      onSaved?.(saved?.[0] || { ...calendar, name: name.trim(), defaultPlaylistId });
      onClose();
    } catch {
      setError("Couldn't save this calendar. Please try again.");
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

  const screensLine = screenCount === 0 ? "No screens follow it." : `${screenCount} screen${screenCount === 1 ? "" : "s"} follow${screenCount === 1 ? "s" : ""} it and will go dark until you move ${screenCount === 1 ? "it" : "them"} to another calendar.`;

  return (
    <>
      <Dialog open={!!calendar} onClose={saving ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="calendar-sheet-title">
        <form onSubmit={save} noValidate data-testid="calendar-form">
          <DialogTitle id="calendar-sheet-title">{isNew ? "Add calendar" : "Calendar settings"}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {error && <Alert severity="error">{error}</Alert>}
              <TextField
                fullWidth
                autoFocus
                margin="none"
                label="Name"
                placeholder="Lobby"
                value={name}
                onChange={(e) => setName(e.target.value)}
                helperText="Usually a place, like Lobby or Kids Wing. Screens paired to this calendar play what's on it."
                slotProps={{ htmlInput: { "data-testid": "calendar-name" } }}
              />
              <FormControl fullWidth margin="none">
                <InputLabel id="calendar-loop-label">Default loop</InputLabel>
                <Select labelId="calendar-loop-label" label="Default loop" value={defaultPlaylistId} onChange={(e) => setDefaultPlaylistId(e.target.value)} displayEmpty data-testid="default-loop-select">
                  <MenuItem value="">None — screens go dark</MenuItem>
                  {playlists.map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
                </Select>
                <FormHelperText>Plays whenever nothing is scheduled.</FormHelperText>
              </FormControl>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 3 }}>
            {!isNew && <Box sx={{ mr: "auto" }}><TextAction onClick={() => setConfirming(true)} disabled={saving} data-testid="calendar-delete">Delete</TextAction></Box>}
            <Button variant="outlined" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button variant="contained" type="submit" disabled={saving || !name.trim()} data-testid="calendar-save">{saving ? "Saving…" : isNew ? "Add calendar" : "Save"}</Button>
          </DialogActions>
        </form>
      </Dialog>
      <ConfirmDialog
        open={confirming}
        destructive
        title={`Delete ${calendar?.name || "this calendar"}?`}
        message={"Its events are deleted too. " + screensLine}
        confirmLabel="Delete"
        onConfirm={remove}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
};
