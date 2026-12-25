import React from "react";
import { Box, Button, Snackbar, Stack, Typography } from "@mui/material";
import { Lan as LanIcon } from "@mui/icons-material";
import { type ProviderInfo } from "@churchapps/content-providers";
import { Locale } from "@churchapps/apphelper";
import { ConfirmDialog, PageContainer, PageHeader, Pill, StatusBadge, Surface, TextAction, VerbRow } from "../components/ui";
import { ContentProviderAuthHelper, CustomProvidersHelper, formatLongDate, type ContentProviderAuthInterface } from "../helpers";
import { AuthFlowDialog } from "./AuthFlowDialog";
import { CustomProvidersSection } from "./CustomProvidersSection";
import { ProviderLogo } from "./ProviderLogo";
import { ProviderBrowseDialog } from "./ProviderBrowser";
import { isLanProvider, useProviders } from "./useProviders";
import { useProviderConnect } from "./useProviderConnect";
import { fill } from "../i18n";

const signIn = (name: string) => fill(Locale.label("providers.signInPopup"), { name });

const signInLabel = (p: ProviderInfo) => {
  if (p.id === "googledrive") return signIn("Google");
  if (p.id === "onedrive") return signIn("Microsoft");
  if (p.authTypes.includes("device_flow")) return fill(Locale.label("providers.signInAccount"), { name: p.name });
  if (p.authTypes.includes("form_login")) return fill(Locale.label("providers.signInPassword"), { name: p.name });
  if (p.authTypes.includes("oauth_pkce")) return signIn(p.name);
  return fill(Locale.label("providers.signInAccount"), { name: p.name });
};

