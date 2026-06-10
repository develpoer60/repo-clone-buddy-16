import { useState, useEffect } from "react";
import { ArrowRight, Smartphone, AlertTriangle, Lock, Key } from "lucide-react";
import { validateAndLogin, getDeviceFingerprint, getYoutubeUrl } from "@/lib/auth";
import PaymentModal from "@/components/PaymentModal";

interface LoginScreenProps {
    onLoginSuccess: () => void;
}

const LoginScreen = ({ onLoginSuccess }: LoginScreenProps) => {
    const [key, setKey] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [deviceId, setDeviceId] = useState("");
    const [payOpen, setPayOpen] = useState(false);

    useEffect(() => {
        setDeviceId(getDeviceFingerprint());
    }, []);

    const handleKeyChange = (raw: string) => {
        setKey(raw);
        setError("");
    };

    const handleLogin = async () => {
        if (!key.trim()) {
            setError("Please enter your access key");
            return;
        }
        setLoading(true);
        setError("");
        await new Promise((r) => setTimeout(r, 800));
        const result = await validateAndLogin(key.trim());
        setLoading(false);
        if (result.success) {
            onLoginSuccess();
        } else {
            setError("error" in result ? result.error : "Login failed");
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter") handleLogin();
    };

    return (
        <div className="fixed inset-0 z-[99999] overflow-y-auto" style={{ background: "linear-gradient(180deg, #e6f0fb 0%, #d8e8f7 100%)" }}>
            {/* Scrollable content */}
            <div className="min-h-full flex flex-col items-center justify-center px-5 py-8">

                {/* ── Blue Instagram-style Logo ── */}
                <div className="flex flex-col items-center mb-6">
                    <div className="w-[78px] h-[78px] rounded-[20px] flex items-center justify-center mb-5" style={{ background: "#1877f2", boxShadow: "0 8px 24px rgba(24,119,242,0.25)" }}>
                        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="2" y="2" width="20" height="20" rx="5" />
                            <circle cx="12" cy="12" r="5" />
                            <circle cx="17.5" cy="6.5" r="1.2" fill="white" stroke="none" />
                        </svg>
                    </div>
                    <h1 style={{ fontFamily: "'Segoe UI', -apple-system, sans-serif", fontSize: "32px", fontWeight: 800, color: "#0a2540", letterSpacing: "-0.5px" }}>
                        Real Insights
                    </h1>
                    <p style={{ fontSize: "12px", color: "#1877f2", marginTop: "6px", fontWeight: 700, letterSpacing: "2px" }}>
                        PREMIUM INSIGHTS TOOL
                    </p>
                </div>

                {/* ── Access Key Card (IG style) ── */}
                <div className="w-full max-w-md">
                    <div style={{
                        background: "#ffffff",
                        border: "1px solid #e6eef7",
                        borderRadius: "16px",
                        padding: "28px 24px 24px",
                        boxShadow: "0 4px 16px rgba(10,37,64,0.04)",
                    }}>
                        {/* Lock icon */}
                        <div style={{ display: "flex", justifyContent: "center", marginBottom: "12px" }}>
                            <div style={{
                                width: "48px", height: "48px", borderRadius: "12px",
                                background: "#e6f0fb", display: "flex",
                                alignItems: "center", justifyContent: "center",
                            }}>
                                <Lock size={22} color="#1877f2" strokeWidth={2.2} />
                            </div>
                        </div>
                        {/* Title */}
                        <div style={{ textAlign: "center", marginBottom: "20px" }}>
                            <h2 style={{ fontSize: "20px", fontWeight: 700, color: "#0a2540", marginBottom: "4px" }}>
                                Enter Access Key
                            </h2>
                            <p style={{ fontSize: "13px", color: "#7b8a9b" }}>
                                Each key is locked to one device
                            </p>
                        </div>

                        {/* Key Input - IG style */}
                        <div style={{ position: "relative", marginBottom: "12px" }}>
                            <input
                                type="text"
                                value={key}
                                onChange={(e) => handleKeyChange(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder="XXXX  -  XXXX  -  XXXX"

                                autoComplete="off"
                                spellCheck={false}
                                autoFocus
                                style={{
                                    width: "100%",
                                    padding: "16px 14px",
                                    borderRadius: "12px",
                                    border: "1.5px solid #1877f2",
                                    background: "#ffffff",
                                    fontSize: "16px",
                                    fontFamily: "'SF Mono', 'Fira Code', monospace",
                                    letterSpacing: "3px",
                                    color: "#0a2540",
                                    outline: "none",
                                    textAlign: "center",
                                    transition: "border-color 0.2s",
                                }}
                            />
                        </div>

                        {/* Error */}
                        {error && (
                            <div style={{
                                display: "flex",
                                alignItems: "flex-start",
                                gap: "8px",
                                padding: "10px 12px",
                                borderRadius: "8px",
                                background: "#fff0f0",
                                border: "1px solid #ffdddd",
                                marginBottom: "12px",
                                fontSize: "12px",
                                color: "#ed4956",
                            }}>
                                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: "1px" }} />
                                <span>{error}</span>
                            </div>
                        )}

                        {/* Login Button - light blue */}
                        <button
                            onClick={handleLogin}
                            disabled={loading || !key.trim()}
                            style={{
                                width: "100%",
                                padding: "16px",
                                borderRadius: "12px",
                                border: "none",
                                background: loading || !key.trim() ? "#bcd7f5" : "#7eb6ee",
                                color: "#ffffff",
                                fontSize: "16px",
                                fontWeight: 700,
                                cursor: loading || !key.trim() ? "default" : "pointer",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: "8px",
                                transition: "all 0.2s",
                                marginTop: "4px",
                            }}
                        >
                            {loading ? (
                                <div style={{
                                    width: "18px", height: "18px",
                                    border: "2px solid rgba(255,255,255,0.3)",
                                    borderTopColor: "white",
                                    borderRadius: "50%",
                                    animation: "spin 0.6s linear infinite"
                                }} />
                            ) : (
                                <>
                                    Log In
                                    <ArrowRight size={18} />
                                </>
                            )}
                        </button>

                        {/* Divider */}
                        <div style={{ display: "flex", alignItems: "center", gap: "16px", margin: "20px 0 16px" }}>
                            <div style={{ flex: 1, height: "1px", background: "#e6eef7" }} />
                            <span style={{ fontSize: "12px", color: "#7b8a9b", fontWeight: 600 }}>OR</span>
                            <div style={{ flex: 1, height: "1px", background: "#e6eef7" }} />
                        </div>

                        {/* Device ID */}
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", fontSize: "13px", color: "#7b8a9b" }}>
                            <Smartphone size={14} />
                            <span>Device: {deviceId}</span>
                        </div>
                    </div>
                </div>

                {/* ── Get Key CTA ── */}
                <div className="w-full max-w-md" style={{ marginTop: "16px" }}>
                    <button
                        onClick={() => setPayOpen(true)}
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "14px",
                            width: "100%",
                            padding: "16px 18px",
                            borderRadius: "16px",
                            background: "#ffffff",
                            border: "1px solid #e6eef7",
                            cursor: "pointer",
                            transition: "all 0.2s",
                            boxShadow: "0 4px 16px rgba(10,37,64,0.04)",
                        }}
                    >
                        {/* Key Icon */}
                        <div style={{
                            width: "44px", height: "44px", borderRadius: "12px",
                            background: "linear-gradient(135deg, #1877f2 0%, #0e5fcc 100%)",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            flexShrink: 0,
                        }}>
                            <Key size={22} color="white" strokeWidth={2.4} />
                        </div>

                        {/* Text */}
                        <div style={{ flex: 1, textAlign: "left" }}>
                            <p style={{ fontSize: "15px", fontWeight: 700, color: "#0a2540" }}>
                                Don't have a key?
                            </p>
                            <p style={{ fontSize: "13px", color: "#1877f2", marginTop: "2px", fontWeight: 500 }}>
                                Buy access key — starts at ₹100 →
                            </p>
                        </div>

                        <ArrowRight size={18} style={{ color: "#7b8a9b", flexShrink: 0 }} />
                    </button>
                </div>

                {/* ── Footer ── */}
                <div style={{
                    marginTop: "28px", display: "flex", alignItems: "center",
                    gap: "14px", fontSize: "12px", color: "#7b8a9b",
                }}>
                    <span>🔒 Encrypted</span>
                    <span style={{ width: "3px", height: "3px", borderRadius: "50%", background: "#bccad9" }} />
                    <span>⚡ Instant</span>
                    <span style={{ width: "3px", height: "3px", borderRadius: "50%", background: "#bccad9" }} />
                    <span>🛡️ 1-Device</span>
                </div>

                <p style={{ marginTop: "10px", fontSize: "12px", color: "#7b8a9b" }}>
                    from <span style={{ fontWeight: 700, color: "#0a2540" }}>Real Insights</span>
                </p>

            </div>

            {/* Spin animation */}
            <style>{`
                @keyframes spin {
                    to { transform: rotate(360deg); }
                }
            `}</style>

            <PaymentModal
                open={payOpen}
                onClose={() => setPayOpen(false)}
                onSuccess={onLoginSuccess}
            />
        </div>
    );
};

export default LoginScreen;
