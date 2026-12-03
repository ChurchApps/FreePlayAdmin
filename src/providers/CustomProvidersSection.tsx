import React from "react";
import { Alert, Box, Button, Link, Snackbar, Stack, TextField, Typography } from "@mui/material";
import { Add as AddIcon, Extension as ExtensionIcon } from "@mui/icons-material";
import { Permissions, UserHelper } from "@churchapps/apphelper";
import { getProvider } from "@churchapps/content-providers";
import { ConfirmDialog, Sheet, StatusBadge, Surface, TextAction, VerbRow } from "../components/ui";
import { CUSTOM_PROVIDERS_DOCS_URL, CustomProvidersHelper, type CustomContentProviderEntry } from "../helpers";
import { useProviderRegistryVersion } from "./useProviders";

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

// The church's own provider manifests (JSON URLs). Saved in church settings, so B1Admin and DoingApi see the same list.
export const CustomProvidersSection: React.FC = () => {
  const version = useProviderRegistryVersion();
  const entries = React.useMemo(() => CustomProvidersHelper.getChurchCustomProviders(), [version]);
  const churchId = UserHelper.currentUserChurch?.church?.id || "";
  const canManage = UserHelper.checkAccess(Permissions.membershipApi.settings.edit);

  const [adding, setAdding] = React.useState(false);
  const [url, setUrl] = React.useState("");
  const [addError, setAddError] = React.useState("");
  const [error, setError] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [removing, setRemoving] = React.useState<CustomContentProviderEntry | null>(null);
  const [message, setMessage] = React.useState("");

  if (!canManage && entries.length === 0) return null;

  const openAdd = () => { setUrl(""); setAddError(""); setAdding(true); };

  const handleAdd = async () => {
    setAddError("");
    try {
      const { entry } = await CustomProvidersHelper.addChurchCustomProvider(churchId, url);
      setAdding(false);
      setMessage(`Added ${entry.name}`);
    } catch (err) {
      setAddError(errorText(err, "Couldn't load that provider file."));
    }
  };

  const handleRefresh = async (entry: CustomContentProviderEntry) => {
    setError("");
    setBusyId(entry.id);
    try {
      const updated = await CustomProvidersHelper.refreshChurchCustomProvider(churchId, entry.id);
      setMessage(`Updated ${updated.name}`);
    } catch (err) {
      setError(errorText(err, "Couldn't reload that provider file."));
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async () => {
    const entry = removing;
    setRemoving(null);
    if (!entry) return;
    setError("");
    setBusyId(entry.id);
    try {
      await CustomProvidersHelper.removeChurchCustomProvider(churchId, entry.id);
      setMessage(`Removed ${entry.name}`);
    } catch (err) {
      setError(errorText(err, "Couldn't remove that provider."));
    } finally {
      setBusyId(null);
    }
  };

  const row = (entry: CustomContentProviderEntry) => {
    const loadError = CustomProvidersHelper.getLoadError(entry.url);
    return (
      <Stack key={entry.id} direction="row" spacing={2} alignItems="center" sx={{ py: 1.5, "& + &": { borderTop: 1, borderColor: "divider" } }} data-testid={"custom-provider-row-" + entry.id}>
        <Box sx={{ width: 48, height: 36, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, bgcolor: "var(--b1-neutral-bg)", borderRadius: "var(--b1-radius-control)" }}>
          <ExtensionIcon sx={{ color: "text.secondary" }} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600 }}>{getProvider(entry.id)?.name || entry.name}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ wordBreak: "break-all" }}>{entry.url}</Typography>
          {loadError && <Box sx={{ mt: 0.5 }}><StatusBadge tone="warning" variant="dot">Couldn't reach this URL · the last saved copy is in use</StatusBadge></Box>}
        </Box>
        {canManage && (
          <VerbRow plain sx={{ flexShrink: 0, alignItems: "center" }}>
            <TextAction small disabled={busyId === entry.id} onClick={() => handleRefresh(entry)} data-testid={"refresh-custom-provider-" + entry.id}>Reload</TextAction>
            <TextAction small disabled={busyId === entry.id} onClick={() => setRemoving(entry)} data-testid={"remove-custom-provider-" + entry.id}>Remove</TextAction>
          </VerbRow>
        )}
      </Stack>
    );
  };

  return (
    <Surface data-testid="custom-providers">
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2} sx={{ mb: 1 }}>
        <Box>
          <Typography variant="h2">Custom</Typography>
          <Typography variant="body2" color="text.secondary">Your church's own provider files · also shown in B1Admin</Typography>
        </Box>
        {canManage && <Button variant="outlined" size="small" startIcon={<AddIcon />} onClick={openAdd} data-testid="add-custom-provider-button">Add custom provider</Button>}
      </Stack>
      {error && <Alert severity="error" sx={{ my: 1 }}>{error}</Alert>}
      {entries.length === 0
        ? <Typography color="text.secondary" sx={{ py: 1.5 }}>No custom providers yet. Add one from a provider's JSON file URL.</Typography>
        : entries.map(row)}

      <Sheet open={adding} title="Add custom provider" onClose={() => setAdding(false)} onSubmit={handleAdd} saveLabel="Add provider" saveDisabled={!url.trim()} error={addError} maxWidth="sm" data-testid="custom-provider-add-form" saveTestId="custom-provider-save-button">
        <Typography variant="body2" color="text.secondary">
          Paste the https:// URL of a provider .json file. Its content becomes available to every screen and playlist in your church.{" "}
          <Link href={CUSTOM_PROVIDERS_DOCS_URL} target="_blank" rel="noopener noreferrer">How to make one</Link>
        </Typography>
        <TextField fullWidth size="small" autoFocus label="Provider JSON URL" placeholder="https://example.com/my-provider.json" value={url} onChange={(e) => { setUrl(e.target.value); if (addError) setAddError(""); }} slotProps={{ htmlInput: { "data-testid": "custom-provider-url-input" } }} />
      </Sheet>

      <ConfirmDialog open={!!removing} title={`Remove ${removing?.name || "provider"}?`} message="You won't be able to browse it here, and screens scheduled to one of its folders will stop loading them." confirmLabel="Remove" destructive onConfirm={handleRemove} onCancel={() => setRemoving(null)} data-testid="remove-custom-provider-confirm" />
      <Snackbar open={!!message} autoHideDuration={3000} onClose={() => setMessage("")} message={message} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} />
    </Surface>
  );
};
