/**
 * What the tag field offers while something is typed into it.
 *
 * Pure: the shell counts the values and draws the list, this decides what is on
 * it and in which order.
 */

export interface KnownValue {
  value: string;
  /** How many notes have it. */
  count: number;
}

export interface Suggestions {
  options: KnownValue[];
  /** What was typed, when nothing known is spelled that way: a new value. */
  create: string | null;
}

/** How well a value answers what was typed: lower is better, null is not at all. */
function rank(value: string, typed: string): number | null {
  const at = value.toLowerCase().indexOf(typed);
  if (at < 0) return null;
  if (at === 0) return value.length === typed.length ? 0 : 1;
  // `project/library` answers `lib` better than `calibration` does.
  return /[/\-_\s]/.test(value[at - 1]) ? 2 : 3;
}

/**
 * The values to offer for `typed`, best match first and then the most used,
 * without the ones already `chosen`. With nothing typed it is the most used.
 */
export function suggestValues(
  known: readonly KnownValue[],
  chosen: ReadonlySet<string>,
  typed: string,
  limit: number
): Suggestions {
  const query = typed.toLowerCase();
  const found: Array<KnownValue & { rank: number }> = [];
  for (const entry of known) {
    if (chosen.has(entry.value)) continue;
    const r = rank(entry.value, query);
    if (r !== null) found.push({ ...entry, rank: query ? r : 0 });
  }
  found.sort((a, b) => a.rank - b.rank || b.count - a.count || a.value.localeCompare(b.value));

  const same = (value: string): boolean => value.toLowerCase() === query;
  const exists = known.some((entry) => same(entry.value)) || [...chosen].some(same);
  return {
    options: found.slice(0, limit).map(({ value, count }) => ({ value, count })),
    create: query && !exists ? typed : null,
  };
}

/**
 * The values in what was typed. A comma ends one. A tag has no `#` in a note's
 * properties, and Obsidian does not accept a space in one, so it is a hyphen.
 */
export function typedValues(raw: string, isTag: boolean): string[] {
  return raw
    .split(",")
    .map((part) => part.trim())
    .map((part) => (isTag ? part.replace(/^#+/, "").replace(/\s+/g, "-") : part))
    .filter(Boolean);
}

/** `typed` as it is already spelled somewhere, so `Design` does not join `design`. */
export function knownSpelling(known: readonly KnownValue[], typed: string): string {
  const query = typed.toLowerCase();
  return known.find((entry) => entry.value.toLowerCase() === query)?.value ?? typed;
}

/** A tag as it is compared: without its mark, in one case. */
const bare = (tag: string): string => tag.trim().replace(/^#+/, "").toLowerCase();

/** The tags a frontmatter value holds, as they are written. */
function tagsIn(held: unknown): string[] {
  const list = Array.isArray(held) ? held : typeof held === "string" ? [held] : [];
  return list.map((tag) => String(tag).trim()).filter(Boolean);
}

/** The two lists an item's tags are read from; undefined for a key it has not got. */
export interface TagLists {
  tags: unknown;
  categories: unknown;
}

/**
 * An item's lists after a change to its tags. What is removed leaves both,
 * since either is shown as a tag of the item; what is added goes to `tags`,
 * unless one of them holds it already. A list left empty is undefined, for
 * its key to be taken out.
 */
export function changeTags(
  held: TagLists,
  add: readonly string[],
  remove: readonly string[]
): TagLists {
  const gone = new Set(remove.map(bare));
  const keep = (value: unknown): string[] => tagsIn(value).filter((tag) => !gone.has(bare(tag)));
  const categories = keep(held.categories);
  const there = new Set(categories.map(bare));
  const more = add.map((tag) => tag.trim().replace(/^#+/, "")).filter((tag) => tag && !there.has(bare(tag)));
  const tags = withTags(keep(held.tags), more);
  return {
    tags: tags.length > 0 ? tags : undefined,
    // Left as it was written unless something came out of it.
    categories:
      categories.length === tagsIn(held.categories).length
        ? held.categories
        : categories.length > 0
          ? categories
          : undefined,
  };
}

/** A note's `tags` with more added: each once, however it was spelled or written. */
export function withTags(held: unknown, more: readonly string[]): string[] {
  const tags = tagsIn(held);
  const seen = new Set(tags.map(bare));
  for (const tag of more) {
    if (seen.has(bare(tag))) continue;
    seen.add(bare(tag));
    tags.push(tag);
  }
  return tags;
}
