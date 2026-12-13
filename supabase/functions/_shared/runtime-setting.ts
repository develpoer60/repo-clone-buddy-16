// Optional per-deployment override (VPS/self-hosted); the built-in value applies when unset or outside Deno.
export function runtimeSetting(name: string, fallback: string): string {
  try {
    const value = (globalThis as { Deno?: { env: { get(key: string): string | undefined } } }).Deno?.env.get(name)?.trim();
    return value || fallback;
  } catch { return fallback; }
}