export const ProvidersPage: React.FC = () => {
  const { all, linked, refetch } = useProviders();
  const [browseId, setBrowseId] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [unlinking, setUnlinking] = React.useState<{ provider: ProviderInfo; link: ContentProviderAuthInterface } | null>(null);
  const [toast, setToast] = React.useState("");
  const auth = useProviderConnect(all, () => { refetch(); });

  const linkFor = (id: string) => linked.find((l) => l.providerId === id);
  const isPublic = (p: ProviderInfo) => !p.requiresAuth && !isLanProvider(p);
  const connected = all.filter((p) => isPublic(p) || linkFor(p.id));
  const available = all.filter((p) => p.requiresAuth && !isLanProvider(p) && !linkFor(p.id));
  const lanProviders = all.filter((p) => isLanProvider(p) && !linkFor(p.id));

  const confirmUnlink = async () => {
    const target = unlinking;
    setUnlinking(null);
    if (!target?.link.id) return;
    await ContentProviderAuthHelper.removeAuth(target.link.id);
    setToast(fill(Locale.label("providers.unlinked"), { name: target.provider.name }));
    refetch();
  };

  const handleRefresh = async (p: ProviderInfo) => {
    setBusyId(p.id);
    try {
      const refreshed = await ContentProviderAuthHelper.refresh(p.id);
      setToast(fill(refreshed ? Locale.label("providers.refreshed") : Locale.label("providers.refreshFailed"), { name: p.name }));
    } finally {
      setBusyId(null);
      refetch();
    }
  };

  const statusLine = (p: ProviderInfo, link?: ContentProviderAuthInterface) => {
    if (isLanProvider(p)) {
      return (
        <Stack direction="row" spacing={0.75} alignItems="center" sx={{ color: "text.secondary" }}>
          <LanIcon sx={{ fontSize: 16 }} />
          <span>{Locale.label("providers.lanHelp")}</span>
        </Stack>
      );
    }
    if (!p.requiresAuth) return <StatusBadge tone="success" variant="dot">{Locale.label("providers.public")}</StatusBadge>;
    if (link?.refreshFailed) return <StatusBadge tone="danger" variant="dot">{Locale.label("providers.expired")}</StatusBadge>;
    if (link) {
      const expires = link.expiresAt ? " · " + fill(Locale.label("providers.expires"), { date: formatLongDate(link.expiresAt) }) : "";
      return <StatusBadge tone="success" variant="dot">{Locale.label("providers.linked") + expires}</StatusBadge>;
    }
    return signInLabel(p);
  };

  const row = (p: ProviderInfo) => {
    const link = linkFor(p.id);
    const lan = isLanProvider(p);
    return (
      <Stack key={p.id} direction="row" spacing={2} alignItems="center" sx={{ py: 1.5, "& + &": { borderTop: 1, borderColor: "divider" } }} data-testid={"provider-row-" + p.id}>
        <ProviderLogo provider={p} width={48} height={36} fallback />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography sx={{ fontWeight: 600 }}>{p.name}</Typography>
            {CustomProvidersHelper.isCustomProvider(p.id) && <Pill>{Locale.label("common.custom")}</Pill>}
          </Stack>
          <Box sx={{ typography: "body2", color: "text.secondary" }}>{statusLine(p, link)}</Box>
        </Box>
        {!lan && (
          <VerbRow plain sx={{ flexShrink: 0, alignItems: "center" }}>
            {(link || !p.requiresAuth) && <TextAction small onClick={() => setBrowseId(p.id)} data-testid={"browse-" + p.id}>{Locale.label("common.browse")}</TextAction>}
            {link?.refreshFailed && p.requiresAuth && <Button variant="outlined" size="small" onClick={() => auth.connect(p.id)} data-testid={"reconnect-" + p.id}>{Locale.label("providers.reconnect")}</Button>}
            {link && p.requiresAuth && <TextAction small disabled={busyId === p.id} onClick={() => handleRefresh(p)}>{Locale.label("common.refresh")}</TextAction>}
            {link && p.requiresAuth && <TextAction small onClick={() => setUnlinking({ provider: p, link })}>{Locale.label("providers.unlink")}</TextAction>}
            {!link && p.requiresAuth && <Button variant="outlined" size="small" onClick={() => auth.connect(p.id)} data-testid={"connect-" + p.id}>{Locale.label("providers.connect")}</Button>}
          </VerbRow>
        )}
      </Stack>
    );
  };

  const browseProviders = all.filter((p) => p.id === browseId);

  return (
    <>
      <PageHeader title={Locale.label("sections.providers")} subtitle={Locale.label("providers.subtitle")} />
      <PageContainer>
        <Stack spacing={3}>
          <Surface>
            <Typography variant="h2" sx={{ mb: 1 }}>{Locale.label("providers.connected")}</Typography>
            {connected.length === 0 ? <Typography color="text.secondary" sx={{ py: 1.5 }}>{Locale.label("providers.noneConnected")}</Typography> : connected.map(row)}
          </Surface>
          <Surface>
            <Typography variant="h2" sx={{ mb: 1 }}>{Locale.label("providers.available")}</Typography>
            {available.length === 0 ? <Typography color="text.secondary" sx={{ py: 1.5 }}>{Locale.label("providers.allConnected")}</Typography> : available.map(row)}
          </Surface>
          {lanProviders.length > 0 && (
            <Surface>
              <Typography variant="h2" sx={{ mb: 1 }}>{Locale.label("providers.localNetwork")}</Typography>
              {lanProviders.map(row)}
            </Surface>
          )}
          <CustomProvidersSection />
        </Stack>
      </PageContainer>
      <ConfirmDialog
        open={!!unlinking}
        destructive
        title={fill(Locale.label("providers.unlinkTitle"), { name: unlinking?.provider.name })}
        message={Locale.label("providers.unlinkMessage")}
        confirmLabel={Locale.label("providers.unlink")}
        onConfirm={confirmUnlink}
        onCancel={() => setUnlinking(null)}
      />
      <Snackbar open={!!toast} autoHideDuration={3000} onClose={() => setToast("")} message={toast} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} />
      <AuthFlowDialog open={!!auth.provider} onClose={auth.close} provider={auth.provider} authStatus={auth.authStatus} deviceFlowData={auth.deviceFlowData} authError={auth.authError} onTryAgain={auth.retry} onFormLoginSubmit={auth.submitLogin} />
      <ProviderBrowseDialog open={!!browseId} providers={browseProviders} initialProviderId={browseId || undefined} title={browseProviders[0]?.name || Locale.label("common.browse")} onClose={() => setBrowseId(null)} />
    </>
  );
};
