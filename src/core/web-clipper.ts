/**
 * Pure Obsidian Web Clipper template generator (schemaVersion 0.1.0).
 *
 * Regular users can point Web Clipper's Note location to the Library folder
 * (or import the default Inbox template) so every clip lands in Inbox and
 * archives media in the background. Power users can export a 1-click template
 * pre-wired for any specific category or subcategory.
 */

export interface WebClipperProperty {
  name: string;
  value: string;
  type: "text" | "multitext" | "number" | "checkbox" | "date" | "datetime";
}

export interface WebClipperTemplate {
  schemaVersion: "0.1.0";
  name: string;
  behavior: "create";
  noteNameFormat: string;
  path: string;
  noteContentFormat: string;
  properties: WebClipperProperty[];
  triggers: string[];
}

export interface WebClipperTemplateOptions {
  /** Vault clippings root folder, e.g. "Clippings". */
  clippingsFolder: string;
  /** Display name of the Inbox / home space, e.g. "Inbox". */
  homeName?: string;
  /** Category name. Omit or pass empty string for the default Inbox template. */
  grid?: string;
  /** Optional nested subcategory path within the category, e.g. "short form". */
  folder?: string;
  /** Whether the vault stores categories as subfolders inside clippingsFolder. */
  gridsFollowFolders?: boolean;
  /** Whether items filed here default to Reference status. */
  autoReference?: boolean;
  /** Default tags configured on the category/subcategory. */
  defaultTags?: readonly string[];
}

function cleanVaultPath(raw: string): string {
  return raw
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .replace(/\/{2,}/g, "/");
}

function normalizeTag(tag: string): string {
  return tag.trim().replace(/^#+/, "");
}

/**
 * Builds a ready-to-import Obsidian Web Clipper `.json` template.
 *
 * - Without `grid`: targets Inbox (only sets standard Web Clipper properties,
 *   no `grid` key, so Library files it into Inbox and archives media).
 * - With `grid` (and optional `folder`): targets that exact category/subcategory
 *   using either frontmatter keys or subfolders to match `gridsFollowFolders`.
 */
export function buildWebClipperTemplate(opts: WebClipperTemplateOptions): WebClipperTemplate {
  const root = cleanVaultPath(opts.clippingsFolder) || "Clippings";
  const grid = (opts.grid ?? "").trim();
  const folder = cleanVaultPath(opts.folder ?? "");
  const homeLabel = (opts.homeName ?? "").trim() || "Inbox";

  const label = grid
    ? folder
      ? `Library — ${grid} / ${folder}`
      : `Library — ${grid}`
    : `Library — ${homeLabel}`;

  const path =
    opts.gridsFollowFolders && grid
      ? folder
        ? `${root}/${grid}/${folder}`
        : `${root}/${grid}`
      : root;

  const tags: string[] = ["clippings"];
  for (const raw of opts.defaultTags ?? []) {
    const t = normalizeTag(raw);
    if (t && !tags.some((existing) => existing.toLowerCase() === t.toLowerCase())) {
      tags.push(t);
    }
  }

  const properties: WebClipperProperty[] = [
    { name: "title", value: "{{title}}", type: "text" },
    { name: "source", value: "{{url}}", type: "text" },
    { name: "author", value: "{{author|split:\", \"|wikilink|join}}", type: "multitext" },
    { name: "published", value: "{{published}}", type: "date" },
    { name: "created", value: "{{date}}", type: "date" },
    { name: "description", value: "{{description}}", type: "text" },
    { name: "tags", value: tags.join(", "), type: "multitext" },
  ];

  if (grid && !opts.gridsFollowFolders) {
    properties.push({ name: "grid", value: grid, type: "text" });
    if (folder) {
      properties.push({ name: "folder", value: folder, type: "text" });
    }
  }

  if (opts.autoReference) {
    properties.push({ name: "status", value: "reference", type: "text" });
  }

  return {
    schemaVersion: "0.1.0",
    name: label,
    behavior: "create",
    noteNameFormat: "{{title}}",
    path,
    noteContentFormat: "{{content}}",
    properties,
    triggers: [],
  };
}

/** Safe `.json` download filename for a Web Clipper template. */
export function webClipperFilename(templateName: string): string {
  const slug = templateName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "library-web-clipper"}-template.json`;
}
