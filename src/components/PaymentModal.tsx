import { useEffect, useRef, useState } from "react";
import { X, Check, Loader2 } from "lucide-react";
import { saveAuthSession, getDeviceFingerprint } from "@/lib/auth";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

type Plan = { id: string; days: number; price: number; label: string; buttonId: string };

const PLANS: Plan[] = [
  { id: "1", days: 1, price: 100, label: "1 Day", buttonId: "pl_Szngac4ikm4EcE" },
  { id: "7", days: 7, price: 500, label: "7 Days", buttonId: "" },
  { id: "30", days: 30, price: 1000, label: "30 Days", buttonId: "" },
];

// Preload the Razorpay payment-button script once so it's cached in the
// browser. When user reaches the "pay" step the button paints instantly
// instead of flashing / re-mounting.
function preloadRazorpayScript() {
  if (typeof document === "undefined") return;
  if (document.getElementById("rzp-pb-preload")) return;
  const link = document.createElement("link");
  link.id = "rzp-pb-preload";
  link.rel = "preload";
  link.as = "script";
  link.href = "https://checkout.razorpay.com/v1/payment-button.js";
  document.head.appendChild(link);
}

function RazorpayButton({ buttonId, phone }: { buttonId: string; phone: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const mountedKey = useRef<string>("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!formRef.current || !buttonId) return;
    const key = `${buttonId}::${phone}`;
    if (mountedKey.current === key) return; // already mounted, don't re-init
    mountedKey.current = key;
    formRef.current.innerHTML = "";
    const phoneInput = document.createElement("input");
    phoneInput.type = "hidden";
    phoneInput.name = "notes[phone]";
    phoneInput.value = phone;
    formRef.current.appendChild(phoneInput);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/payment-button.js";
    script.async = true;
    script.dataset.payment_button_id = buttonId;
    script.onload = () => setReady(true);
    formRef.current.appendChild(script);
    // Poll for the injected button element — Razorpay injects it after
    // script load, so flip `ready` as soon as we see it in the DOM.
    const start = Date.now();
    const iv = window.setInterval(() => {
      if (!formRef.current) return;
      if (formRef.current.querySelector("button, iframe")) {
        setReady(true);
        window.clearInterval(iv);
      } else if (Date.now() - start > 8000) {
        window.clearInterval(iv);
      }
    }, 150);
    return () => window.clearInterval(iv);
  }, [buttonId, phone]);
  return (
    <div className="relative min-h-[60px]">
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-slate-100 animate-pulse">
          <span className="text-xs text-slate-500">Loading payment button…</span>
        </div>
      )}
      <form ref={formRef} className="flex justify-center items-center min-h-[60px]" />
    </div>
  );
}

