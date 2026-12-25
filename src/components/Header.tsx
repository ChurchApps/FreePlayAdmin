import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Locale, SiteHeader } from "@churchapps/apphelper";
import UserContext from "../UserContext";
import { EnvironmentHelper } from "../helpers";
import { ThemeMenuControls } from "./ThemeMenuControls";
import { CommandPalette, type PaletteAction, type PaletteMenuItem } from "./commandPalette/CommandPalette";

// Labels are read when the header renders, after the locale files are loaded.
const keywords = (list: string) => list.split(",").map((k) => k.trim());

const getMenu = (): PaletteMenuItem[] => [
  { url: "/screens", icon: "tv", label: Locale.label("sections.screens") },
  { url: "/calendars", icon: "calendar_month", label: Locale.label("sections.calendars") },
  { url: "/playlists", icon: "playlist_play", label: Locale.label("sections.playlists") },
  { url: "/providers", icon: "extension", label: Locale.label("sections.providers") }
];

const getActions = (): PaletteAction[] => [
  { url: "/screens?pair=1", icon: "add", label: Locale.label("pair.title"), keywords: keywords(Locale.label("palette.pairKeywords")) },
  { url: "/playlists?add=1", icon: "add", label: Locale.label("playlists.add"), keywords: keywords(Locale.label("palette.playlistKeywords")) },
  { url: "/calendars?add=1", icon: "add", label: Locale.label("palette.addEvent"), keywords: keywords(Locale.label("palette.eventKeywords")) },
  { url: "/calendars?new=1", icon: "add", label: Locale.label("calendars.add"), keywords: keywords(Locale.label("palette.calendarKeywords")) }
];

interface Props { page?: string }

export const Header: React.FC<Props> = ({ page }) => {
  const context = React.useContext(UserContext);
  const navigate = useNavigate();
  const location = useLocation();
  const menu = React.useMemo(getMenu, []);
  const actions = React.useMemo(getActions, []);

  const also: PaletteAction[] = React.useMemo(() => [
    { url: EnvironmentHelper.B1AdminUrl, icon: "open_in_new", label: Locale.label("palette.openB1Admin") },
    { url: "https://support.churchapps.org/freeplay", icon: "help_outline", label: Locale.label("palette.help") + " · support.churchapps.org/freeplay" }
  ], []);

  const section = menu.find((m) => location.pathname.startsWith(m.url))?.label || Locale.label("sections.screens");
  const primaryMenu = menu.map((m) => ({ url: m.url, icon: m.icon || "", label: m.label }));

  return (
    <>
      <SiteHeader
        primaryMenuItems={primaryMenu}
        primaryMenuLabel={section}
        secondaryMenuItems={[]}
        secondaryMenuLabel={page || section}
        context={context!}
        appName="FreePlay"
        onNavigate={(url) => navigate(url)}
        userMenuExtras={<ThemeMenuControls />}
      />
      <CommandPalette menu={menu} actions={actions} also={also} label={section} page={page} />
    </>
  );
};
