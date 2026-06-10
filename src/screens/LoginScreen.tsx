import { useState, useEffect } from "react";
import { ArrowRight, AlertTriangle, Check, Crown, Sparkles, Zap, X } from "lucide-react";
import { validateAndLogin, getDeviceFingerprint, saveAuthSession } from "@/lib/auth";
import PaymentModal from "@/components/PaymentModal";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

interface LoginScreenProps {
    onLoginSuccess: () => void;
}

type PlanCard = {
    id: string;
    days: number;
    label: string;
    price: number;
    perDay: string;
    tag?: string;
    badge?: string;
    highlight?: boolean;
};

const PLANS: PlanCard[] = [
    { id: "1", days: 1, label: "1 Day Pass", price: 100, perDay: "₹100 / day", tag: "Try it out" },
    { id: "7", days: 7, label: "7 Days", price: 500, perDay: "₹71 / day", tag: "Most Popular", badge: "POPULAR", highlight: true },
    { id: "30", days: 30, label: "30 Days", price: 1000, perDay: "₹33 / day", tag: "Best Value" },
];

const FEATURES = [
    "Unlock full Instagram insights",
    "Reels, posts & story analytics",
    "Audience & growth breakdowns",
    "Locked to your device — secure",
    "Instant access after payment",
];

const LoginScreen = ({ onLoginSuccess }: LoginScreenProps) => {
    const [deviceId, setDeviceId] = useState("");
    const [payOpen, setPayOpen] = useState(false);
    const [payPlanId, setPayPlanId] = useState<string | undefined>(undefined);
    const [keyModalOpen, setKeyModalOpen] = useState(false);
    const [key, setKey] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const fp = getDeviceFingerprint();
        setDeviceId(fp);
        // Silent re-claim: if this device already paid before, log in
        // automatically even after a logout.
        (async () => {
            try {
                const res = await fetch(`${SUPABASE_URL}/functions/v1/claim-key-by-phone`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
                    body: JSON.stringify({ device_fp: fp }),
                });
                const data = await res.json();
                if (data?.found && data.key) {
                    saveAuthSession({
                        key: data.key,
                        deviceFingerprint: fp,
                        loginAt: new Date().toISOString(),
                    });
                    onLoginSuccess();
                }
            } catch {
                // ignore — user can still pay/enter key
            }
        })();
    }, [onLoginSuccess]);

    const handleLogin = async () => {
        if (!key.trim()) {
            setError("Please enter your access key.");
            return;
        }
        setLoading(true);
        setError("");
        const result = await validateAndLogin(key.trim());
        setLoading(false);
        if (result.success) {
            onLoginSuccess();
        } else {
            setError("error" in result ? result.error : "Login failed");
        }
    };

    return (
        <div
            className="fixed inset-0 z-[99999] overflow-y-auto"
            style={{
                background:
                    "linear-gradient(180deg, #ffffff 0%, #f4f8fd 38%, #e8f0fb 100%)",
            }}
        >
            <div className="min-h-full flex flex-col items-center px-5 pt-10 pb-10">
                {/* ── Hero / Brand ── */}
                <div className="flex flex-col items-center max-w-md w-full">
                    <div
                        className="relative w-[84px] h-[84px] rounded-[22px] flex items-center justify-center mb-5"
                        style={{
                            background:
                                "linear-gradient(135deg, #f58529 0%, #dd2a7b 45%, #8134af 75%, #515bd4 100%)",
                            boxShadow: "0 14px 30px -8px rgba(221,42,123,0.45)",
                        }}
                    >
                        <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="2" y="2" width="20" height="20" rx="5" />
                            <circle cx="12" cy="12" r="5" />
                            <circle cx="17.5" cy="6.5" r="1.2" fill="white" stroke="none" />
                        </svg>
                        <div
                            className="absolute -top-1 -right-1 w-7 h-7 rounded-full flex items-center justify-center"
                            style={{ background: "#0a2540", boxShadow: "0 4px 10px rgba(10,37,64,0.25)" }}
                        >
                            <Crown size={14} color="#ffd166" strokeWidth={2.4} />
                        </div>
                    </div>

                    <h1
                        style={{
                            fontFamily: "'Segoe UI', -apple-system, sans-serif",
                            fontSize: "30px",
                            fontWeight: 800,
                            color: "#0a2540",
                            letterSpacing: "-0.6px",
                        }}
                    >
                        Real Insights <span style={{ color: "#dd2a7b" }}>Pro</span>
                    </h1>
                    <p
                        className="mt-2 text-center"
                        style={{ fontSize: "14px", color: "#5a6b80", lineHeight: 1.5, maxWidth: 320 }}
                    >
                        Premium Instagram analytics. Unlock advanced insights for your account in seconds.
                    </p>

                    {/* Feature pills */}
                    <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                        {["Reels", "Audience", "Growth", "Stories"].map((f) => (
                            <span
                                key={f}
                                style={{
                                    fontSize: "11px",
                                    fontWeight: 600,
                                    color: "#0a2540",
                                    padding: "5px 10px",
                                    background: "#ffffff",
                                    border: "1px solid #e6eef7",
                                    borderRadius: "999px",
                                }}
                            >
                                {f}
                            </span>
                        ))}
                    </div>
                </div>

                {/* ── Plan Cards ── */}
                <div className="w-full max-w-md mt-7 space-y-3">
                    {PLANS.map((p) => (
                        <button
                            key={p.id}
                            onClick={() => { setPayPlanId(p.id); setPayOpen(true); }}
                            className="w-full text-left relative transition-all active:scale-[0.99]"
                            style={{
                                background: p.highlight
                                    ? "linear-gradient(135deg, #ffffff 0%, #fff5fa 100%)"
                                    : "#ffffff",
                                border: p.highlight ? "1.5px solid #dd2a7b" : "1px solid #e6eef7",
                                borderRadius: "18px",
                                padding: "16px 18px",
                                boxShadow: p.highlight
                                    ? "0 12px 28px -10px rgba(221,42,123,0.30)"
                                    : "0 4px 14px rgba(10,37,64,0.04)",
                            }}
                        >
                            {p.badge && (
                                <span
                                    className="absolute -top-2 right-4"
                                    style={{
                                        fontSize: "10px",
                                        fontWeight: 800,
                                        letterSpacing: "1px",
                                        color: "white",
                                        padding: "4px 10px",
                                        borderRadius: "999px",
                                        background:
                                            "linear-gradient(90deg, #f58529 0%, #dd2a7b 60%, #8134af 100%)",
                                        boxShadow: "0 4px 10px rgba(221,42,123,0.35)",
                                    }}
                                >
                                    {p.badge}
                                </span>
                            )}
                            <div className="flex items-center gap-3">
                                <div
                                    style={{
                                        width: 44,
                                        height: 44,
                                        borderRadius: 12,
                                        background: p.highlight
                                            ? "linear-gradient(135deg, #dd2a7b 0%, #8134af 100%)"
                                            : "#eef4fc",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        flexShrink: 0,
                                    }}
                                >
                                    {p.id === "30" ? (
                                        <Crown size={20} color={p.highlight ? "white" : "#1877f2"} strokeWidth={2.2} />
                                    ) : p.id === "7" ? (
                                        <Sparkles size={20} color={p.highlight ? "white" : "#1877f2"} strokeWidth={2.2} />
                                    ) : (
                                        <Zap size={20} color={p.highlight ? "white" : "#1877f2"} strokeWidth={2.2} />
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-baseline gap-2">
                                        <span style={{ fontSize: "16px", fontWeight: 800, color: "#0a2540" }}>
                                            {p.label}
                                        </span>
                                        {p.tag && (
                                            <span style={{ fontSize: "11px", color: "#7b8a9b", fontWeight: 500 }}>
                                                · {p.tag}
                                            </span>
                                        )}
                                    </div>
                                    <p style={{ fontSize: "12px", color: "#7b8a9b", marginTop: 2 }}>
                                        {p.perDay} · auto-login after payment
                                    </p>
                                </div>
                                <div className="text-right">
                                    <div style={{ fontSize: "20px", fontWeight: 800, color: "#0a2540", lineHeight: 1 }}>
                                        ₹{p.price}
                                    </div>
                                    <div style={{ fontSize: "10px", color: "#7b8a9b", marginTop: 4, fontWeight: 600, letterSpacing: ".5px" }}>
                                        ONE-TIME
                                    </div>
                                </div>
                            </div>
                        </button>
                    ))}
                </div>

                {/* ── Primary CTA ── */}
                <button
                    onClick={() => { setPayPlanId(undefined); setPayOpen(true); }}
                    className="w-full max-w-md mt-5 flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
                    style={{
                        padding: "16px",
                        borderRadius: "14px",
                        border: "none",
                        background:
                            "linear-gradient(90deg, #f58529 0%, #dd2a7b 50%, #8134af 100%)",
                        color: "#fff",
                        fontSize: "16px",
                        fontWeight: 700,
                        boxShadow: "0 14px 30px -10px rgba(221,42,123,0.55)",
                        cursor: "pointer",
                    }}
                >
                    Get Premium Access
                    <ArrowRight size={18} />
                </button>

                {/* ── Feature list ── */}
                <div className="w-full max-w-md mt-6">
                    <div
                        style={{
                            background: "#ffffff",
                            border: "1px solid #e6eef7",
                            borderRadius: "16px",
                            padding: "16px 18px",
                            boxShadow: "0 4px 14px rgba(10,37,64,0.03)",
                        }}
                    >
                        <p style={{ fontSize: "12px", fontWeight: 700, color: "#0a2540", letterSpacing: "1px", marginBottom: 10 }}>
                            WHAT YOU GET
                        </p>
                        {FEATURES.map((f) => (
                            <div key={f} className="flex items-center gap-2 py-1.5">
                                <div
                                    className="flex items-center justify-center rounded-full"
                                    style={{ width: 18, height: 18, background: "#e6f0fb", flexShrink: 0 }}
                                >
                                    <Check size={11} color="#1877f2" strokeWidth={3} />
                                </div>
                                <span style={{ fontSize: "13px", color: "#0a2540" }}>{f}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* ── Footer / trust ── */}
                <div className="mt-6 flex items-center gap-3" style={{ fontSize: "11px", color: "#7b8a9b" }}>
                    <span>🔒 Secure Payment</span>
                    <span style={{ width: 3, height: 3, borderRadius: "50%", background: "#bccad9" }} />
                    <span>⚡ Instant Login</span>
                    <span style={{ width: 3, height: 3, borderRadius: "50%", background: "#bccad9" }} />
                    <span>🛡️ 1-Device</span>
                </div>
                <p style={{ marginTop: 6, fontSize: "11px", color: "#9aa9bd" }}>
                    Device ID · <span style={{ fontFamily: "'SF Mono', monospace" }}>{deviceId}</span>
                </p>

                {/* ── Tiny hidden Admin/Key entry ── */}
                <button
                    onClick={() => setKeyModalOpen(true)}
                    className="mt-5 transition-opacity hover:opacity-100"
                    style={{
                        fontSize: "11px",
                        color: "#9aa9bd",
                        opacity: 0.55,
                        background: "transparent",
                        border: "none",
                        cursor: "pointer",
                        textDecoration: "underline",
                        textUnderlineOffset: 3,
                    }}
                >
                    Have an access key?
                </button>
            </div>

            {/* ── Hidden Admin Key Modal ── */}
            {keyModalOpen && (
                <div
                    className="fixed inset-0 z-[100000] flex items-center justify-center px-5"
                    style={{ background: "rgba(10,37,64,0.55)", backdropFilter: "blur(6px)" }}
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setKeyModalOpen(false);
                    }}
                >
                    <div
                        className="w-full max-w-sm relative"
                        style={{
                            background: "#fff",
                            borderRadius: "20px",
                            padding: "24px 22px",
                            boxShadow: "0 30px 60px -15px rgba(0,0,0,0.4)",
                        }}
                    >
                        <button
                            onClick={() => setKeyModalOpen(false)}
                            className="absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center"
                            style={{ background: "#f4f8fd", border: "none", cursor: "pointer" }}
                            aria-label="Close"
                        >
                            <X size={16} color="#0a2540" />
                        </button>
                        <h3 style={{ fontSize: "17px", fontWeight: 800, color: "#0a2540", marginBottom: 4 }}>
                            Enter Access Key
                        </h3>
                        <p style={{ fontSize: "12px", color: "#7b8a9b", marginBottom: 14 }}>
                            Use the key you received from admin or after payment.
                        </p>
                        <input
                            type="text"
                            value={key}
                            onChange={(e) => {
                                setKey(e.target.value);
                                setError("");
                            }}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") handleLogin();
                            }}
                            placeholder="XXXX - XXXX - XXXX"
                            autoFocus
                            spellCheck={false}
                            autoComplete="off"
                            style={{
                                width: "100%",
                                padding: "14px",
                                borderRadius: "12px",
                                border: "1.5px solid #1877f2",
                                background: "#fff",
                                fontSize: "15px",
                                fontFamily: "'SF Mono', monospace",
                                letterSpacing: "2px",
                                color: "#0a2540",
                                outline: "none",
                                textAlign: "center",
                            }}
                        />
                        {error && (
                            <div
                                className="flex items-start gap-2 mt-3"
                                style={{
                                    padding: "10px 12px",
                                    borderRadius: 8,
                                    background: "#fff0f0",
                                    border: "1px solid #ffdddd",
                                    fontSize: 12,
                                    color: "#ed4956",
                                }}
                            >
                                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                                <span>{error}</span>
                            </div>
                        )}
                        <button
                            onClick={handleLogin}
                            disabled={loading || !key.trim()}
                            className="w-full mt-4 flex items-center justify-center gap-2"
                            style={{
                                padding: "14px",
                                borderRadius: "12px",
                                border: "none",
                                background:
                                    loading || !key.trim()
                                        ? "#bcd7f5"
                                        : "linear-gradient(90deg, #1877f2 0%, #0e5fcc 100%)",
                                color: "#fff",
                                fontSize: "15px",
                                fontWeight: 700,
                                cursor: loading || !key.trim() ? "default" : "pointer",
                            }}
                        >
                            {loading ? (
                                <div
                                    style={{
                                        width: 16,
                                        height: 16,
                                        border: "2px solid rgba(255,255,255,0.3)",
                                        borderTopColor: "white",
                                        borderRadius: "50%",
                                        animation: "spin 0.6s linear infinite",
                                    }}
                                />
                            ) : (
                                <>
                                    Unlock <ArrowRight size={16} />
                                </>
                            )}
                        </button>
                        <p style={{ marginTop: 10, fontSize: 11, color: "#9aa9bd", textAlign: "center" }}>
                            Device: {deviceId}
                        </p>
                    </div>
                </div>
            )}

            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

            <PaymentModal
                open={payOpen}
                onClose={() => { setPayOpen(false); setPayPlanId(undefined); }}
                onSuccess={onLoginSuccess}
                initialPlanId={payPlanId}
            />
        </div>
    );
};

export default LoginScreen;