export default function PaymentModal({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [step, setStep] = useState<"plan" | "pay" | "success">("plan");
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [autoStatus, setAutoStatus] = useState<"idle" | "watching" | "found">("idle");
  const pollRef = useRef<number | null>(null);
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    if (!open) {
      setStep("plan");
      setSelectedPlan(null);
      setPhone("");
      setEmail("");
      setError("");
      setAutoStatus("idle");
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    } else {
      // Modal opened — start fetching Razorpay script in background so it's
      // cached by the time user reaches the "pay" step.
      preloadRazorpayScript();
    }
  }, [open]);

  // Auto-watch for payment as soon as user is on the "pay" step.
  // No button click needed — moment Razorpay webhook drops the key,
  // we detect → save session → auto-login. Polls silently up to ~5 min.
  useEffect(() => {
    if (step !== "pay") return;
    const cleanPhone = phone.replace(/\D/g, "");
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanPhone && !cleanEmail) return;
    setAutoStatus("watching");
    let attempts = 0;
    const tick = async () => {
      attempts++;
      if (attempts > 100) {
        if (pollRef.current) {
          window.clearInterval(pollRef.current);
          pollRef.current = null;
        }
        setAutoStatus("idle");
        return;
      }
      try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/claim-key-by-phone`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
          body: JSON.stringify({ phone: cleanPhone, email: cleanEmail }),
        });
        const data = await res.json();
        if (data?.found && data.key) {
          if (pollRef.current) {
            window.clearInterval(pollRef.current);
            pollRef.current = null;
          }
          setAutoStatus("found");
          saveAuthSession({
            key: data.key,
            deviceFingerprint: getDeviceFingerprint(),
            loginAt: new Date().toISOString(),
          });
          setStep("success");
          setTimeout(() => onSuccessRef.current(), 900);
        }
      } catch {
        // keep polling
      }
    };
    // first check after 2s, then every 3s
    const first = window.setTimeout(tick, 2000);
    pollRef.current = window.setInterval(tick, 3000);
    return () => {
      window.clearTimeout(first);
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [step, phone, email]);

  async function saveContactAndContinue(plan: Plan) {
    setError("");
    const cleanPhone = phone.replace(/\D/g, "");
    const cleanEmail = email.trim().toLowerCase();
    if (cleanPhone.length !== 10) {
      setError("Enter valid 10 digit phone number");
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter valid email (same as Razorpay checkout)");
      return;
    }
    if (!plan.buttonId) {
      setError("This plan is not active yet. Try 1 Day plan or contact support.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/register-payment-contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({
          phone: cleanPhone,
          email: cleanEmail,
          device_id: getDeviceFingerprint(),
          source: "apk_modal",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not save details");
      setSelectedPlan(plan);
      setStep("pay");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save details");
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100000] flex items-center justify-center p-4"
      style={{ background: "rgba(10,37,64,0.55)", backdropFilter: "blur(4px)" }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h2 className="text-lg font-bold text-slate-900">
            {step === "plan" && "Get Access Key"}
            {step === "pay" && `Pay ₹${selectedPlan?.price}`}
            {step === "success" && "Logging you in..."}
          </h2>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 hover:bg-slate-100 transition"
          >
            <X size={20} className="text-slate-500" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {step === "plan" && (
            <>
              <p className="text-sm text-slate-600">
                Choose a plan. Payment ke baad key turant mil jayegi.
              </p>

              <div>
                <label className="text-xs font-semibold text-slate-700 mb-1.5 block">
                  Phone number (10 digit) — SAME as Razorpay checkout
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="9876543210"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  ⚠️ Razorpay pe bhi YAHI number daalna — typo se key dusre user ko ja sakti hai.
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 mb-1.5 block">
                  Email — SAME as Razorpay checkout
                </label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  inputMode="email"
                  placeholder="you@email.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Backup matching — agar phone me typo ho jaye to email se key mil jayegi.
                </p>
              </div>

              <div className="space-y-2.5">
                {PLANS.map((plan) => (
                  <button
                    key={plan.id}
                    onClick={() => saveContactAndContinue(plan)}
                    disabled={saving || !plan.buttonId}
                    className="w-full flex items-center justify-between p-4 rounded-xl border-2 border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div className="text-left">
                      <div className="font-bold text-slate-900">{plan.label}</div>
                      <div className="text-xs text-slate-500">
                        Valid for {plan.days} day{plan.days > 1 ? "s" : ""}
                        {!plan.buttonId && " · Coming soon"}
                      </div>
                    </div>
                    <div className="text-xl font-bold text-blue-600">₹{plan.price}</div>
                  </button>
                ))}
              </div>

              {error && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                  {error}
                </div>
              )}
            </>
          )}

          {step === "pay" && selectedPlan && (
            <>
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-slate-700">
                    {selectedPlan.label}
                  </span>
                  <span className="text-lg font-bold text-blue-600">
                    ₹{selectedPlan.price}
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  Phone: <code className="bg-white px-1.5 py-0.5 rounded">{phone}</code>
                </div>
              </div>

              <div className="text-xs text-slate-600 text-center">
                Razorpay button dabao. Payment hote hi auto-detect ho jayega.
              </div>

              <RazorpayButton buttonId={selectedPlan.buttonId} phone={phone.replace(/\D/g, "")} />

              {autoStatus === "watching" && (
                <div className="flex items-center justify-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5">
                  <Loader2 size={16} className="text-amber-600 animate-spin" />
                  <span className="text-xs font-medium text-amber-800">
                    Auto-detecting payment... payment hote hi turant login ho jayega.
                  </span>
                </div>
              )}

              <button
                onClick={() => setStep("plan")}
                className="w-full text-xs text-slate-500 hover:text-slate-700"
              >
                ← Change plan
              </button>
            </>
          )}

          {step === "success" && (
            <div className="py-8 flex flex-col items-center text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-green-500 flex items-center justify-center">
                <Check size={36} className="text-white" strokeWidth={3} />
              </div>
              <p className="text-base font-bold text-slate-900">Payment Verified!</p>
              <p className="text-xs text-slate-500">Key mil gayi — auto-login ho raha hai...</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}