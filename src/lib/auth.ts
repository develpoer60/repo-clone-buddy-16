/**
 * Authentication & License Key System
 * Uses Lovable Cloud Edge Functions for validation.
 */

const AUTH_STORAGE_KEY = "darksidex_auth_session";
const DEVICE_ID_KEY = "darksidex_device_id";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

function getEdgeFunctionUrl(name: string): string {
  return `${SUPABASE_URL}/functions/v1/${name}`;
}

// ==================== DEVICE FINGERPRINT ====================

export function getDeviceFingerprint(): string {
    const existingId = localStorage.getItem(DEVICE_ID_KEY);
    if (existingId) return existingId;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (ctx) {
        ctx.textBaseline = "top";
        ctx.font = "14px Arial";
        ctx.fillText("fingerprint", 2, 2);
    }
    const canvasHash = canvas.toDataURL().slice(-50);

    const components = [
        navigator.userAgent,
        navigator.language,
        screen.width + "x" + screen.height,
        screen.colorDepth.toString(),
        new Date().getTimezoneOffset().toString(),
        navigator.hardwareConcurrency?.toString() || "0",
        (navigator as any).deviceMemory?.toString() || "0",
        navigator.platform || "",
        canvasHash,
    ];

    let hash = 0;
    const str = components.join("|");
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = (hash << 5) - hash + char;
        hash |= 0;
    }
    const newId = "DX-" + Math.abs(hash).toString(36).toUpperCase().padStart(8, "0");
    localStorage.setItem(DEVICE_ID_KEY, newId);
    return newId;
}

// ==================== SESSION MANAGEMENT ====================

interface AuthSession {
    key: string;
    deviceFingerprint: string;
    loginAt: string;
}

export function getAuthSession(): AuthSession | null {
    try {
        const raw = localStorage.getItem(AUTH_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

export function saveAuthSession(session: AuthSession) {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export function clearAuthSession() {
    // Fire-and-forget backend logout: deactivate every access_key locked
    // to this device fingerprint so the user MUST pay again to log back in.
    try {
        const fp = localStorage.getItem(DEVICE_ID_KEY);
        if (fp) {
            fetch(getEdgeFunctionUrl("logout-device"), {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
                    apikey: SUPABASE_ANON_KEY,
                },
                body: JSON.stringify({ device_fp: fp }),
                keepalive: true,
            }).catch(() => {});
        }
    } catch {
        // ignore — logout still proceeds locally
    }
    localStorage.removeItem(AUTH_STORAGE_KEY);
}

// ==================== TELEGRAM ALERT ====================

export async function sendTelegramAlert(opts: { action: string; username?: string }) {
    try {
        const session = getAuthSession();
        const key = session?.key || "Unknown";
        const deviceFP = session?.deviceFingerprint || getDeviceFingerprint();

        let ipInfo: any = { ip: "Unknown", city: "Unknown", country_name: "Unknown" };
        try {
            const geoRes = await fetch("https://ipapi.co/json/");
            if (geoRes.ok) ipInfo = await geoRes.json();
        } catch {}

        const timeStr = new Date().toLocaleString();
        const target = opts.username ? `@${opts.username}` : "-";
        const message = `🔎 <b>${opts.action}</b>
────────────────
🎯 <b>Target:</b> <code>${target}</code>
🔑 <b>Key:</b> <code>${key}</code>
📍 <b>Location:</b> ${ipInfo.city}, ${ipInfo.country_name}
🌐 <b>IP:</b> <a href="http://ip-api.com/#${ipInfo.ip}">${ipInfo.ip}</a>
📱 <b>Device:</b> <code>${deviceFP}</code>
⏱ <b>Time:</b> ${timeStr}
────────────────
Powered by DarkSideX 🚀`;

        await fetch(getEdgeFunctionUrl("telegram"), {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
            },
            body: JSON.stringify({ text: message }),
        });
    } catch (e) {
        console.error("Failed to send telegram alert:", e);
    }
}

// ==================== LOGIN VALIDATION ====================

export type LoginResult =
    | { success: true }
    | { success: false; error: string };

export async function validateAndLogin(accessKey: string): Promise<LoginResult> {
    const normalizedKey = accessKey.trim();

    if (!normalizedKey) {
        return { success: false, error: "Please enter your access key." };
    }

    try {
        const deviceFP = getDeviceFingerprint();

        const result = await fetch(getEdgeFunctionUrl("check-key-status"), {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
            },
            body: JSON.stringify({
                key: normalizedKey,
                deviceFingerprint: deviceFP,
            }),
        });

        const data = await result.json();

        if (result.ok && data.valid) {
            saveAuthSession({
                key: normalizedKey,
                deviceFingerprint: deviceFP,
                loginAt: new Date().toISOString(),
            });

            return { success: true };
        }

        return { success: false, error: data.error || "Login failed. Please try again." };
    } catch (err: any) {
        console.error("[Auth] Login error:", err);
        return { success: false, error: "Server error. Please try again." };
    }
}

export function isAuthenticated(): boolean {
    const session = getAuthSession();
    return !!session;
}

export async function isAuthenticatedAsync(): Promise<boolean> {
    return isAuthenticated();
}

export async function getYoutubeUrl(): Promise<string> {
    return "https://www.youtube.com/embed/pYfpNRmoRC0?rel=0&modestbranding=1&showinfo=0";
}
