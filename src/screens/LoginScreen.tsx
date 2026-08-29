import { useState, useEffect, useRef } from "react";
import { ArrowRight, AlertTriangle, X, Check } from "lucide-react";
import { validateAndLogin, getDeviceFingerprint, saveAuthSession } from "@/lib/auth";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

interface LoginScreenProps {
    onLoginSuccess: () => void;
}

const LoginScreen = ({ onLoginSuccess }: LoginScreenProps) => {
    const [deviceId, setDeviceId] = useState("");
    const [key, setKey] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [playVideo, setPlayVideo] = useState(false);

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

            <div className="relative min-h-full flex flex-col items-center justify-center px-5 pt-16 pb-10 max-w-md mx-auto">
                <div className="w-full text-center">
                    <h1 style={{ fontSize: 26, fontWeight: 700, color: "#fff5e6", letterSpacing: "-0.4px" }}>
                        Enter Access Key
                    </h1>
                    <p className="mt-2" style={{ fontSize: 13, color: "rgba(255,230,200,0.55)" }}>
                        Use the key you received from admin.
                    </p>
                </div>

                <div className="w-full mt-6">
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
                </div>

                <div className="w-full mt-5">
                    <p style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,230,200,0.6)", marginBottom: 8 }}>
                        📺 How to use — video tutorial
                    </p>
                    <div
                        style={{
                            position: "relative",
                            width: "100%",
                            aspectRatio: "16 / 9",
                            borderRadius: 14,
                            overflow: "hidden",
                            border: "1.5px solid rgba(255,150,60,0.35)",
                            background: "#000",
                        }}
                    >
                        {playVideo ? (
                            <iframe
                                src="https://www.youtube.com/embed/LRIKi7A5XqE?autoplay=1&rel=0&playsinline=1"
                                title="How to use — tutorial"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                allowFullScreen
                                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: "none" }}
                            />
                        ) : (
                            <button
                                onClick={() => setPlayVideo(true)}
                                aria-label="Play tutorial video"
                                style={{
                                    position: "absolute",
                                    inset: 0,
                                    width: "100%",
                                    height: "100%",
                                    padding: 0,
                                    border: "none",
                                    cursor: "pointer",
                                    background: "#000",
                                }}
                            >
                                <img
                                    src="https://i.ytimg.com/vi/LRIKi7A5XqE/hqdefault.jpg"
                                    alt="Access key tutorial video thumbnail"
                                    loading="lazy"
                                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                                />
                                <span
                                    style={{
                                        position: "absolute",
                                        inset: 0,
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        background: "rgba(0,0,0,0.25)",
                                    }}
                                >
                                    <svg width="58" height="42" viewBox="0 0 24 24" fill="#ff0000" aria-hidden="true">
                                        <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.5 31.5 0 0 0 0 12a31.5 31.5 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.5 31.5 0 0 0 24 12a31.5 31.5 0 0 0-.5-5.8Z" />
                                        <path d="M9.6 15.6V8.4L15.8 12l-6.2 3.6Z" fill="#fff" />
                                    </svg>
                                </span>
                            </button>
                        )}
                    </div>
                    <a
                        href="https://youtu.be/LRIKi7A5XqE"
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                            display: "block",
                            marginTop: 8,
                            fontSize: 11.5,
                            color: "rgba(255,200,140,0.6)",
                            textAlign: "center",
                            textDecoration: "none",
                        }}
                    >
                        YouTube par kholein ↗
                    </a>
                </div>


                <p style={{ marginTop: 18, fontSize: 10.5, color: "rgba(255,230,200,0.3)", textAlign: "center" }}>
                    Device · <span style={{ fontFamily: "'SF Mono', monospace" }}>{deviceId}</span>
                </p>
            </div>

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
