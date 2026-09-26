const AUTH_STORAGE_KEY = "darksidex_auth_session";
const CONNECTED_USERNAME_KEY = "ig_connected_username";
const ACTIVE_USERNAME_KEY = "ig_active_profile_username";

const DISPOSABLE_CACHE_PREFIXES = ["ig_cache_", "discover_feed_", "discover_stories_"];

const clearDisposableCaches = () => {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && DISPOSABLE_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix))) keys.push(key);
  }
  keys.forEach((key) => localStorage.removeItem(key));
};

const hashPart = (value: string) => {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
};

const getAuthKey = () => {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    const session = raw ? JSON.parse(raw) : null;
    return String(session?.key || "no-key").trim() || "no-key";
  } catch {
    return "no-key";
  }
};

const getAccountKey = () => {
  try {
    return (
      localStorage.getItem(CONNECTED_USERNAME_KEY) ||
      localStorage.getItem(ACTIVE_USERNAME_KEY) ||
      "default-account"
    ).toLowerCase();
  } catch {
    return "default-account";
  }
};

export const getPersistentScope = (accountOverride?: string) => {
  const account = (accountOverride || getAccountKey()).toLowerCase();
  return `k${hashPart(getAuthKey())}_a${hashPart(account)}`;
};

export const getPersistentStorageKey = (baseKey: string) => {
  const scope = getPersistentScope();
  return `${baseKey}__${scope}`;
};

export const getPersistentItem = (baseKey: string): string | null => {
  try {
    const scopedKey = getPersistentStorageKey(baseKey);
    const scoped = localStorage.getItem(scopedKey);
    if (scoped !== null) return scoped;

    const legacy = localStorage.getItem(baseKey);
    if (legacy !== null && getAccountKey() === "default-account") {
      try {
        localStorage.setItem(scopedKey, legacy);
      } catch {}
      return legacy;
    }
  } catch {}
  return null;
};

export const setPersistentItem = (baseKey: string, value: string): boolean => {
  const storageKey = getPersistentStorageKey(baseKey);
  try {
    localStorage.setItem(storageKey, value);
    return true;
  } catch (e) {
    console.warn("[PersistentStorage] First save failed; clearing disposable caches", e);
    try {
      clearDisposableCaches();
      localStorage.setItem(storageKey, value);
      return true;
    } catch (retryError) {
      console.warn("[PersistentStorage] Save retry failed:", retryError);
      return false;
    }
  }
};

export const getPersistentJson = <T,>(baseKey: string, fallback: T): T => {
  try {
    const saved = getPersistentItem(baseKey);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
};

export const setPersistentJson = (baseKey: string, value: unknown): boolean => {
  return setPersistentItem(baseKey, JSON.stringify(value));
};