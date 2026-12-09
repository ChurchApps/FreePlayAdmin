import React from "react";
import { Box, FormControl, FormControlLabel, FormHelperText, FormLabel, InputLabel, MenuItem, Radio, RadioGroup, Select, TextField, Typography } from "@mui/material";
import { type ScreenGroup } from "../../helpers";
import { NEW_GROUP, type ScreenMode } from "./pairing";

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
      <InputLabel id="screen-group-label">Calendar</InputLabel>
      <Select labelId="screen-group-label" label="Calendar" value={value} onChange={(e) => onChange(e.target.value)} data-testid="screen-group-select">
        {groups.map((g) => <MenuItem key={g.id} value={g.id}>{g.name}</MenuItem>)}
        <MenuItem value={NEW_GROUP}>＋ New calendar…</MenuItem>
      </Select>
      <FormHelperText>{disabled ? "Manual screens don't follow a calendar." : "The screen plays what's scheduled on this calendar. Several screens can share one."}</FormHelperText>
    </FormControl>
    {value === NEW_GROUP && !disabled && (
      <TextField fullWidth autoFocus label="New calendar name" placeholder="Lobby" value={newName} onChange={(e) => onNewNameChange(e.target.value)} data-testid="new-group-name" />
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
    <FormLabel sx={{ mb: 0.5, fontWeight: 500 }}>Mode</FormLabel>
    <RadioGroup value={value} onChange={(e) => onChange(e.target.value as ScreenMode)}>
      <FormControlLabel value="scheduled" control={<Radio />} sx={{ alignItems: "flex-start", "& .MuiRadio-root": { pt: 1 } }} label={option("Scheduled", `Plays the ${groupName ? groupName + " calendar" : "calendar"} on its own. Nobody has to press Start.`)} />
      <FormControlLabel value="manual" control={<Radio />} sx={{ alignItems: "flex-start", "& .MuiRadio-root": { pt: 1 } }} label={option("Manual", "Someone browses and plays content with the TV remote instead of following a calendar.")} />
    </RadioGroup>
  </FormControl>
);
