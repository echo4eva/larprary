/**
 * Where a saved view belongs, kept true as categories are renamed and moved.
 * Pure, so the settings, the shared file and the wall answer it the same way.
 */

import type { SavedBasesView, ViewPlace } from "./bases-filter";
import type { FolderSpace } from "./folders";

/** A copy that shares nothing with the view it was made from. */
export function copySavedView(view: SavedBasesView): SavedBasesView {
  const copy: SavedBasesView = {
    id: view.id,
    name: view.name,
    filter: { match: view.filter.match, rules: view.filter.rules.map((rule) => ({ ...rule })) },
  };
  if (view.place) copy.place = { ...view.place };
  return copy;
}

/**
 * The category a view opens in, or null for the whole library: a view made
 * there, one saved before views kept their category, or one whose category has
 * gone. A subcategory that has gone leaves its category.
 */
export function standingPlace(
  view: SavedBasesView,
  grids: readonly { name: string }[],
  folders: readonly FolderSpace[]
): ViewPlace | null {
  const place = view.place;
  if (!place) return null;
  if (place.grid !== "" && !grids.some((grid) => grid.name === place.grid)) return null;
  const stands = folders.some((f) => f.grid === place.grid && f.name === place.folder);
  return { grid: place.grid, folder: stands ? place.folder : "" };
}

/**
 * Where a place is after a category or a subcategory went from `from` to
 * `to`, by a rename or a move. What is below it goes along. Null for a place
 * that is elsewhere and stays as it is.
 */
export function carriedPlace(place: ViewPlace, from: ViewPlace, to: ViewPlace): ViewPlace | null {
  if (place.grid !== from.grid) return null;
  let below = place.folder;
  if (from.folder !== "") {
    if (place.folder !== from.folder && !place.folder.startsWith(`${from.folder}/`)) return null;
    below = place.folder.slice(from.folder.length + 1);
  }
  return { grid: to.grid, folder: [to.folder, below].filter(Boolean).join("/") };
}

/** The views with those in a place that went elsewhere taken along. */
export function repointViews(
  views: readonly SavedBasesView[],
  from: ViewPlace,
  to: ViewPlace
): SavedBasesView[] {
  return views.map((view) => {
    const place = view.place && carriedPlace(view.place, from, to);
    return place ? { ...view, place } : view;
  });
}
