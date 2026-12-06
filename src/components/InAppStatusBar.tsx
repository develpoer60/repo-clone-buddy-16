import { useEffect, useState } from "react";
import { formatStatusTime, needsInAppStatusBar } from "@/lib/statusBarFallback";

function readSafeTop(): number {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;top:0;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return h;
}

function detect(): boolean {
  const html = document.documentElement;
  return needsInAppStatusBar({
    installed: html.classList.contains("ios-standalone"),
    fullscreenMode: window.matchMedia("(display-mode: fullscreen)").matches,
    safeTop: readSafeTop(),
    screenHeight: window.screen.height,
    innerHeight: window.innerHeight,
    portrait: window.innerHeight >= window.innerWidth,
  });
}

type Battery = { level: number; charging: boolean };

/** Phone-style time / network / battery bar, shown only when the phone hides its own. */
export default function InAppStatusBar() {
  const [show, setShow] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [battery, setBattery] = useState<Battery | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const update = () => {
      const on = detect();
      setShow(on);
      document.documentElement.classList.toggle("app-statusbar", on);
    };
    update();
    const t = setTimeout(update, 800);
    window.addEventListener("resize", update);
    return () => { clearTimeout(t); window.removeEventListener("resize", update); };
  }, []);

  useEffect(() => {
    if (!show) return;
    const tick = setInterval(() => setNow(new Date()), 15_000);
    const net = () => setOnline(navigator.onLine);
    window.addEventListener("online", net);
    window.addEventListener("offline", net);
    let bat: any;
    const readBat = () => bat && setBattery({ level: bat.level, charging: bat.charging });
    (navigator as any).getBattery?.().then((b: any) => {
      bat = b; readBat();
      b.addEventListener("levelchange", readBat);
      b.addEventListener("chargingchange", readBat);
    }).catch(() => {});
    return () => {
      clearInterval(tick);
      window.removeEventListener("online", net);
      window.removeEventListener("offline", net);
      if (bat) { bat.removeEventListener("levelchange", readBat); bat.removeEventListener("chargingchange", readBat); }
    };
  }, [show]);

  if (!show) return null;
  const pct = battery ? Math.round(battery.level * 100) : null;
  const level = (pct ?? 100) / 100;
  return (
    <div
      aria-hidden
      className="app-statusbar-overlay fixed left-0 right-0 top-0 z-[2147483647] flex h-[26px] items-center justify-between px-[18px]"
      style={{ top: 0, background: "hsl(var(--background))", color: "hsl(var(--foreground))", pointerEvents: "none", fontFamily: "Roboto, 'Google Sans', system-ui, sans-serif" }}
    >
      <span className="tabular-nums text-[14px] font-semibold tracking-[0.2px]">{formatStatusTime(now)}</span>
      <span className="flex items-center gap-[5px]" style={{ opacity: online ? 1 : 0.4 }}>
        <span className="flex flex-col items-center leading-none">
          <span className="text-[7px] font-bold">5G</span>
          <svg width="5" height="6" viewBox="0 0 5 6" fill="currentColor"><path d="M2.5 0 5 2.4H0z"/><path d="M2.5 6 0 3.6h5z"/></svg>
        </span>
        <svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor">
          <rect x="0" y="9" width="2.4" height="2" rx="0.6"/><rect x="3.6" y="7" width="2.4" height="4" rx="0.6"/>
          <rect x="7.2" y="5" width="2.4" height="6" rx="0.6"/><rect x="10.8" y="2.5" width="2.4" height="8.5" rx="0.6"/>
          <rect x="14.4" y="0" width="2.4" height="11" rx="0.6"/>
        </svg>
        <svg width="9" height="14" viewBox="0 0 9 14" fill="none">
          <rect x="2.75" y="0" width="3.5" height="1.5" rx="0.5" fill="currentColor" opacity="0.55"/>
          <rect x="0.5" y="1.5" width="8" height="12" rx="1.6" fill="currentColor" opacity="0.35"/>
          <rect x="0.5" y={1.5 + 12 * (1 - level)} width="8" height={12 * level} rx="1.6" fill={battery?.charging ? "#34c759" : "currentColor"}/>
        </svg>
      </span>
    </div>
  );
}
