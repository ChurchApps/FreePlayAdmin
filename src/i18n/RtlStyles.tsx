import React from "react";
import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import rtlPlugin from "@mui/stylis-plugin-rtl";
import { prefixer } from "stylis";
import { isRtl } from "./index";

/** Mirrors MUI's styles (margins, alignment, positions) for right-to-left languages; does nothing for the rest. */
export const RtlStyles: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cache] = React.useState(() => (isRtl() ? createCache({ key: "muirtl", stylisPlugins: [prefixer, rtlPlugin] }) : null));
  return cache ? <CacheProvider value={cache}>{children}</CacheProvider> : <>{children}</>;
};
