import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, FormGroup, FormLabel, Stack, Switch, Typography } from "@mui/material";
import { ApiHelper } from "@churchapps/apphelper";
import { invalidate, keys, type ScreenReadiness } from "../../helpers";

interface Props {
  open: boolean;
  onClose: () => void;
}

export const ReadinessEmailSheet: React.FC<Props> = ({ open, onClose }) => {
  const { data, isError } = useQuery<ScreenReadiness>({ queryKey: keys.screenReadiness, enabled: open });
  const [enabled, setEnabled] = React.useState(false);
  const [personIds, setPersonIds] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    if (!open || !data) return;
    setEnabled(!!data.enabled);
    setPersonIds(data.personIds || []);
    setError("");
  }, [open, data]);

  const toggle = (id: string) => setPersonIds((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));

  const handleSave = async () => {
    if (enabled && personIds.length === 0) { setError("Choose at least one person."); return; }
    setSaving(true);
    setError("");
    try {
      await ApiHelper.post("/screenReadiness", { enabled, personIds }, "DoingApi");
      await invalidate(keys.screenReadiness);
      onClose();
    } catch {
      setError("Couldn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="readiness-email-title" data-testid="readiness-email-sheet">
      <DialogTitle id="readiness-email-title">Saturday email</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          {isError && <Alert severity="error">Couldn&apos;t load this setting. Please try again.</Alert>}
          <Typography variant="body2" color="text.secondary">On Saturday, email the people below if a screen on a calendar isn&apos;t ready for Sunday. No email is sent when every screen is ready.</Typography>
          <FormControlLabel control={<Switch checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={!data} data-testid="readiness-enabled" />} label="Send the email" />
          {enabled && (
            <div>
              <FormLabel id="readiness-people-label">Who gets it</FormLabel>
              <FormGroup aria-labelledby="readiness-people-label" sx={{ maxHeight: 280, overflowY: "auto", flexWrap: "nowrap" }}>
                {(data?.people || []).map((p) => <FormControlLabel key={p.id} control={<Checkbox checked={personIds.includes(p.id)} onChange={() => toggle(p.id)} />} label={p.displayName || "Unnamed person"} />)}
              </FormGroup>
              <Typography variant="caption" color="text.secondary">Only people who can manage screens are listed.</Typography>
            </div>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button variant="outlined" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving || !data} data-testid="readiness-save">{saving ? "Saving…" : "Save"}</Button>
      </DialogActions>
    </Dialog>
  );
};
