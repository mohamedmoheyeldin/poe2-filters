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
    r.onerror = () => bad(r.error);
  });
}
async function kv<T>(mode: "get" | "put" | "delete", value?: T): Promise<T | undefined> {
  const d = await db();
  return new Promise((ok, bad) => {
    const tx = d.transaction("kv", mode === "get" ? "readonly" : "readwrite");
    const store = tx.objectStore("kv");
    const req = mode === "get" ? store.get("folder") : mode === "put" ? store.put(value, "folder") : store.delete("folder");
    req.onsuccess = () => ok(req.result as T);
    req.onerror = () => bad(req.error);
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

export async function pickFolder(): Promise<DirHandle> {
  const pick = (window as unknown as { showDirectoryPicker: (o: object) => Promise<DirHandle> }).showDirectoryPicker;
  const dir = await pick({ id: "poe2-filters", mode: "readwrite", startIn: "documents" });
  cached = dir;
  await kv("put", dir);
  return dir;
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
