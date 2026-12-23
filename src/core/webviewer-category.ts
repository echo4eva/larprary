import { appName } from "./app-name";
import { folderDepth, folderLeafName, orderFoldersTree } from "./folders";
import type { ClippingRecord } from "./scan";
import type { GokoSettings } from "./settings";
import { isSmartGrid } from "./spaces";

export interface CategoryChoice {
  gridName: string;
  folderName: string;
  /** Display label for menu item (indented with ↳ when nested). */
  label: string;
  depth: number;
  icon: string;
  color?: string;
  isInbox: boolean;
}

export interface WebViewerButtonView {
  label: string;
  icon: string;
  color?: string;
  saved: boolean;
  tooltip: string;
}

/** Only real web pages (http/https) can be clipped into a Library category. */
export function isCategorizableUrl(url: string): boolean {
  return /^https?:\/\/[^/\s]+/i.test((url || "").trim());
}

/**
 * Builds the flat ordered list of categories and nested subcategories shown in
 * the Web Viewer "Add to category" menu, along with whether any custom category
 * exists yet.
 */
export function buildCategoryChoices(
  settings: Pick<GokoSettings, "grids" | "folders" | "homeGridName" | "homeGridIcon">
): { hasCustomCategories: boolean; choices: CategoryChoice[] } {
  const homeName = settings.homeGridName || "Inbox";
  const manualGrids = settings.grids.filter((g) => !isSmartGrid(g));
  const inboxNested = orderFoldersTree(
    settings.folders.filter((f) => f.grid === "").map((folder) => ({ folder }))
  );

  const hasCustomCategories = manualGrids.length > 0 || inboxNested.length > 0;
  const choices: CategoryChoice[] = [];

  for (const grid of manualGrids) {
    choices.push({
      gridName: grid.name,
      folderName: "",
      label: grid.name,
      depth: 0,
      icon: grid.icon || "layout-grid",
      color: grid.color,
      isInbox: false,
    });
    const nested = orderFoldersTree(
      settings.folders.filter((f) => f.grid === grid.name).map((folder) => ({ folder }))
    );
    for (const { folder } of nested) {
      const depth = folderDepth(folder.name) + 1;
      const indent = "\u00a0\u00a0".repeat(depth);
      choices.push({
        gridName: grid.name,
        folderName: folder.name,
        label: `${indent}\u21b3 ${folderLeafName(folder.name)}`,
        depth,
        icon: folder.icon || "folder",
        color: folder.color || grid.color,
        isInbox: false,
      });
    }
  }

  for (const { folder } of inboxNested) {
    const depth = folderDepth(folder.name);
    const indent = depth > 0 ? `${"\u00a0\u00a0".repeat(depth)}\u21b3 ` : "";
    choices.push({
      gridName: homeName,
      folderName: folder.name,
      label: `${indent}${folderLeafName(folder.name)}`,
      depth,
      icon: folder.icon || "folder",
      color: folder.color,
      isInbox: false,
    });
  }

  choices.push({
    gridName: homeName,
    folderName: "",
    label: homeName,
    depth: 0,
    icon: settings.homeGridIcon || "inbox",
    isInbox: true,
  });

  return { hasCustomCategories, choices };
}

/**
 * Computes the label, icon, optional custom icon tint, saved state, and tooltip
 * for the Web Viewer "Add to category" button for the current page.
 */
export function describeWebViewerButton(
  record: ClippingRecord | null,
  settings: Pick<GokoSettings, "grids" | "folders" | "homeGridName">,
  busy: boolean
): WebViewerButtonView {
  if (busy) {
    return {
      label: "Adding\u2026",
      icon: "loader-2",
      saved: false,
      tooltip: "Saving page to category\u2026",
    };
  }

  const homeName = settings.homeGridName || "Inbox";
  const grid = record?.grid || "";
  const folder = record?.folder || "";
  const hasAssignedCategory = Boolean(record && ((grid && grid !== homeName) || folder));

  if (record && hasAssignedCategory) {
    const gridDef = settings.grids.find((g) => g.name === grid);
    const gridKey = grid === homeName ? "" : grid;
    const folderDef = folder
      ? settings.folders.find((f) => f.grid === gridKey && f.name === folder)
      : undefined;
    const displayLabel = folder ? folderLeafName(folder) : grid;
    const fullPath = folder
      ? grid && grid !== homeName
        ? `${grid} / ${folder}`
        : folder
      : grid;
    return {
      label: displayLabel,
      icon: folderDef?.icon || gridDef?.icon || (folder ? "folder" : "layout-grid"),
      color: folderDef?.color || gridDef?.color,
      saved: true,
      tooltip: `In ${fullPath} \u2014 click to change category`,
    };
  }

  return {
    label: "Add to category",
    icon: "folder-plus",
    saved: false,
    tooltip: record
      ? `In ${homeName} \u2014 click to add to a category`
      : `Add this page to a ${appName()} category`,
  };
}
