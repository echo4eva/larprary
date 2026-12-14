/**
 * Pure status color resolution for Library status pills, badges, and progress bars.
 *
 * Three user-selectable modes:
 *   - "custom" (default): per-status colors (Gray for Unread/Seen/Reference, Orange for Reading, Green for Done)
 *   - "accent": Obsidian's --interactive-accent for every status and progress bar
 *   - "gray": monochrome gray for every status and progress bar
 */

import type { ItemKindCode } from "./reading";
import { GRID_COLORS, isHexColor } from "./spaces";

export type StatusColorMode = "custom" | "accent" | "gray";

export type ColoredStatus = "unread" | "reading" | "seen" | "done" | "reference";

export type StatusColorChoice =
  | "gray"
  | "accent"
  | (typeof GRID_COLORS)[number]
  | `#${string}`;

export type StatusColorMap = Record<ColoredStatus, StatusColorChoice>;

export const COLORED_STATUSES: ReadonlyArray<{ id: ColoredStatus; label: string }> = [
  { id: "unread", label: "Unread" },
  { id: "reading", label: "Reading" },
  { id: "seen", label: "Seen" },
  { id: "done", label: "Done" },
  { id: "reference", label: "Reference" },
];

export const DEFAULT_STATUS_COLORS: StatusColorMap = {
  unread: "gray",
  reading: "orange",
  seen: "gray",
  done: "green",
  reference: "gray",
};

export const STATUS_COLOR_MODE_LABELS: Record<StatusColorMode, string> = {
  custom: "Custom per status",
  accent: "Obsidian accent for all",
  gray: "Gray for all",
};

export function isStatusColorChoice(value: unknown): value is StatusColorChoice {
  if (typeof value !== "string") return false;
  if (value === "gray" || value === "accent") return true;
  if ((GRID_COLORS as readonly string[]).includes(value)) return true;
  return isHexColor(value);
}

export function normalizeStatusColors(
  raw?: Partial<Record<ColoredStatus, string>> | null
): StatusColorMap {
  const out: StatusColorMap = { ...DEFAULT_STATUS_COLORS };
  if (!raw) return out;
  for (const { id } of COLORED_STATUSES) {
    const candidate = raw[id];
    if (isStatusColorChoice(candidate)) {
      out[id] = candidate;
    }
  }
  return out;
}

export interface ResolvedStatusStyle {
  fg: string;
  bg: string;
  border: string;
  fill: string;
  solidBg: string;
  solidFg: string;
}

function cssTokenForChoice(choice: StatusColorChoice): string | null {
  if (choice === "gray") return null;
  if (choice === "accent") return "var(--interactive-accent)";
  if (isHexColor(choice)) return choice;
  if ((GRID_COLORS as readonly string[]).includes(choice)) return `var(--color-${choice})`;
  return null;
}

/** Resolves CSS colors for one status given the active mode and custom map. */
export function resolveStatusStyle(
  status: ColoredStatus,
  mode: StatusColorMode = "custom",
  customColors?: Partial<Record<ColoredStatus, string>> | null
): ResolvedStatusStyle {
  const effectiveChoice: StatusColorChoice =
    mode === "accent"
      ? "accent"
      : mode === "gray"
        ? "gray"
        : normalizeStatusColors(customColors)[status];

  const token = cssTokenForChoice(effectiveChoice);
  if (!token) {
    return {
      fg: "var(--text-muted)",
      bg: "var(--background-secondary)",
      border: "var(--background-modifier-border)",
      fill: "var(--text-muted)",
      solidBg: "var(--background-modifier-active-hover, var(--background-modifier-hover))",
      solidFg: "var(--text-normal)",
    };
  }

  return {
    fg: token,
    bg: `color-mix(in srgb, ${token} 14%, transparent)`,
    border: `color-mix(in srgb, ${token} 34%, transparent)`,
    fill: token,
    solidBg: token,
    solidFg: effectiveChoice === "accent" ? "var(--text-on-accent)" : "#ffffff",
  };
}

/** Builds all CSS custom properties to apply on a Library view root element. */
export function buildStatusColorCssVars(
  mode: StatusColorMode = "custom",
  customColors?: Partial<Record<ColoredStatus, string>> | null
): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const { id } of COLORED_STATUSES) {
    const style = resolveStatusStyle(id, mode, customColors);
    vars[`--hub-st-${id}-fg`] = style.fg;
    vars[`--hub-st-${id}-bg`] = style.bg;
    vars[`--hub-st-${id}-border`] = style.border;
    vars[`--hub-st-${id}-fill`] = style.fill;
    vars[`--hub-st-${id}-solid-bg`] = style.solidBg;
    vars[`--hub-st-${id}-solid-fg`] = style.solidFg;
  }
  return vars;
}

export type ItemIconColorMode = "gray" | "accent" | "custom";

export type ItemIconColorMap = Record<ItemKindCode, StatusColorChoice>;

export const ITEM_ICON_KINDS: ReadonlyArray<{
  id: ItemKindCode;
  label: string;
  icon: string;
}> = [
  { id: "web", label: "Web link", icon: "globe" },
  { id: "video", label: "Video", icon: "play-circle" },
  { id: "social", label: "Social post", icon: "message-square" },
  { id: "pdf", label: "PDF", icon: "file-text" },
  { id: "epub", label: "EPUB", icon: "book-open" },
  { id: "image", label: "Image", icon: "image" },
  { id: "note", label: "Note", icon: "file" },
];

export const DEFAULT_ITEM_ICON_COLORS: ItemIconColorMap = {
  web: "gray",
  video: "gray",
  social: "gray",
  pdf: "gray",
  epub: "gray",
  image: "gray",
  note: "gray",
};

export const ITEM_ICON_COLOR_MODE_LABELS: Record<ItemIconColorMode, string> = {
  gray: "Gray for all",
  accent: "Obsidian accent for all",
  custom: "Custom per type",
};

export function normalizeItemIconColors(
  raw?: Partial<Record<ItemKindCode, string>> | null
): ItemIconColorMap {
  const out: ItemIconColorMap = { ...DEFAULT_ITEM_ICON_COLORS };
  if (!raw) return out;
  for (const { id } of ITEM_ICON_KINDS) {
    const candidate = raw[id];
    if (isStatusColorChoice(candidate)) {
      out[id] = candidate;
    }
  }
  return out;
}

/** Resolves the CSS color token for one item kind icon. */
export function resolveItemIconColor(
  kind: ItemKindCode,
  mode: ItemIconColorMode = "gray",
  customColors?: Partial<Record<ItemKindCode, string>> | null
): string {
  const choice: StatusColorChoice =
    mode === "accent"
      ? "accent"
      : mode === "gray"
        ? "gray"
        : normalizeItemIconColors(customColors)[kind];
  return cssTokenForChoice(choice) ?? "var(--text-muted)";
}

/** Builds CSS custom properties (`--hub-kind-*`) for all 7 item kind icons. */
export function buildItemIconColorCssVars(
  mode: ItemIconColorMode = "gray",
  customColors?: Partial<Record<ItemKindCode, string>> | null
): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const { id } of ITEM_ICON_KINDS) {
    vars[`--hub-kind-${id}`] = resolveItemIconColor(id, mode, customColors);
  }
  return vars;
}
