import React, { Suspense } from "react";
import { Routes, Route, Navigate, Outlet, useNavigate } from "react-router-dom";
import { Box, CircularProgress } from "@mui/material";
import { ApiHelper, UserHelper } from "@churchapps/apphelper";
import UserContext from "./UserContext";
import { Header } from "./components/Header";
import { PageTitleContext } from "./components/PageTitle";
import { CustomProvidersHelper } from "./helpers";

const ScreensPage = React.lazy(() => import("./screens/ScreensPage").then((m) => ({ default: m.ScreensPage })));
const ScreenPage = React.lazy(() => import("./screens/ScreenPage").then((m) => ({ default: m.ScreenPage })));
const PlaylistsPage = React.lazy(() => import("./playlists/PlaylistsPage").then((m) => ({ default: m.PlaylistsPage })));
const PlaylistPage = React.lazy(() => import("./playlists/PlaylistPage").then((m) => ({ default: m.PlaylistPage })));
const CalendarPage = React.lazy(() => import("./calendar/CalendarPage").then((m) => ({ default: m.CalendarPage })));
const ProvidersPage = React.lazy(() => import("./providers/ProvidersPage").then((m) => ({ default: m.ProvidersPage })));
const PresentPlaylistPage = React.lazy(() => import("./present/PresentPage").then((m) => ({ default: m.PresentPlaylistPage })));
const PresentScreenPage = React.lazy(() => import("./present/PresentPage").then((m) => ({ default: m.PresentScreenPage })));

const Loading: React.FC = () => <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}><CircularProgress /></Box>;

const Layout: React.FC = () => {
  const [title, setTitle] = React.useState("");
  const value = React.useMemo(() => ({ title, setTitle }), [title]);
  return (
    <PageTitleContext.Provider value={value}>
      <Header page={title} />
      <Box component="main" sx={{ width: "100%" }}>
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </Box>
    </PageTitleContext.Provider>
  );
};

const LegacyCalendarRedirect: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const group = params.get("group");
  if (group) { params.delete("group"); params.set("calendar", group); }
  const query = params.toString();
  return <Navigate to={"/calendars" + (query ? "?" + query : "")} replace />;
};

const PairRedirect: React.FC = () => {
  const code = new URLSearchParams(window.location.search).get("code") || "";
  return <Navigate to={"/screens?pair=1" + (code ? "&code=" + encodeURIComponent(code.toUpperCase()) : "")} replace />;
};

export const Authenticated: React.FC = () => {
  const navigate = useNavigate();
  const context = React.useContext(UserContext);

  if (context) {
    UserHelper.currentUserChurch = context.userChurch;
    UserHelper.userChurches = context.userChurches;
    UserHelper.user = context.user;
    UserHelper.person = context.person;
  }

  React.useEffect(() => {
    if (UserHelper.churchChanged) {
      UserHelper.churchChanged = false;
      navigate("/screens");
    }
  });

  // Register the church's custom content providers (shared with B1Admin through church settings).
  const churchId = context?.userChurch?.church?.id;
  React.useEffect(() => {
    if (!churchId) return;
    let cancelled = false;
    ApiHelper.getAnonymous("/settings/public/" + churchId, "MembershipApi")
      .then((settings: { customContentProviders?: string } | null) => { if (!cancelled) CustomProvidersHelper.applyChurchCustomProviders(churchId, settings?.customContentProviders).catch(() => {}); })
      .catch(() => { if (!cancelled) CustomProvidersHelper.applyChurchCustomProviders(churchId, null).catch(() => {}); });
    return () => { cancelled = true; };
  }, [churchId]);

  if (!context || UserHelper.churchChanged) return null;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/screens/:id" element={<ScreenPage />} />
        <Route path="/screens" element={<ScreensPage />} />
        <Route path="/pair" element={<PairRedirect />} />
        <Route path="/playlists/:id" element={<PlaylistPage />} />
        <Route path="/playlists" element={<PlaylistsPage />} />
        <Route path="/calendars" element={<CalendarPage />} />
        <Route path="/calendar" element={<LegacyCalendarRedirect />} />
        <Route path="/providers" element={<ProvidersPage />} />
        <Route path="*" element={<Navigate to="/screens" replace />} />
      </Route>
      <Route path="/present/playlist/:id" element={<Suspense fallback={<Loading />}><PresentPlaylistPage /></Suspense>} />
      <Route path="/present/screen/:deviceId" element={<Suspense fallback={<Loading />}><PresentScreenPage /></Suspense>} />
    </Routes>
  );
};
