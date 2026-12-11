/**
 * "Select game folder" -> "Save to file": writes the filter straight into
 * Documents/My Games/Path of Exile 2 (Chrome and Edge). The folder permission is kept in
 * IndexedDB, so it's one click next time. Other browsers fall back to Download.
 */
type DirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: string }) => Promise<string>;
  requestPermission?: (o: { mode: string }) => Promise<string>;
};

export const folderSupported = () => "showDirectoryPicker" in window;

function db(): Promise<IDBDatabase> {
  return new Promise((ok, bad) => {
    const r = indexedDB.open("poe2f-editor", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error ?? new Error("The browser could not open its storage"));
  });
}
async function kv<T>(mode: "get" | "put" | "delete", value?: T): Promise<T | undefined> {
  const d = await db();
  return new Promise((ok, bad) => {
    const tx = d.transaction("kv", mode === "get" ? "readonly" : "readwrite");
    const store = tx.objectStore("kv");
    const req = mode === "get" ? store.get("folder") : mode === "put" ? store.put(value, "folder") : store.delete("folder");
    req.onsuccess = () => ok(req.result as T);
    req.onerror = () => bad(req.error ?? new Error("The browser could not read its storage"));
  });
}

let cached: DirHandle | null | undefined;
export async function savedFolder(): Promise<DirHandle | null> {
  if (cached !== undefined) return cached;
  try {
    cached = ((await kv<DirHandle>("get")) as DirHandle) ?? null;
  } catch {
    cached = null;
  }
  return cached;
}

/** The browser's folder picker, starting in Documents. Throws AbortError when canceled. */
export async function pickRaw(): Promise<DirHandle> {
  const pick = (window as unknown as { showDirectoryPicker: (o: object) => Promise<DirHandle> }).showDirectoryPicker;
  return pick({ id: "poe2-filters", mode: "readwrite", startIn: "documents" });
}

/** Remember a folder for "Save to game folder". */
export async function useFolder(dir: DirHandle): Promise<DirHandle> {
  cached = dir;
  await kv("put", dir);
  return dir;
}

/** Pick a folder and remember it as is (no guidance). The guided version is gamefolder.ts. */
export async function pickFolder(): Promise<DirHandle> {
  return useFolder(await pickRaw());
}

export const GAME_FOLDER = "Path of Exile 2";

/**
 * Players often pick Documents or My Games instead of the game's own folder: walk down to
 * "Path of Exile 2" when it is inside. `found` says whether we ended in a folder of that name.
 */
export async function findGameFolder(dir: DirHandle): Promise<{ dir: DirHandle; found: boolean }> {
  const child = async (d: DirHandle, name: string) => { try { return (await d.getDirectoryHandle(name)) as DirHandle; } catch { return null; } };
  if (dir.name === GAME_FOLDER) return { dir, found: true };
  const direct = await child(dir, GAME_FOLDER);
  if (direct) return { dir: direct, found: true };
  const games = dir.name === "My Games" ? dir : await child(dir, "My Games");
  const inGames = games && (await child(games, GAME_FOLDER));
  if (inGames) return { dir: inGames, found: true };
  return { dir, found: false };
}

export async function forgetFolder(): Promise<void> {
  cached = null;
  await kv("delete");
}

export async function saveToFolder(fileName: string, text: string): Promise<string> {
  let dir = await savedFolder();
  if (!dir) dir = await pickFolder();
  if (dir.queryPermission && (await dir.queryPermission({ mode: "readwrite" })) !== "granted") {
    if (!dir.requestPermission || (await dir.requestPermission({ mode: "readwrite" })) !== "granted") throw new Error("No permission to write to the folder");
  }
  const file = await dir.getFileHandle(fileName, { create: true });
  const w = await file.createWritable();
  await w.write(text);
  await w.close();
  return dir.name;
}
