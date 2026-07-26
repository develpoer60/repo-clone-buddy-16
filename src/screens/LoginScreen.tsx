import { useState, useEffect, useRef } from "react";
import { ArrowRight, AlertTriangle, X, Check } from "lucide-react";
import { validateAndLogin, getDeviceFingerprint, saveAuthSession } from "@/lib/auth";
import { PLANS as RZP_PLANS } from "@/components/PaymentModal";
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
    subtitle: string;
    badge?: string;
};

const PLANS: PlanCard[] = [
    { id: "1", days: 1, label: "1 Day", price: 199, subtitle: "Quick try" },
    { id: "7", days: 7, label: "7 Days", price: 999, subtitle: "Most chosen", badge: "Popular" },
    { id: "30", days: 30, label: "30 Days", price: 2999, subtitle: "Best value" },
    { id: "lifetime", days: 36500, label: "Lifetime", price: 5999, subtitle: "Pay once, forever", badge: "Best deal" },
];

const LoginScreen = ({ onLoginSuccess }: LoginScreenProps) => {
    const [deviceId, setDeviceId] = useState("");
    const [keyModalOpen, setKeyModalOpen] = useState(false);
    const [payPlanId, setPayPlanId] = useState<string | null>(null);
    const [key, setKey] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        setDeviceId(getDeviceFingerprint());
    }, []);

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
                background: "#0a0604",
            }}
        >
            {/* Ambient amber glow */}
            <div
                className="pointer-events-none absolute inset-0"
                style={{
                    background:
                        "radial-gradient(ellipse 70% 50% at 50% 0%, rgba(255,140,40,0.45) 0%, rgba(255,90,20,0.18) 35%, rgba(10,6,4,0) 70%)",
                }}
            />

            <div className="relative min-h-full flex flex-col items-center px-5 pt-10 pb-10 max-w-md mx-auto">
                {/* Title */}
                <div className="w-full text-center">
                    <h1 style={{ fontSize: 26, fontWeight: 700, color: "#fff5e6", letterSpacing: "-0.4px" }}>
                        Choose a Plan
                    </h1>
                    <p className="mt-2" style={{ fontSize: 13, color: "rgba(255,230,200,0.55)" }}>
                        Pick any plan — payment ke turant baad auto-login.
                    </p>
                </div>

                {/* Simple plan list */}
                <div className="w-full mt-6 space-y-3">
                    {PLANS.map((p) => {
                        const rzp = RZP_PLANS.find((r) => r.id === p.id);
                        const disabled = !rzp?.buttonId;
                        return (
                            <button
                                key={p.id}
                                onClick={() => !disabled && setPayPlanId(p.id)}
                                disabled={disabled}
                                className="w-full flex items-center justify-between p-4 rounded-2xl transition active:scale-[0.99] disabled:opacity-50"
                                style={{
                                    background: "rgba(255,255,255,0.04)",
                                    border: "1px solid rgba(255,150,60,0.2)",
                                    cursor: disabled ? "not-allowed" : "pointer",
                                }}
                            >
                                <div className="text-left">
                                    <div className="flex items-center gap-2">
                                        <span style={{ fontSize: 15, fontWeight: 700, color: "#fff5e6" }}>
                                            {p.label}
                                        </span>
                                        {p.badge && (
                                            <span
                                                style={{
                                                    fontSize: 10,
                                                    fontWeight: 700,
                                                    color: "#fff",
                                                    padding: "2px 8px",
                                                    borderRadius: 999,
                                                    background: "linear-gradient(135deg, #ff8a2a 0%, #d04510 100%)",
                                                }}
                                            >
                                                {p.badge}
                                            </span>
                                        )}
                                    </div>
                                    <div style={{ fontSize: 11.5, color: "rgba(255,230,200,0.5)", marginTop: 2 }}>
                                        {p.subtitle}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span style={{ fontSize: 18, fontWeight: 700, color: "#ff9442" }}>
                                        ₹{p.price}
                                    </span>
                                    <ArrowRight size={16} color="#ff9442" />
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* Footer */}
                <div className="mt-8 flex items-center gap-3" style={{ fontSize: 11, color: "rgba(255,230,200,0.4)" }}>
                    <span>🔒 Secure</span>
                    <span style={{ width: 3, height: 3, borderRadius: "50%", background: "rgba(255,180,100,0.3)" }} />
                    <span>⚡ Instant</span>
                    <span style={{ width: 3, height: 3, borderRadius: "50%", background: "rgba(255,180,100,0.3)" }} />
                    <span>🛡️ 1-Device</span>
                </div>
                <p style={{ marginTop: 6, fontSize: 10.5, color: "rgba(255,230,200,0.3)" }}>
                    Device · <span style={{ fontFamily: "'SF Mono', monospace" }}>{deviceId}</span>
                </p>

                <button
                    onClick={() => setKeyModalOpen(true)}
                    className="mt-4"
                    style={{
                        fontSize: 11,
                        color: "rgba(255,230,200,0.5)",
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

            {/* Payment popup */}
            <PaymentModal
                open={!!payPlanId}
                onClose={() => setPayPlanId(null)}
                onSuccess={onLoginSuccess}
                initialPlanId={payPlanId ?? undefined}
            />

            {/* ── Hidden Admin Key Modal ── */}
            {keyModalOpen && (
                <div
                    className="fixed inset-0 z-[100000] flex items-center justify-center px-5"
                    style={{ background: "rgba(10,6,4,0.75)", backdropFilter: "blur(8px)" }}
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setKeyModalOpen(false);
                    }}
                >
                    <div
                        className="w-full max-w-sm relative"
                        style={{
                            background: "linear-gradient(180deg, #1a0e08 0%, #0f0804 100%)",
                            border: "1px solid rgba(255,150,60,0.2)",
                            borderRadius: "20px",
                            padding: "24px 22px",
                            boxShadow: "0 30px 60px -15px rgba(0,0,0,0.7)",
                        }}
                    >
                        <button
                            onClick={() => setKeyModalOpen(false)}
                            className="absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center"
                            style={{ background: "rgba(255,255,255,0.06)", border: "none", cursor: "pointer" }}
                            aria-label="Close"
                        >
                            <X size={16} color="#fff5e6" />
                        </button>
                        <h3 style={{ fontSize: "17px", fontWeight: 700, color: "#fff5e6", marginBottom: 4 }}>
                            Enter Access Key
                        </h3>
                        <p style={{ fontSize: "12px", color: "rgba(255,230,200,0.55)", marginBottom: 14 }}>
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
                                border: "1.5px solid rgba(255,150,60,0.35)",
                                background: "rgba(255,255,255,0.04)",
                                fontSize: "15px",
                                fontFamily: "'SF Mono', monospace",
                                letterSpacing: "2px",
                                color: "#fff5e6",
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
                                    background: "rgba(255,60,60,0.1)",
                                    border: "1px solid rgba(255,80,80,0.3)",
                                    fontSize: 12,
                                    color: "#ff8888",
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
                                borderRadius: "999px",
                                border: "none",
                                background:
                                    loading || !key.trim()
                                        ? "rgba(255,150,60,0.3)"
                                        : "linear-gradient(90deg, #ff7a1a 0%, #ffb347 50%, #ff7a1a 100%)",
                                color: "#1a0a04",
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
                        <p style={{ marginTop: 10, fontSize: 11, color: "rgba(255,230,200,0.4)", textAlign: "center" }}>
                            Device: {deviceId}
                        </p>
                    </div>
                </div>
            )}

            <style>{`
                @keyframes spin { to { transform: rotate(360deg); } }
                .rzp-direct-overlay {
                    position: absolute;
                    inset: 0;
                    z-index: 3;
                    opacity: 0.001;
                    cursor: pointer;
                    pointer-events: auto;
                    overflow: hidden;
                    border-radius: 9999px;
                }
                .rzp-direct-overlay *,
                .rzp-overlay, .rzp-overlay *,
                .razorpay-payment-button,
                .razorpay-payment-button * {
                    box-sizing: border-box !important;
                    opacity: 1 !important;
                    pointer-events: auto !important;
                }
                .rzp-direct-overlay > div,
                .rzp-direct-overlay form,
                .rzp-direct-overlay iframe,
                .rzp-direct-overlay button,
                .rzp-direct-overlay input,
                .rzp-direct-overlay a,
                .rzp-direct-overlay .razorpay-payment-button,
                .rzp-overlay, .rzp-overlay > div, .rzp-overlay form,
                .rzp-overlay iframe, .rzp-overlay button,
                .rzp-overlay input, .rzp-overlay a {
                    position: absolute !important;
                    inset: 0 !important;
                    width: 100% !important;
                    height: 100% !important;
                    min-height: 100% !important;
                    max-width: none !important;
                    border-radius: 9999px !important;
                    margin: 0 !important;
                    padding: 0 !important;
                }
                .rzp-direct-overlay .animate-pulse,
                .rzp-direct-overlay [class*="text-red"] {
                    display: none !important;
                }
                .rzp-direct-overlay form {
                    display: block !important;
                    min-height: 0 !important;
                }
            `}</style>
        </div>
    );
};

export default LoginScreen;
