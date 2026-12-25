import React from "react";
import { Box, FormControl, FormControlLabel, FormHelperText, FormLabel, InputLabel, MenuItem, Radio, RadioGroup, Select, TextField, Typography } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import { type ScreenGroup } from "../../helpers";
import { NEW_GROUP, type ScreenMode } from "./pairing";
import { fill } from "../../i18n";

interface GroupProps {
  groups: ScreenGroup[];
  value: string;
  onChange: (value: string) => void;
  newName: string;
  onNewNameChange: (value: string) => void;
  disabled?: boolean;
}

export const GroupField: React.FC<GroupProps> = ({ groups, value, onChange, newName, onNewNameChange, disabled }) => (
  <>
    <FormControl fullWidth disabled={disabled}>
      <InputLabel id="screen-group-label">{Locale.label("screens.calendar")}</InputLabel>
      <Select labelId="screen-group-label" label={Locale.label("screens.calendar")} value={value} onChange={(e) => onChange(e.target.value)} data-testid="screen-group-select">
        {groups.map((g) => <MenuItem key={g.id} value={g.id}>{g.name}</MenuItem>)}
        <MenuItem value={NEW_GROUP}>{"＋ " + Locale.label("pair.newCalendar")}</MenuItem>
      </Select>
      <FormHelperText>{disabled ? Locale.label("pair.manualNoCalendar") : Locale.label("pair.calendarHelp")}</FormHelperText>
    </FormControl>
    {value === NEW_GROUP && !disabled && (
      <TextField fullWidth autoFocus label={Locale.label("pair.newCalendarName")} placeholder={Locale.label("calendars.namePlaceholder")} value={newName} onChange={(e) => onNewNameChange(e.target.value)} data-testid="new-group-name" />
    )}
  </>
);

interface ModeProps {
  value: ScreenMode;
  onChange: (value: ScreenMode) => void;
  groupName?: string;
}

const option = (title: string, detail: string) => (
  <Box sx={{ py: 0.5 }}>
    <Typography sx={{ fontWeight: 600 }}>{title}</Typography>
    <Typography variant="body2" color="text.secondary">{detail}</Typography>
  </Box>
);

export const ModeField: React.FC<ModeProps> = ({ value, onChange, groupName }) => (
  <FormControl fullWidth>
    <FormLabel sx={{ mb: 0.5, fontWeight: 500 }}>{Locale.label("screens.mode")}</FormLabel>
    <RadioGroup value={value} onChange={(e) => onChange(e.target.value as ScreenMode)}>
      <FormControlLabel value="scheduled" control={<Radio />} sx={{ alignItems: "flex-start", "& .MuiRadio-root": { pt: 1 } }} label={option(Locale.label("screens.scheduled"), groupName ? fill(Locale.label("pair.scheduledHelp"), { name: groupName }) : Locale.label("pair.scheduledHelpUnnamed"))} />
      <FormControlLabel value="manual" control={<Radio />} sx={{ alignItems: "flex-start", "& .MuiRadio-root": { pt: 1 } }} label={option(Locale.label("screens.manual"), Locale.label("screens.manualHelp"))} />
    </RadioGroup>
  </FormControl>
);
