import React from "react";
import { Link as RouterLink, useNavigate, useSearchParams } from "react-router-dom";
import { Box, Button, Stack, Table, TableBody, TableCell, TableRow, TextField, Typography } from "@mui/material";
import { Add as AddIcon } from "@mui/icons-material";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { AddBar, EmptyState, HeaderPrimaryButton, PageContainer, PageHeader, SearchField, SortableTableHead, Surface, TextAction, VerbRow, formWidthSx, numericCellSx, tableScrollSx } from "../components/ui";
import { formatDuration, formatLongDate, invalidate, keys, playlistSeconds, usePlaylists, useScheduleEntries, useScreenGroups, type Playlist } from "../helpers";
import { duplicatePlaylist, usageLabel } from "./playlistUsage";

export const PlaylistsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const playlistsQuery = usePlaylists();
  const playlists = playlistsQuery.data || [];
  const entries = useScheduleEntries().data || [];
  const groups = useScreenGroups().data || [];
  const [search, setSearch] = React.useState("");
  const [adding, setAdding] = React.useState(false);
  const [name, setName] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const openAdd = React.useCallback(() => {
    setAdding(true);
    setTimeout(() => document.getElementById("addPlaylistForm")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }, []);

  React.useEffect(() => {
    if (searchParams.get("add") === "1") {
      openAdd();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams]);

  const filtered = playlists.filter((p) => (p.name || "").toLowerCase().includes(search.trim().toLowerCase()));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const saved: Playlist[] = await ApiHelper.post("/playlists", [{ name: name.trim(), items: [] }], "DoingApi");
      await invalidate(keys.playlists);
      if (saved?.[0]?.id) navigate("/playlists/" + saved[0].id);
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (p: Playlist) => {
    const copy = await duplicatePlaylist(p);
    await invalidate(keys.playlists);
    if (copy?.id) navigate("/playlists/" + copy.id);
  };

  return (
    <>
      <PageHeader title={Locale.label("sections.playlists")} subtitle={Locale.label("playlists.subtitle")}>
        <HeaderPrimaryButton startIcon={<AddIcon />} onClick={openAdd} data-testid="add-playlist-button">{Locale.label("playlists.add")}</HeaderPrimaryButton>
      </PageHeader>
      <PageContainer>
        <Surface>
          <Stack spacing={3}>
            <SearchField value={search} onChange={setSearch} placeholder={Locale.label("playlists.search")} data-testid="playlists-search" />
            <Box role="region" aria-label={Locale.label("sections.playlists")} tabIndex={0} sx={tableScrollSx}>
              <Table>
                <SortableTableHead columns={[{ key: "name", label: Locale.label("common.name") }, { key: "items", label: Locale.label("common.items"), align: "right" }, { key: "duration", label: Locale.label("playlists.duration"), align: "right" }, { key: "usedBy", label: Locale.label("playlists.usedBy") }, { key: "updated", label: Locale.label("playlists.updated") }, { key: "verbs", label: "" }]} />
                <TableBody>
                  {filtered.length === 0 && (
                    <TableRow>
                      <EmptyState variant="table" colSpan={6} title={playlists.length ? Locale.label("playlists.noMatch") : playlistsQuery.isFetching ? Locale.label("common.loading") : Locale.label("playlists.empty")} description={playlists.length ? undefined : Locale.label("playlists.emptyHelp")} />
                    </TableRow>
                  )}
                  {filtered.map((p) => (
                    <TableRow key={p.id} data-testid="playlist-row">
                      <TableCell><TextAction small component={RouterLink} to={"/playlists/" + p.id}>{p.name || Locale.label("common.untitled")}</TextAction></TableCell>
                      <TableCell sx={numericCellSx}>{p.items?.length || 0}</TableCell>
                      <TableCell sx={numericCellSx}>{formatDuration(playlistSeconds(p.items))}</TableCell>
                      <TableCell>{usageLabel(p, entries, groups) || <Typography component="span" variant="body2" color="text.secondary">{Locale.label("playlists.notScheduled")}</Typography>}</TableCell>
                      <TableCell>{formatLongDate(p.updatedAt)}</TableCell>
                      <TableCell align="right">
                        <VerbRow sx={{ justifyContent: "flex-end" }}>
                          {(p.items?.length || 0) > 0 && <TextAction small component={RouterLink} to={"/present/playlist/" + p.id}>{Locale.label("common.present")}</TextAction>}
                          <TextAction small component={RouterLink} to={"/playlists/" + p.id}>{Locale.label("common.edit")}</TextAction>
                          <TextAction small onClick={() => handleDuplicate(p)}>{Locale.label("common.duplicate")}</TextAction>
                        </VerbRow>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
            {adding && (
              <AddBar title={Locale.label("playlists.add")} sx={{ mt: 0 }}>
                <Box component="form" id="addPlaylistForm" onSubmit={handleCreate} noValidate sx={formWidthSx}>
                  <TextField fullWidth autoFocus margin="none" label={Locale.label("common.name")} placeholder={Locale.label("playlists.namePlaceholder")} value={name} onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { "data-testid": "new-playlist-name" } }} />
                  <Stack direction="row" spacing={1.5} sx={{ mt: 2 }}>
                    <Button type="submit" variant="contained" disabled={saving || !name.trim()} data-testid="create-playlist">{Locale.label("playlists.add")}</Button>
                    <Button variant="outlined" onClick={() => { setAdding(false); setName(""); }}>{Locale.label("common.cancel")}</Button>
                  </Stack>
                </Box>
              </AddBar>
            )}
          </Stack>
        </Surface>
      </PageContainer>
    </>
  );
};
