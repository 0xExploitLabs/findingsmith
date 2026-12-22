import "fake-indexeddb/auto";

/*
 * The demo's storage, installed before any of the app is loaded: the frame
 * shares its origin with the page, so without this the app would open the
 * visitor's own projects and settings. IndexedDB is replaced by an in-memory
 * one (the import above) and the two Web Storage areas by the maps below.
 * All of it is gone when the page is.
 */

class MemoryStorage {
  #items = new Map<string, string>();
  get length(): number {
    return this.#items.size;
  }
  clear(): void {
    this.#items.clear();
  }
  getItem(key: string): string | null {
    return this.#items.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.#items.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.#items.delete(key);
  }
  setItem(key: string, value: string): void {
    this.#items.set(key, String(value));
  }
}

for (const area of ["localStorage", "sessionStorage"] as const) {
  Object.defineProperty(window, area, { value: new MemoryStorage(), configurable: true });
}

// Moving about the app must not add steps to the visitor's Back button: the
// frame's history is part of the page's.
history.pushState = (data, unused, url) => history.replaceState(data, unused, url);
