import React from "react";
import { Box } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import { Extension as ExtensionIcon } from "@mui/icons-material";
import { type ProviderInfo } from "@churchapps/content-providers";

interface Props {
  provider?: Pick<ProviderInfo, "logos"> | null;
  /** Tile size in px; logos are padded inside it. */
  width: number;
  height: number;
  padding?: number;
  /** Placeholder icon when the provider has no logo; nothing is rendered without it. */
  fallback?: boolean;
  sx?: SxProps<Theme>;
}

// Provider logos are drawn for a white background (most providers ship one image for both modes), so they always sit on a white tile.
export const ProviderLogo: React.FC<Props> = ({ provider, width, height, padding = 4, fallback, sx }) => {
  const src = provider?.logos?.light || provider?.logos?.dark;
  if (!src && !fallback) return null;
  const tileSx: SxProps<Theme> = { width, height, p: `${padding}px`, boxSizing: "border-box", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, bgcolor: src ? "#FFFFFF" : "var(--b1-neutral-bg)", border: 1, borderColor: "divider", borderRadius: "var(--b1-radius-control)" };
  return (
    <Box component="span" sx={[tileSx, ...(Array.isArray(sx) ? sx : [sx])]}>
      {src
        ? <Box component="img" src={src} alt="" sx={{ maxHeight: "100%", maxWidth: "100%", objectFit: "contain" }} />
        : <ExtensionIcon sx={{ color: "var(--b1-neutral)", fontSize: Math.min(height - padding * 2, 24) }} />}
    </Box>
  );
};
