/**
 * Tiny key-value adapter so race records can persist in the browser
 * and still run under Node/Vitest without `localStorage`.
 */

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createMemoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string): string | null {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
    removeItem(key: string): void {
      data.delete(key);
    },
  };
}

export function createBrowserStore(): KeyValueStore {
  try {
    const storage = globalThis.localStorage;
    if (storage) {
      return {
        getItem(key: string): string | null {
          return storage.getItem(key);
        },
        setItem(key: string, value: string): void {
          storage.setItem(key, value);
        },
        removeItem(key: string): void {
          storage.removeItem(key);
        },
      };
    }
  } catch {
    // Private-mode or missing DOM: fall through to memory.
  }
  return createMemoryStore();
}

export function readJson(store: KeyValueStore, key: string): unknown {
  const raw = store.getItem(key);
  if (raw == null || raw === "") return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export function writeJson(store: KeyValueStore, key: string, value: unknown): void {
  store.setItem(key, JSON.stringify(value));
}
