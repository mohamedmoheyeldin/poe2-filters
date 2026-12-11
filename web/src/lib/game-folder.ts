/**
 * "Save to game folder" on the website: writes a .filter file straight into
 * Documents/My Games/Path of Exile 2 (Chrome and Edge). It shares the remembered folder with the
 * editor (same IndexedDB store as cloud/src/editor/folder.ts), so a player who picked the folder
 * once, anywhere on the site, saves with one click from then on.
 */
type DirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: string }) => Promise<string>;
  requestPermission?: (o: { mode: string }) => Promise<string>;
};

export const GAME_FOLDER = "Path of Exile 2";
export const folderSupported = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

function db(): Promise<IDBDatabase> {
  return new Promise((ok, bad) => {
    const r = indexedDB.open("poe2f-editor", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error ?? new Error("The browser could not open its storage"));
  });
}

async function kv(mode: "get" | "put", value?: DirHandle): Promise<DirHandle | undefined> {
  const d = await db();
  return new Promise((ok, bad) => {
    const tx = d.transaction("kv", mode === "get" ? "readonly" : "readwrite");
    const store = tx.objectStore("kv");
    const req = mode === "get" ? store.get("folder") : store.put(value, "folder");
    req.onsuccess = () => ok(mode === "get" ? (req.result as DirHandle | undefined) : value);
    req.onerror = () => bad(req.error ?? new Error("The browser could not read its storage"));
  });
}

export async function savedFolderName(): Promise<string | null> {
  try {
    return (await kv("get"))?.name ?? null;
  } catch {
    return null;
  }
}

/** Walks from Documents or My Games down to "Path of Exile 2" when the player picked a parent. */
async function findGameFolder(dir: DirHandle): Promise<DirHandle> {
  const child = async (d: DirHandle, name: string) => { try { return (await d.getDirectoryHandle(name)) as DirHandle; } catch { return null; } };
  if (dir.name === GAME_FOLDER) return dir;
  const direct = await child(dir, GAME_FOLDER);
  if (direct) return direct;
  const games = dir.name === "My Games" ? dir : await child(dir, "My Games");
  return (games && (await child(games, GAME_FOLDER))) || dir;
}

/** Writes the file, asking for the folder the first time. Returns the folder's name. Throws AbortError when canceled. */
export async function saveToGameFolder(fileName: string, text: string): Promise<string> {
  let dir = await kv("get").catch(() => undefined);
  if (!dir) {
    const pick = (window as unknown as { showDirectoryPicker: (o: object) => Promise<DirHandle> }).showDirectoryPicker;
    dir = await findGameFolder(await pick({ id: "poe2-filters", mode: "readwrite", startIn: "documents" }));
    await kv("put", dir).catch(() => undefined);
  }
  if (dir.queryPermission && (await dir.queryPermission({ mode: "readwrite" })) !== "granted") {
    if (!dir.requestPermission || (await dir.requestPermission({ mode: "readwrite" })) !== "granted") throw new Error("The browser didn't allow writing to that folder");
  }
  const file = await dir.getFileHandle(fileName, { create: true });
  const w = await file.createWritable();
  await w.write(text);
  await w.close();
  return dir.name;
}

/** The file name the server would give the download. */
export const filterFileName = (name: string) => `${name.replace(/[^\w .()-]/g, "_").trim() || "filter"}.filter`;
