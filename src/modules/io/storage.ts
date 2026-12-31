// IndexedDB storage, separate for each browser tab.
const STALE_MS = 7 * 24 * 60 * 60 * 1000;
const NAMES = ["projects", "instance", "seen"];

//#region public interface
export async function save(key: string, value: unknown) {
  const id = await tab;
  await put(`${id}:${key}`, value);
  await put(`${id}:seen`, Date.now());
}
export async function load<T>(key: string) {
  return get<T>(`${await tab}:${key}`);
}
export async function clearAll() {
  const id = await tab;
  for (const name of NAMES) await remove(`${id}:${name}`);
}
//#endregion

// use data persistence
const opened = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open("fox-engine-web", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("state");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

//#region data persistence operations (internal)
async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const tx = (await opened).transaction("state", mode);
  const request = action(tx.objectStore("state"));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(request.result as T);
    tx.onabort = () => reject(tx.error);
  });
}
const get = <T>(key: string) => run<T | undefined>("readonly", (s) => s.get(key));
const put = (key: string, value: unknown) => run<void>("readwrite", (s) => s.put(value, key));
const remove = (key: string) => run<void>("readwrite", (s) => s.delete(key));
//#endregion

//#region data ownership lock
//Hold a lock for as long as this page is open. False if another tab has it.
const lock = (id: string) => new Promise<boolean>((resolve) => {
  navigator.locks.request(`fox-tab:${id}`, { ifAvailable: true }, (held) => {
    resolve(held !== null);
    return held ? new Promise<never>(() => {}) : undefined;
  });
});

async function claimTab(): Promise<string> {
  const previous = sessionStorage.getItem("fox-tab");
  if (previous && (await lock(previous))) return previous;

  // New tab, or a duplicate of an open one: take a new ID.
  const id = crypto.randomUUID();
  await lock(id);
  if (previous) {
    for (const name of NAMES) {
      const value = await get(`${previous}:${name}`);
      if (value !== undefined) await put(`${id}:${name}`, value);
    }
  }
  sessionStorage.setItem("fox-tab", id);
  return id;
}
//#endregion

//#region data cleanup
// Delete data from tabs that are closed and haven't saved for a week. */
async function removeStale() {
  const keys = await run<string[]>("readonly", (s) => s.getAllKeys());
  const open = new Set((await navigator.locks.query()).held?.map((l) => l.name));
  for (const key of keys.filter((k) => k.endsWith(":seen"))) {
    const id = key.slice(0, -":seen".length);
    const seen = await get<number>(key);
    if (open.has(`fox-tab:${id}`) || Date.now() - (seen ?? 0) < STALE_MS) continue;
    for (const name of NAMES) await remove(`${id}:${name}`);
  }
}

const tab = claimTab();
tab.then(removeStale).catch(console.warn);
//#endregion

