/**
 * Where a saved view belongs, kept true as categories are renamed and moved.
 * Pure, so the settings, the shared file and the wall answer it the same way.
 */

import type { BasesFilterGroup, SavedBasesView, ViewPlace } from "./bases-filter";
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

/** A place as a filter on the category names it: `Craft / Papers`. */
function placeLabel(place: ViewPlace, home: string): string {
  if (place.grid && place.folder) return `${place.grid} / ${place.folder}`;
  return place.grid || place.folder || home;
}

/**
 * A category filter's value after `from` went to `to`, with what is below it.
 * Compared without case, as the filter does. Unchanged when it names another.
 */
function carriedLabel(value: string, from: ViewPlace, to: ViewPlace, home: string): string {
  const typed = value.trim();
  const was = placeLabel(from, home);
  if (typed.toLowerCase() === was.toLowerCase()) return placeLabel(to, home);
  // The inbox does not head the names of the subcategories in it.
  if (!from.grid && !from.folder) return value;
  const above = `${was}${from.folder ? "/" : " / "}`;
  if (!typed.toLowerCase().startsWith(above.toLowerCase())) return value;
  const folder = [to.folder, typed.slice(above.length)].filter(Boolean).join("/");
  return placeLabel({ grid: to.grid, folder }, home);
}

/**
 * A filter whose rules on the category follow it where it went. Only those
 * that name a whole category: `contains` looks for a piece of text, which is
 * as true of other categories as it was of this one.
 */
export function repointFilter(
  filter: BasesFilterGroup,
  from: ViewPlace,
  to: ViewPlace,
  home: string
): BasesFilterGroup {
  let changed = false;
  const rules = filter.rules.map((rule) => {
    if (rule.field !== "category" || (rule.op !== "is" && rule.op !== "is-not")) return rule;
    const value = carriedLabel(rule.value, from, to, home);
    if (value === rule.value) return rule;
    changed = true;
    return { ...rule, value };
  });
  return changed ? { ...filter, rules } : filter;
}

/** The views with those in a place that went elsewhere, or that filter on it, taken along. */
export function repointViews(
  views: readonly SavedBasesView[],
  from: ViewPlace,
  to: ViewPlace,
  home: string
): SavedBasesView[] {
  return views.map((view) => {
    const place = view.place && carriedPlace(view.place, from, to);
    const filter = repointFilter(view.filter, from, to, home);
    if (!place && filter === view.filter) return view;
    return place ? { ...view, filter, place } : { ...view, filter };
  });
}
