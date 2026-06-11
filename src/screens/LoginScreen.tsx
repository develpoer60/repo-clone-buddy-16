import { useState, useEffect, useRef } from "react";
import { ArrowRight, AlertTriangle, Sparkles, X, ArrowLeft } from "lucide-react";
import { validateAndLogin, getDeviceFingerprint, saveAuthSession } from "@/lib/auth";
import { RazorpayButton, PLANS as RZP_PLANS } from "@/components/PaymentModal";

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
    credits: string;
    discount?: string;
    popular?: boolean;
    tagline: string;
    features: string[];
};

const PLANS: PlanCard[] = [
    {
        id: "1",
        days: 1,
        label: "Starter",
        price: 149,
        credits: "1 Day Access",
        discount: "Try it",
        tagline: "Perfect for a quick look",
        features: [
            "Full Instagram insights",
            "Reels & post analytics",
            "Basic audience breakdown",
            "1-device secure login",
        ],
    },
    {
        id: "7",
        days: 7,
        label: "Weekly",
        price: 599,
        credits: "7 Days Access",
        discount: "35% Off",
        popular: true,
        tagline: "Ideal for individual creators",
        features: [
            "Advanced reel analytics",
            "Audience & growth insights",
            "Story & engagement data",
            "Priority instant unlock",
            "1-device secure login",
        ],
    },
    {
        id: "30",
        days: 30,
        label: "Monthly",
        price: 1199,
        credits: "30 Days Access",
        discount: "Most popular",
        tagline: "Best value for pros",
        features: [
            "Everything in Premium",
            "Deep growth breakdowns",
            "Full historical data",
            "Early access to features",
            "1-device secure login",
        ],
    },
    {
        id: "lifetime",
        days: 36500,
        label: "Lifetime",
        price: 3499,
        credits: "Lifetime Access",
        discount: "Best deal",
        tagline: "Pay once, use forever",
        features: [
            "Everything in Monthly",
            "Lifetime unlimited access",
            "All future updates included",
            "VIP priority support",
            "1-device secure login",
        ],
    },
];

