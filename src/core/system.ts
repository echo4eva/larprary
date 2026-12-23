/**
 * Thin access to the host OS, desktop only.
 *
 * The bundle is CJS, so `require` here is the module-scope one Obsidian
 * provides, which resolves node builtins. On mobile it throws and every
 * caller degrades to doing nothing.
 */
export function nodeRequire(name: string): unknown {
  try {
    // Module-scope require is the only route to node builtins in Obsidian's
    // renderer: globalThis.require does not exist there, and this degrades
    // to null on mobile, which every caller treats as the tool being absent.
    // eslint-disable-next-line @typescript-eslint/no-require-imports, no-undef -- module-scope require is the only route to node builtins in the renderer; it degrades to null on mobile, which every caller treats as the tool being absent
    return require(name);
  } catch {
    return null;
  }
}

interface FsModule {
  existsSync: (path: string) => boolean;
  copyFileSync: (from: string, to: string) => void;
  mkdirSync: (path: string, options: { recursive: boolean }) => void;
}

interface OsModule {
  homedir: () => string;
}

/**
 * Whether there is a filesystem to reveal a file in and a Downloads folder
 * to put one in.
 *
 * Asking require("fs") for it is not enough: Obsidian mobile leaves a
 * module shim in place that answers for some names, and the wall was
 * offering Reveal in Finder and Export to Downloads on a phone, where
 * neither can do anything. process.versions.electron is the honest
 * question — it is only ever there in the desktop app.
 */
export function systemAvailable(): boolean {
  const versions = (window as unknown as { process?: { versions?: { electron?: string } } })
    .process?.versions;
  return Boolean(versions?.electron) && nodeRequire("fs") !== null;
}

export function downloadsDir(): string | null {
  const os = nodeRequire("os") as OsModule | null;
  const fs = nodeRequire("fs") as FsModule | null;
  if (!os || !fs) return null;

  const dir = `${os.homedir()}/Downloads`;
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return dir;
  } catch {
    return null;
  }
}

/** Copies a file into Downloads, never overwriting an existing one. */
export function copyToDownloads(absoluteSource: string, filename: string): string | null {
  const fs = nodeRequire("fs") as FsModule | null;
  const dir = downloadsDir();
  if (!fs || !dir) return null;

  const dot = filename.lastIndexOf(".");
  const stem = dot > 0 ? filename.slice(0, dot) : filename;
  const ext = dot > 0 ? filename.slice(dot) : "";

  let target = `${dir}/${filename}`;
  let n = 2;
  try {
    while (fs.existsSync(target)) {
      target = `${dir}/${stem} ${n}${ext}`;
      n++;
    }
    fs.copyFileSync(absoluteSource, target);
    return target;
  } catch {
    return null;
  }
}

export function revealInFinder(absolutePath: string): boolean {
  const electron = nodeRequire("electron") as
    | { shell?: { showItemInFolder: (p: string) => void } }
    | null;
  if (!electron?.shell) return false;
  try {
    electron.shell.showItemInFolder(absolutePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens an http(s) URL in the OS default browser, bypassing Obsidian's built-in
 * Web Viewer interception on desktop when Electron shell is available.
 */
export function openInDefaultBrowser(url: string): void {
  const electron = nodeRequire("electron") as
    | { shell?: { openExternal: (u: string) => Promise<void> | void } }
    | null;
  if (electron?.shell?.openExternal) {
    try {
      void electron.shell.openExternal(url);
      return;
    } catch {
      // fall back to window.open
    }
  }
  // The name Obsidian gives its own "Open in default browser". With any other,
  // its Web viewer may take the link, which on a phone or tablet is a browser
  // inside Obsidian that never hands a link to the app it belongs to.
  window.open(url, "_external");
}

/** How long an app has to come up before the link goes to the browser instead. */
const APP_WAIT_MS = 1500;

/**
 * Opens `address`, a link in an app's own scheme, and `url` in the browser when
 * no app answers. Nothing reports a missing app, so the sign that one came up is
 * Obsidian losing the screen or the focus. A desktop goes straight to the
 * browser.
 */
export function openInApp(address: string, url: string, win: Window): void {
  if (nodeRequire("electron")) {
    openInDefaultBrowser(url);
    return;
  }
  const doc = win.document;
  const stop = (): void => {
    win.clearTimeout(timer);
    win.removeEventListener("blur", stop);
    doc.removeEventListener("visibilitychange", stop);
  };
  const timer = win.setTimeout(() => {
    stop();
    openInDefaultBrowser(url);
  }, APP_WAIT_MS);
  win.addEventListener("blur", stop);
  doc.addEventListener("visibilitychange", stop);
  win.open(address, "_external");
}
