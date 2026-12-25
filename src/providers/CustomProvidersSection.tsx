import React from "react";
import { Alert, Box, Button, Link, Snackbar, Stack, TextField, Typography } from "@mui/material";
import { Add as AddIcon } from "@mui/icons-material";
import { Locale, Permissions, UserHelper } from "@churchapps/apphelper";
import { getProvider } from "@churchapps/content-providers";
import { ConfirmDialog, Sheet, StatusBadge, Surface, TextAction, VerbRow } from "../components/ui";
import { CUSTOM_PROVIDERS_DOCS_URL, CustomProvidersHelper, type CustomContentProviderEntry } from "../helpers";
import { useProviderRegistryVersion } from "./useProviders";
import { ProviderLogo } from "./ProviderLogo";
import { fill } from "../i18n";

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
      setMessage(fill(Locale.label("customProviders.added"), { name: entry.name }));
    } catch (err) {
      setAddError(errorText(err, Locale.label("customProviders.loadFailed")));
    }
  };

  const handleRefresh = async (entry: CustomContentProviderEntry) => {
    setError("");
    setBusyId(entry.id);
    try {
      const updated = await CustomProvidersHelper.refreshChurchCustomProvider(churchId, entry.id);
      setMessage(fill(Locale.label("customProviders.updated"), { name: updated.name }));
    } catch (err) {
      setError(errorText(err, Locale.label("customProviders.reloadFailed")));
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
      setMessage(fill(Locale.label("customProviders.removed"), { name: entry.name }));
    } catch (err) {
      setError(errorText(err, Locale.label("customProviders.removeFailed")));
    } finally {
      setBusyId(null);
    }
  };

  const row = (entry: CustomContentProviderEntry) => {
    const loadError = CustomProvidersHelper.getLoadError(entry.url);
    return (
      <Stack key={entry.id} direction="row" spacing={2} alignItems="center" sx={{ py: 1.5, "& + &": { borderTop: 1, borderColor: "divider" } }} data-testid={"custom-provider-row-" + entry.id}>
        <ProviderLogo provider={getProvider(entry.id)} width={48} height={36} fallback />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600 }}>{getProvider(entry.id)?.name || entry.name}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ wordBreak: "break-all" }}>{entry.url}</Typography>
          {loadError && <Box sx={{ mt: 0.5 }}><StatusBadge tone="warning" variant="dot">{Locale.label("customProviders.unreachable")}</StatusBadge></Box>}
        </Box>
        {canManage && (
          <VerbRow plain sx={{ flexShrink: 0, alignItems: "center" }}>
            <TextAction small disabled={busyId === entry.id} onClick={() => handleRefresh(entry)} data-testid={"refresh-custom-provider-" + entry.id}>{Locale.label("common.refresh")}</TextAction>
            <TextAction small disabled={busyId === entry.id} onClick={() => setRemoving(entry)} data-testid={"remove-custom-provider-" + entry.id}>{Locale.label("common.remove")}</TextAction>
          </VerbRow>
        )}
      </Stack>
    );
  };

  return (
    <Surface data-testid="custom-providers">
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2} sx={{ mb: 1 }}>
        <Box>
          <Typography variant="h2">{Locale.label("common.custom")}</Typography>
          <Typography variant="body2" color="text.secondary">{Locale.label("customProviders.subtitle")}</Typography>
        </Box>
        {canManage && <Button variant="outlined" size="small" startIcon={<AddIcon />} onClick={openAdd} data-testid="add-custom-provider-button">{Locale.label("customProviders.add")}</Button>}
      </Stack>
      {error && <Alert severity="error" sx={{ my: 1 }}>{error}</Alert>}
      {entries.length === 0
        ? <Typography color="text.secondary" sx={{ py: 1.5 }}>{Locale.label("customProviders.empty")}</Typography>
        : entries.map(row)}

      <Sheet open={adding} title={Locale.label("customProviders.add")} onClose={() => setAdding(false)} onSubmit={handleAdd} saveLabel={Locale.label("customProviders.save")} saveDisabled={!url.trim()} error={addError} maxWidth="sm" data-testid="custom-provider-add-form" saveTestId="custom-provider-save-button">
        <Typography variant="body2" color="text.secondary">
          {Locale.label("customProviders.addHelp")}{" "}
          <Link href={CUSTOM_PROVIDERS_DOCS_URL} target="_blank" rel="noopener noreferrer">{Locale.label("customProviders.howTo")}</Link>
        </Typography>
        <TextField fullWidth size="small" autoFocus label={Locale.label("customProviders.urlLabel")} placeholder="https://example.com/my-provider.json" value={url} onChange={(e) => { setUrl(e.target.value); if (addError) setAddError(""); }} slotProps={{ htmlInput: { "data-testid": "custom-provider-url-input" } }} />
      </Sheet>

      <ConfirmDialog open={!!removing} title={fill(Locale.label("customProviders.removeTitle"), { name: removing?.name })} message={Locale.label("customProviders.removeMessage")} confirmLabel={Locale.label("common.remove")} destructive onConfirm={handleRemove} onCancel={() => setRemoving(null)} data-testid="remove-custom-provider-confirm" />
      <Snackbar open={!!message} autoHideDuration={3000} onClose={() => setMessage("")} message={message} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} />
    </Surface>
  );
};