const LoginScreen = ({ onLoginSuccess }: LoginScreenProps) => {
    const [deviceId, setDeviceId] = useState("");
    const [activeTab, setActiveTab] = useState<string>("7");
    const [keyModalOpen, setKeyModalOpen] = useState(false);
    const [key, setKey] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [autoWatching, setAutoWatching] = useState(false);
    const rzpContainerRef = useRef<HTMLDivElement>(null);
    const pendingPaymentRegisteredRef = useRef(false);
    const autoWatchStartedRef = useRef("");

    useEffect(() => {
        setDeviceId(getDeviceFingerprint());
    }, []);

    // Auto-detect payment: as soon as user clicks the embedded Razorpay
    // button and pays, claim-key-by-phone will return the key for THIS device.
    useEffect(() => {
        if (!autoWatching || !deviceId) return;
        let cancelled = false;
        let intervalId: number | null = null;
        let attempts = 0;
        const tick = async () => {
            if (cancelled) return;
            attempts++;
            if (attempts > 200) {
                if (intervalId) window.clearInterval(intervalId);
                return;
            }
            try {
                const res = await fetch(`${SUPABASE_URL}/functions/v1/claim-key-by-phone`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
                    body: JSON.stringify({ device_fp: deviceId, created_after: autoWatchStartedRef.current }),
                });
                const data = await res.json();
                if (data?.found && data.key && !cancelled) {
                    if (intervalId) window.clearInterval(intervalId);
                    const saved = saveAuthSession({
                        key: data.key,
                        deviceFingerprint: deviceId,
                        loginAt: new Date().toISOString(),
                    });
                    if (saved) {
                        onLoginSuccess();
                    } else {
                        setAutoWatching(false);
                        setError("Aapne is key se logout kar diya tha. Dobara login ke liye new subscription lena hoga.");
                    }
                }
            } catch {
                // keep polling
            }
        };
        void tick();
        const first = window.setTimeout(tick, 1200);
        intervalId = window.setInterval(tick, 3000);
        return () => {
            cancelled = true;
            window.clearTimeout(first);
            if (intervalId) window.clearInterval(intervalId);
        };
    }, [autoWatching, deviceId, onLoginSuccess]);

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

    const prepareAutoLoginPayment = async () => {
        autoWatchStartedRef.current = new Date().toISOString();
        setAutoWatching(true);
        if (!deviceId || pendingPaymentRegisteredRef.current) return;
        pendingPaymentRegisteredRef.current = true;
        try {
            const res = await fetch(`${SUPABASE_URL}/functions/v1/register-payment-contact`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    apikey: SUPABASE_ANON_KEY,
                    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
                },
                body: JSON.stringify({ device_id: deviceId, source: "direct_checkout", plan_id: activeTab }),
            });
            if (!res.ok) pendingPaymentRegisteredRef.current = false;
        } catch {
            pendingPaymentRegisteredRef.current = false;
        }
    };

    const openPaymentNow = () => {
        void prepareAutoLoginPayment();
        const payElement = rzpContainerRef.current?.querySelector<HTMLElement>(
            "a, button, input[type='submit'], input[type='button'], iframe, .razorpay-payment-button"
        );
        payElement?.click();
    };

    const active = PLANS.find((p) => p.id === activeTab) || PLANS[1];
    // Match the active plan to its Razorpay button (each plan has its own)
    const rzpPlan = RZP_PLANS.find((p) => p.id === activeTab) || RZP_PLANS[0];
    const hasDirectPay = Boolean(rzpPlan?.buttonId);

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
            <div
                className="pointer-events-none absolute inset-0"
                style={{
                    background:
                        "radial-gradient(ellipse 60% 40% at 50% 100%, rgba(255,120,40,0.25) 0%, rgba(10,6,4,0) 60%)",
                }}
            />

            <div className="relative min-h-full flex flex-col items-center px-5 pt-8 pb-10 max-w-md mx-auto">
                {/* Header */}
                <div className="w-full flex items-center justify-between mb-6">
                    <button
                        className="w-9 h-9 rounded-full flex items-center justify-center"
                        style={{
                            background: "rgba(255,255,255,0.06)",
                            border: "1px solid rgba(255,180,100,0.15)",
                        }}
                    >
                        <ArrowLeft size={16} color="#fff2e0" />
                    </button>
                    <span style={{ fontSize: 15, fontWeight: 600, color: "#fff2e0", letterSpacing: 0.3 }}>
                        Pricings
                    </span>
                    <div className="w-9 h-9" />
                </div>

                {/* Title */}
                <div className="w-full">
                    <h1
                        style={{
                            fontSize: 30,
                            fontWeight: 700,
                            color: "#fff5e6",
                            letterSpacing: "-0.5px",
                            lineHeight: 1.15,
                        }}
                    >
                        Pricing on your terms
                    </h1>
                    <p
                        className="mt-3"
                        style={{ fontSize: 13.5, color: "rgba(255,230,200,0.6)", lineHeight: 1.55 }}
                    >
                        Whichever plan you pick it's instant access until you love your Instagram insights — that's our promise.
                    </p>
                </div>

                {/* Tabs */}
                <div
                    className="w-full mt-6 grid grid-cols-4 p-1 rounded-full"
                    style={{
                        background: "rgba(255,255,255,0.04)",
                        border: "1px solid rgba(255,180,100,0.12)",
                        backdropFilter: "blur(10px)",
                    }}
                >
                    {PLANS.map((p) => {
                        const isActive = activeTab === p.id;
                        return (
                            <button
                                key={p.id}
                                onClick={() => setActiveTab(p.id)}
                                className="py-2 rounded-full transition-all"
                                style={{
                                    background: isActive
                                        ? "radial-gradient(circle at 50% 50%, #ff7a1a 0%, #c43a07 100%)"
                                        : "transparent",
                                    color: isActive ? "#fff" : "rgba(255,230,200,0.65)",
                                    fontSize: 11.5,
                                    fontWeight: 600,
                                    border: "none",
                                    boxShadow: isActive
                                        ? "0 6px 20px -4px rgba(255,120,30,0.55), inset 0 1px 0 rgba(255,200,140,0.4)"
                                        : "none",
                                    cursor: "pointer",
                                }}
                            >
                                {p.label}
                            </button>
                        );
                    })}
                </div>

                {/* Upgrade strip */}
                <div
                    className="w-full mt-4 p-4 rounded-2xl relative overflow-hidden"
                    style={{
                        background: "rgba(255,255,255,0.03)",
                        border: "1px solid rgba(255,180,100,0.12)",
                    }}
                >
                    <p style={{ fontSize: 12.5, color: "rgba(255,230,200,0.6)" }}>
                        Upgrade to {active.label}
                    </p>
                    <p className="mt-1">
                        <span style={{ fontSize: 22, fontWeight: 700, color: "#ff9442" }}>₹{active.price}</span>
                        <span style={{ fontSize: 12, color: "rgba(255,230,200,0.5)", marginLeft: 6 }}>
                            {active.credits}
                        </span>
                    </p>
                    <Sparkles
                        size={56}
                        className="absolute -right-2 top-1/2 -translate-y-1/2 opacity-15"
                        color="#ff9442"
                    />
                </div>

                {/* Main pricing card */}
                <div
                    className="w-full mt-4 rounded-3xl relative overflow-hidden"
                    style={{
                        background:
                            "linear-gradient(180deg, rgba(30,15,8,0.95) 0%, rgba(15,8,4,0.95) 100%)",
                        border: "1px solid rgba(255,150,60,0.18)",
                        boxShadow: "0 20px 50px -10px rgba(0,0,0,0.6)",
                    }}
                >
                    {/* Inner amber sheen */}
                    <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                            background:
                                "radial-gradient(circle at 20% 0%, rgba(255,140,40,0.15) 0%, transparent 50%)",
                        }}
                    />
                    <div className="relative p-5">
                        <div className="flex items-start justify-between">
                            <div>
                                <div className="flex items-baseline gap-1">
                                    <span style={{ fontSize: 36, fontWeight: 700, color: "#fff5e6", letterSpacing: "-1px" }}>
                                        ₹{active.price}
                                    </span>
                                    <span style={{ fontSize: 13, color: "rgba(255,230,200,0.55)" }}>
                                        /{active.days}d
                                    </span>
                                </div>
                                <p className="mt-2" style={{ fontSize: 13, color: "rgba(255,230,200,0.65)" }}>
                                    {active.tagline}
                                </p>
                            </div>
                            {active.discount && (
                                <span
                                    style={{
                                        fontSize: 11,
                                        fontWeight: 600,
                                        color: "#fff",
                                        padding: "5px 11px",
                                        borderRadius: 999,
                                        background:
                                            "linear-gradient(135deg, #ff8a2a 0%, #d04510 100%)",
                                        boxShadow: "0 4px 12px -2px rgba(255,120,30,0.5)",
                                    }}
                                >
                                    {active.discount}
                                </span>
                            )}
                        </div>

                        <div
                            className="my-4 h-px"
                            style={{ background: "linear-gradient(90deg, transparent, rgba(255,180,100,0.18), transparent)" }}
                        />

                        <div className="space-y-3">
                            {active.features.map((f) => (
                                <div key={f} className="flex items-center gap-3">
                                    <Sparkles size={14} color="#ff9442" strokeWidth={2.2} />
                                    <span style={{ fontSize: 13, color: "rgba(255,240,220,0.85)" }}>{f}</span>
                                </div>
                            ))}
                        </div>

                        <div className="relative mt-5">
                            <button
                                type="button"
                                aria-label="Get it now"
                                onPointerDown={prepareAutoLoginPayment}
                                onClick={openPaymentNow}
                                className="w-full py-3.5 rounded-full flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                                style={{
                                    background: "linear-gradient(90deg, #ff7a1a 0%, #ffb347 50%, #ff7a1a 100%)",
                                    border: "none",
                                    color: "#1a0a04",
                                    fontSize: 14,
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    boxShadow: "0 10px 25px -8px rgba(255,140,40,0.6)",
                                }}
                            >
                                Get it now
                                <ArrowRight size={15} />
                            </button>
                            {hasDirectPay && rzpPlan && deviceId && (
                                <div
                                    ref={rzpContainerRef}
                                    className="rzp-direct-overlay"
                                    onPointerDownCapture={prepareAutoLoginPayment}
                                    onClickCapture={prepareAutoLoginPayment}
                                >
                                    <RazorpayButton buttonId={rzpPlan.buttonId} deviceFp={deviceId} />
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="mt-6 flex items-center gap-3" style={{ fontSize: 11, color: "rgba(255,230,200,0.4)" }}>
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
