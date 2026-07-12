import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import { ArrowLeft, ChevronDown, Check, Film, Camera, Info } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import reelsIcon from "@/assets/reels-icon.png";
import { getInsightTopReels } from "@/lib/insightTopReels";
import { useActiveUsernameVersion } from "@/hooks/useActiveUsernameVersion";
import { getPersistentItem, getPersistentJson, getPersistentScope, setPersistentJson } from "@/lib/persistentStorage";
import InsightDetailSkeleton from "@/components/InsightDetailSkeleton";
import DecimalInput from "@/components/DecimalInput";

// Format percentages Instagram-style: always 1 decimal (6 -> "6.0", 42.5 -> "42.5")
const fmtPct = (n: number | string) => {
  const num = typeof n === "number" ? n : parseFloat(String(n));
  if (!isFinite(num)) return "0.0";
  return num.toFixed(1);
};

interface ViewsData {
  views: number;
  followerPct: number;
  nonFollowerPct: number;
  accountsReached: number;
  accountsReachedChange: string;
  dateRange: string;
  startDate: string;
  endDate: string;
  contentTypes: { name: string; followerPct: number; nonFollowerPct: number; total: number }[];
  topContent: { image: string; views: string; date: string }[];
  countries: { name: string; pct: number }[];
  cities: { name: string; pct: number }[];
  ageRanges: { range: string; pct: number }[];
  gender: { name: string; pct: number; color: string }[];
  profileActivityTotal: number;
  profileActivityChange: string;
  profileActivityCompare: string;
  profileVisits: number;
  profileVisitsChange: string;
  linkTaps: number;
  linkTapsChange?: string;
}

const defaultData: ViewsData = {
  views: 19652,
  followerPct: 7.9,
  nonFollowerPct: 92.1,
  accountsReached: 1164,
  accountsReachedChange: "+210,938,600%",
  dateRange: "Last 30 days",
  startDate: "7 Mar",
  endDate: "5 Apr",
  contentTypes: [
    { name: "Reels", followerPct: 7.9, nonFollowerPct: 92.0, total: 99.9 },
    { name: "Stories", followerPct: 0.1, nonFollowerPct: 0, total: 0.1 },
  ],
  topContent: [
    { image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&h=260&fit=crop", views: "28K", date: "3 Apr" },
    { image: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200&h=260&fit=crop", views: "25K", date: "1 Apr" },
    { image: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=200&h=260&fit=crop", views: "9.4K", date: "3 Apr" },
    { image: "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=200&h=260&fit=crop", views: "8.7K", date: "3 Apr" },
  ],
  countries: [
    { name: "India", pct: 43.7 },
    { name: "United States", pct: 9.2 },
    { name: "Uzbekistan", pct: 4.3 },
    { name: "Syria", pct: 4.0 },
  ],
  cities: [
    { name: "Delhi", pct: 1.7 },
    { name: "Mumbai", pct: 1.1 },
    { name: "New York", pct: 1.0 },
    { name: "Hyderabad", pct: 0.8 },
  ],
  ageRanges: [
    { range: "18-24", pct: 35.8 },
    { range: "13-17", pct: 29.0 },
    { range: "25-34", pct: 22.1 },
    { range: "35-44", pct: 7.9 },
  ],
  gender: [
    { name: "Men", pct: 75.4, color: "#D32FE0" },
    { name: "Women", pct: 24.6, color: "#5B21B6" },
  ],
  profileActivityTotal: 9297,
  profileActivityChange: "+61,880.0%",
  profileActivityCompare: "vs Mar 6 - Apr 4",
  profileVisits: 9297,
  profileVisitsChange: "+61,880.0%",
  linkTaps: 0,
  linkTapsChange: "--",
};

const ViewsDetailScreen = () => {
  const navigate = useNavigate();
  const hasSavedRef = useRef<boolean>(typeof window !== "undefined" && !!getPersistentItem("ig_views_detail_data"));
  const [data, setData] = useState<ViewsData>(() => getPersistentJson("ig_views_detail_data", defaultData));
  const [isEditing, setIsEditing] = useState(false);
  const [contentTab, setContentTab] = useState("All");
  const [isLoading, setIsLoading] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setIsLoading(false), 550);
    return () => clearTimeout(t);
  }, []);
  const usernameVersion = useActiveUsernameVersion();
  const dataScopeRef = useRef(getPersistentScope());
  useEffect(() => {
    void usernameVersion;
    const nextScope = getPersistentScope();
    if (dataScopeRef.current === nextScope) return;
    dataScopeRef.current = nextScope;
    hasSavedRef.current = !!getPersistentItem("ig_views_detail_data");
    setData(getPersistentJson("ig_views_detail_data", defaultData));
  }, [usernameVersion]);
  const topContent = useMemo(() => {
    void usernameVersion;
    if (isEditing) return data.topContent;
    // If user has saved their own edits, always show the saved data.
    if (hasSavedRef.current) return data.topContent;
    const real = getInsightTopReels("views", 4).map(item => ({ image: item.image, views: item.value, date: item.date }));
    if (real.length > 0) return real;
    return data.topContent;
  }, [data.topContent, isEditing, usernameVersion]);

  // Edit mode is only entered intentionally via a double-click/tap on the
  // screen title. We deliberately avoid long-press body triggers so that
  // screen recordings or normal scrolling never flip the screen into the
  // editor.

  const saveChanges = () => {
    try {
      setPersistentJson("ig_views_detail_data", data);
      hasSavedRef.current = true;
    } catch (e) {
      console.warn("[ViewsDetail] save failed (likely quota):", e);
      try {
        const slim = { ...data, topContent: data.topContent.map(c => ({ ...c, image: c.image?.startsWith("data:") ? "" : c.image })) };
        setPersistentJson("ig_views_detail_data", slim);
        hasSavedRef.current = true;
      } catch (e2) {
        console.error("[ViewsDetail] save retry failed:", e2);
      }
    }
    setIsEditing(false);
  };

  const clampPct = (value: number) => Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const pctBarStyle = (pct: number) => ({
    width: `${clampPct(pct)}%`,
    minWidth: clampPct(pct) > 0 ? 6 : 0,
  });

  // Instagram color: green for positive change, red for negative, muted for neutral/--
  const changeColor = (val: string | undefined) => {
    if (!val) return "text-muted-foreground";
    const t = val.trim();
    if (t.startsWith("+")) return "text-[hsl(142_71%_38%)]";
    if (t.startsWith("-")) return "text-[hsl(0_72%_51%)]";
    return "text-muted-foreground";
  };

  const updateField = <K extends keyof ViewsData>(field: K, value: ViewsData[K]) => {
    setData(prev => ({ ...prev, [field]: value }));
  };

  const toggleEditMode = () => {
    if (!isEditing) {
      setData(prev => ({ ...prev, topContent: topContent.map(item => ({ ...item })) }));
    }
    setIsEditing(e => !e);
    if (window.navigator.vibrate) window.navigator.vibrate(50);
  };

  const lastTapRef = useRef<number>(0);
  const handleTitleTap = () => {
    toggleEditMode();
  };

  // Auto-calc helpers: keep follower/non-follower percentages summing to 100
  // as the user types, so the editor reflects real-time math.
  const updateFollowerPct = (raw: number) => {
    const v = clampPct(Number.isFinite(raw) ? raw : 0);
    const other = Math.round((100 - v) * 10) / 10;
    setData(prev => ({ ...prev, followerPct: v, nonFollowerPct: other }));
  };
  const updateNonFollowerPct = (raw: number) => {
    const v = clampPct(Number.isFinite(raw) ? raw : 0);
    const other = Math.round((100 - v) * 10) / 10;
    setData(prev => ({ ...prev, nonFollowerPct: v, followerPct: other }));
  };

  const handleImageUpload = (index: number) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e: Event) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (readerEvent) => {
        const src = readerEvent.target?.result as string;
        const img = new Image();
        img.onload = () => {
          const maxW = 400;
          const scale = Math.min(1, maxW / img.width);
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement("canvas");
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx?.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL("image/jpeg", 0.75);
          const content = [...data.topContent];
          content[index] = { ...content[index], image: compressed };
          updateField('topContent', content);
        };
        img.onerror = () => {
          const content = [...data.topContent];
          content[index] = { ...content[index], image: src };
          updateField('topContent', content);
        };
        img.src = src;
      };
      reader.readAsDataURL(file);
    };
    input.click();
  };

  const formatCount = (n: number) => n.toLocaleString();

  // Donut math
  const R = 82;
  const C = 2 * Math.PI * R;
  const followerArc = (data.followerPct / 100) * C;
  const nonFollowerArc = (data.nonFollowerPct / 100) * C;
  const gap = C * 0.005;

  if (isLoading) return <InsightDetailSkeleton />;

  return (
    <div className="pb-4 min-h-screen bg-background select-none relative text-foreground animate-fade-in">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-background">
        <div className="flex items-center justify-between px-4 h-[44px]">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/analytics')} className="text-foreground">
              <ArrowLeft size={24} strokeWidth={2} />
            </button>
            <h1
              className="text-[16px] font-bold text-foreground select-none"
              onClick={handleTitleTap}
              onDoubleClick={toggleEditMode}
            >Views</h1>
          </div>
          <div className="flex items-center gap-3">
            {isEditing && (
              <button onClick={saveChanges} className="bg-[hsl(var(--ig-blue))] text-primary-foreground p-1.5 rounded-full shadow-lg">
                <Check size={18} strokeWidth={3} />
              </button>
            )}
            <Info size={22} strokeWidth={1.5} className="text-foreground" />
          </div>
        </div>
        <div className="flex items-center justify-between px-4 py-2.5">
          <button className="flex items-center gap-1 bg-secondary border border-border rounded-full px-3 py-1 text-[13px] font-medium text-foreground">
            {isEditing ? (
              <input className="bg-transparent text-[13px] font-medium outline-none w-20 text-foreground" value={data.dateRange} onChange={e => updateField('dateRange', e.target.value)} />
            ) : data.dateRange} <ChevronDown size={14} strokeWidth={2} />
          </button>
          <span className="text-[13px] font-semibold text-foreground">
            {isEditing ? (
              <span className="flex items-center gap-1">
                <input className="w-12 bg-secondary rounded text-center text-[13px] outline-none text-foreground" value={data.startDate} onChange={e => updateField('startDate', e.target.value)} />
                -
                <input className="w-12 bg-secondary rounded text-center text-[13px] outline-none text-foreground" value={data.endDate} onChange={e => updateField('endDate', e.target.value)} />
              </span>
            ) : `${data.startDate} - ${data.endDate}`}
          </span>
        </div>
        <div className="h-[0.5px] bg-border" />
      </header>

      <div>
        {/* Donut Chart */}
        <div className="flex justify-center pt-4 pb-6">
          <div className="relative w-[210px] h-[210px]">
            <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90">
              <circle cx="100" cy="100" r={R} fill="none" stroke="hsl(var(--secondary))" strokeWidth="9" />
              {/* Non-followers (purple, major arc) */}
              <circle cx="100" cy="100" r={R} fill="none" stroke="#6C3AED" strokeWidth="9"
                strokeDasharray={`${nonFollowerArc} ${C}`}
                strokeLinecap="round" />
              {/* Followers (pink/magenta, minor arc) */}
              <circle cx="100" cy="100" r={R} fill="none" stroke="#D946EF" strokeWidth="9"
                strokeDasharray={`${followerArc} ${C}`}
                strokeDashoffset={`${-nonFollowerArc - gap}`}
                strokeLinecap="round" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[11px] text-muted-foreground mb-0.5">Views</span>
              {isEditing ? (
                (() => {
                  const len = String(data.views).length;
                  const size = len <= 6 ? 32 : len <= 8 ? 24 : len <= 10 ? 20 : 17;
                  return (
                    <input
                      type="number" value={data.views}
                      onChange={e => updateField('views', parseInt(e.target.value) || 0)}
                      style={{ fontSize: `${size}px` }}
                      className="font-bold text-foreground bg-secondary rounded px-1 outline-none w-[150px] text-center"
                    />
                  );
                })()
              ) : (
                (() => {
                  const txt = data.views.toLocaleString();
                  const len = txt.length;
                  const size = len <= 7 ? 36 : len <= 9 ? 28 : len <= 11 ? 23 : 19;
                  return (
                    <span
                      style={{ fontSize: `${size}px` }}
                      className="font-bold text-foreground tracking-tight px-4 text-center leading-none"
                    >
                      {txt}
                    </span>
                  );
                })()
              )}
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="px-4 space-y-1 mb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-[7px] w-[7px] rounded-full bg-[#D946EF]" />
              <span className="text-[14px] text-foreground">Followers</span>
            </div>
            {isEditing ? (
              <DecimalInput className="w-16 bg-secondary rounded text-right text-[14px] outline-none text-foreground" value={data.followerPct} onChange={updateFollowerPct} />
            ) : (
              <span className="text-[14px] text-foreground">{fmtPct(data.followerPct)}%</span>
            )}
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-[7px] w-[7px] rounded-full bg-[#6C3AED]" />
              <span className="text-[14px] text-foreground">Non-followers</span>
            </div>
            {isEditing ? (
              <DecimalInput className="w-16 bg-secondary rounded text-right text-[14px] outline-none text-foreground" value={data.nonFollowerPct} onChange={updateNonFollowerPct} />
            ) : (
              <span className="text-[14px] text-foreground">{fmtPct(data.nonFollowerPct)}%</span>
            )}
          </div>
        </div>

        <div className="h-px bg-border/40 mx-4" />

        {/* Accounts Reached */}
        <div className="px-4 py-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[14px] text-foreground">Accounts reached</span>
            <div className="text-right">
              {isEditing ? (
                <input className="w-20 bg-secondary rounded text-right text-[14px] font-semibold outline-none text-foreground" value={data.accountsReached} onChange={e => updateField('accountsReached', parseInt(e.target.value) || 0)} />
              ) : (
                <span className="text-[14px] text-foreground font-semibold">{formatCount(data.accountsReached)}</span>
              )}
               {isEditing ? (
                 <input className={cn("w-14 bg-secondary rounded text-right text-[11px] outline-none block ml-auto mt-0.5", changeColor(data.accountsReachedChange))} value={data.accountsReachedChange} onChange={e => updateField('accountsReachedChange', e.target.value)} />
               ) : (
                 <p className={cn("text-[11px]", changeColor(data.accountsReachedChange))}>{data.accountsReachedChange}</p>
               )}
            </div>
          </div>
        </div>

        <div className="h-px bg-border/40 mx-4" />

        {/* By content type */}
        <div className="px-4 py-4">
          <h3 className="text-[15px] font-bold text-foreground mb-3.5">By content type</h3>
          <div className="flex gap-2 mb-4">
            {["All", "Followers", "Non-followers"].map(t => (
              <button key={t} onClick={() => setContentTab(t)}
                className={cn("px-4 py-1.5 rounded-full text-[13px] font-medium border transition-colors",
                  contentTab === t 
                    ? "bg-secondary text-foreground border-border font-semibold" 
                    : "bg-transparent text-foreground border-border"
                )}>
                {t}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            {data.contentTypes.map((type, i) => (
              <div key={type.name}>
                <div className="flex justify-between items-center mb-1.5">
                  <span className="text-[13px] text-foreground">{type.name}</span>
                  <span className="text-[13px] font-semibold text-foreground">
                    {isEditing ? (
                      <DecimalInput className="w-12 bg-secondary rounded text-right text-[13px] font-semibold outline-none text-foreground" value={type.total} onChange={(v) => {
                        const n = [...data.contentTypes]; n[i].total = v; updateField('contentTypes', n);
                      }} />
                    ) : `${fmtPct(type.total)}%`}
                  </span>
                </div>
                <div className="h-[8px] w-full bg-secondary rounded-full flex overflow-hidden">
                  <div className="bg-[#D946EF]" style={{ width: `${type.followerPct}%` }} />
                  <div className="bg-[#6C3AED]" style={{ width: `${type.nonFollowerPct}%` }} />
                </div>
                {isEditing && (
                  <div className="mt-2 grid grid-cols-2 gap-4">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-2 rounded-full bg-[#D946EF]" />
                      <DecimalInput className="w-12 bg-secondary rounded text-[11px] font-bold outline-none text-foreground" value={type.followerPct} onChange={(f) => {
                        const n = [...data.contentTypes];
                        n[i] = { ...n[i], followerPct: f, total: Math.round((f + n[i].nonFollowerPct) * 10) / 10 };
                        updateField('contentTypes', n);
                      }} />
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-2 rounded-full bg-[#6C3AED]" />
                      <DecimalInput className="w-12 bg-secondary rounded text-[11px] font-bold outline-none text-foreground" value={type.nonFollowerPct} onChange={(nf) => {
                        const n = [...data.contentTypes];
                        n[i] = { ...n[i], nonFollowerPct: nf, total: Math.round((n[i].followerPct + nf) * 10) / 10 };
                        updateField('contentTypes', n);
                      }} />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Legend dots */}
          <div className="flex justify-center gap-6 mt-4">
            <div className="flex items-center gap-1.5">
              <div className="h-[6px] w-[6px] rounded-full bg-[#D946EF]" />
              <span className="text-[11px] text-muted-foreground">Followers</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="h-[6px] w-[6px] rounded-full bg-[#6C3AED]" />
              <span className="text-[11px] text-muted-foreground">Non-followers</span>
            </div>
          </div>
        </div>

        <div className="h-[6px] bg-secondary/40" />

        {/* By top content */}
        <div className="px-4 py-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-[15px] font-bold text-foreground">By top content</h3>
            <button className="text-[13px] text-[hsl(var(--ig-blue))] font-semibold">See All</button>
          </div>
          
          <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-2">
            {topContent.map((item, i) => (
              <div key={i} className="flex-shrink-0" style={{ width: 'calc((100% - 24px) / 4)' }}>
                <div 
                  onClick={() => isEditing && handleImageUpload(i)}
                  className={cn("relative rounded-[10px] overflow-hidden aspect-[3/4.5]", isEditing && "cursor-pointer ring-2 ring-[hsl(var(--ig-blue))]")}
                >
                  <img src={item.image} alt="" className="w-full h-full object-cover" />
                  {/* Reels play icon top-right */}
                  <div className="absolute top-1.5 right-1.5">
                    <img src={reelsIcon} alt="" className="w-[14px] h-[14px] invert" />
                  </div>
                  {/* Views count bottom-center */}
                  <div className="absolute bottom-2 left-0 right-0 flex justify-center items-center gap-[3px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                    <svg width="14" height="12" viewBox="0 0 120 100">
                      <defs>
                        <mask id={`eye-views-${i}`}>
                          <rect width="120" height="100" fill="white" />
                          <circle cx="74" cy="48" r="14" fill="black" />
                        </mask>
                      </defs>
                      <path d="M15 45 C30 8, 90 8, 105 45" stroke="white" strokeWidth="10" strokeLinecap="round" fill="none" />
                      <circle cx="60" cy="62" r="30" fill="white" mask={`url(#eye-views-${i})`} />
                    </svg>
                    <span className="text-white text-[13px] font-bold">{item.views}</span>
                  </div>
                  {isEditing && (
                    <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center gap-1">
                      <input className="w-14 bg-background text-foreground rounded text-center text-[9px] font-bold outline-none py-0.5" value={item.views} onClick={e => e.stopPropagation()} onChange={e => {
                        const n = [...data.topContent]; n[i].views = e.target.value; updateField('topContent', n);
                      }} />
                      <div className="bg-background/90 p-1 rounded-full">
                        <Camera size={12} className="text-[hsl(var(--ig-blue))]" />
                      </div>
                    </div>
                  )}
                </div>
                <div className="mt-1 text-center">
                  {isEditing ? (
                    <input className="bg-secondary rounded text-[10px] w-full text-center outline-none text-foreground" value={item.date} onChange={e => {
                      const n = [...data.topContent]; n[i].date = e.target.value; updateField('topContent', n);
                    }} />
                  ) : (
                    <span className="text-[11px] text-muted-foreground">{item.date}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="h-[6px] bg-secondary/40" />

        {/* Audience */}
        <div className="py-4">
          <div className="px-4 flex items-center gap-2 mb-2">
            <h3 className="text-[15px] font-bold text-foreground">Audience</h3>
            <Info size={16} strokeWidth={1.5} className="text-muted-foreground" />
          </div>

          <div className="flex gap-1.5 overflow-x-auto hide-scrollbar px-4 pb-2">
            {/* Towns/Cities */}
            <div className="flex-shrink-0 w-[92%] bg-background border border-border rounded-[6px] pl-4 pr-6 py-5">
              <h4 className="text-[14px] font-bold text-foreground mb-2.5">Top towns/cities</h4>
              <div className="space-y-1">
                {data.cities.map((city, i) => (
                  <div key={`city-${i}`}>
                    {isEditing ? (
                      <input className="w-full h-6 text-[13px] text-foreground bg-secondary rounded px-2 outline-none mb-1" value={city.name} onChange={e => {
                        const n = data.cities.map((item, idx) => idx === i ? { ...item, name: e.target.value } : item); updateField('cities', n);
                      }} />
                    ) : (
                      <p className="text-[13px] text-foreground truncate -mb-1">{city.name}</p>
                    )}
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-[6px] bg-secondary rounded-full overflow-hidden">
                        <div className="h-full bg-[#D946EF] rounded-full" style={pctBarStyle(city.pct)} />
                      </div>
                      {isEditing ? (
                        <DecimalInput className="shrink-0 h-6 bg-secondary rounded text-[13px] outline-none text-foreground w-14 text-right px-2 font-semibold" value={city.pct} onChange={(v) => {
                          const n = data.cities.map((item, idx) => idx === i ? { ...item, pct: clampPct(v) } : item); updateField('cities', n);
                        }} />
                      ) : (
                        <span className="shrink-0 text-[13px] font-semibold text-foreground text-right">{fmtPct(city.pct)}%</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Countries */}
            <div className="flex-shrink-0 w-[92%] bg-background border border-border rounded-[6px] pl-4 pr-6 py-5">
              <h4 className="text-[14px] font-bold text-foreground mb-2.5">Top countries</h4>
              <div className="space-y-1">
                {data.countries.map((country, i) => (
                  <div key={`country-${i}`}>
                    {isEditing ? (
                      <input className="w-full h-6 text-[13px] text-foreground bg-secondary rounded px-2 outline-none mb-1" value={country.name} onChange={e => {
                        const n = data.countries.map((item, idx) => idx === i ? { ...item, name: e.target.value } : item); updateField('countries', n);
                      }} />
                    ) : (
                      <p className="text-[13px] text-foreground truncate -mb-1">{country.name}</p>
                    )}
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-[6px] bg-secondary rounded-full overflow-hidden">
                        <div className="h-full bg-[#D946EF] rounded-full" style={pctBarStyle(country.pct)} />
                      </div>
                      {isEditing ? (
                        <DecimalInput className="shrink-0 h-6 bg-secondary rounded text-[13px] outline-none text-foreground w-14 text-right px-2 font-semibold" value={country.pct} onChange={(v) => {
                          const n = data.countries.map((item, idx) => idx === i ? { ...item, pct: clampPct(v) } : item); updateField('countries', n);
                        }} />
                      ) : (
                        <span className="shrink-0 text-[13px] font-semibold text-foreground text-right">{fmtPct(country.pct)}%</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Age Ranges */}
            <div className="flex-shrink-0 w-[92%] bg-background border border-border rounded-[6px] pl-4 pr-6 py-5">
              <h4 className="text-[14px] font-bold text-foreground mb-2.5">Top age ranges</h4>
              <div className="space-y-1">
                {data.ageRanges.map((range, i) => (
                  <div key={`age-${i}`}>
                    {isEditing ? (
                      <input className="w-full h-6 text-[13px] text-foreground bg-secondary rounded px-2 outline-none mb-1" value={range.range} onChange={e => {
                        const n = data.ageRanges.map((item, idx) => idx === i ? { ...item, range: e.target.value } : item); updateField('ageRanges', n);
                      }} />
                    ) : (
                      <p className="text-[13px] text-foreground truncate -mb-1">{range.range}</p>
                    )}
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-[6px] bg-secondary rounded-full overflow-hidden">
                        <div className="h-full bg-[#D946EF] rounded-full" style={pctBarStyle(range.pct)} />
                      </div>
                      {isEditing ? (
                        <DecimalInput className="shrink-0 h-6 bg-secondary rounded text-[13px] outline-none text-foreground w-14 text-right px-2 font-semibold" value={range.pct} onChange={(v) => {
                          const n = data.ageRanges.map((item, idx) => idx === i ? { ...item, pct: clampPct(v) } : item); updateField('ageRanges', n);
                        }} />
                      ) : (
                        <span className="shrink-0 text-[13px] font-semibold text-foreground text-right">{fmtPct(range.pct)}%</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Gender */}
            <div className="flex-shrink-0 w-[92%] bg-background border border-border rounded-[6px] pl-4 pr-6 py-5">
              <h4 className="text-[14px] font-bold text-foreground mb-3">Gender</h4>
              <div className="space-y-1">
                {data.gender.map((g, i) => (
                  <div key={`gender-${i}`}>
                    {isEditing ? (
                      <input className="w-full h-7 text-[13px] text-foreground bg-secondary rounded px-2 outline-none mb-1.5" value={g.name} onChange={e => {
                        const n = data.gender.map((item, idx) => idx === i ? { ...item, name: e.target.value } : item); updateField('gender', n);
                      }} />
                    ) : (
                      <p className="text-[13px] text-foreground truncate -mb-1">{g.name}</p>
                    )}
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-[6px] bg-secondary rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ ...pctBarStyle(g.pct), backgroundColor: g.color }} />
                      </div>
                      {isEditing ? (
                        <DecimalInput className="shrink-0 h-7 bg-secondary rounded text-[13px] outline-none text-foreground w-14 text-right px-2 font-semibold" value={g.pct} onChange={(v) => {
                          const n = data.gender.map((item, idx) => idx === i ? { ...item, pct: clampPct(v) } : item); updateField('gender', n);
                        }} />
                      ) : (
                        <span className="shrink-0 text-[14px] font-bold text-foreground text-right">{fmtPct(g.pct)}%</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="h-[6px] bg-secondary/40" />

        {/* Profile activity */}
        <div className="px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-[15px] font-bold text-foreground">Profile activity</h3>
              <Info size={16} strokeWidth={1.5} className="text-muted-foreground" />
            </div>
            <div className="text-right">
              {isEditing ? (
                <input className="w-14 bg-secondary rounded text-right font-semibold text-[15px] outline-none text-foreground" value={data.profileActivityTotal} onChange={e => updateField('profileActivityTotal', parseInt(e.target.value) || 0)} />
              ) : (
                <span className="text-[15px] font-semibold text-foreground">{data.profileActivityTotal}</span>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between mb-4">
            <span className="text-[11px] text-muted-foreground">
              {isEditing ? (
                <input className="w-28 bg-secondary rounded text-[11px] outline-none text-muted-foreground" value={data.profileActivityCompare} onChange={e => updateField('profileActivityCompare', e.target.value)} />
              ) : data.profileActivityCompare}
            </span>
            {isEditing ? (
              <input className={cn("w-14 bg-secondary rounded text-right text-[11px] outline-none", changeColor(data.profileActivityChange))} value={data.profileActivityChange} onChange={e => updateField('profileActivityChange', e.target.value)} />
            ) : (
              <span className={cn("text-[11px]", changeColor(data.profileActivityChange))}>{data.profileActivityChange}</span>
            )}
          </div>
          
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-[14px] text-foreground">Profile visits</p>
              <div className="text-right">
                {isEditing ? (
                  <input className="w-14 bg-secondary rounded text-right font-semibold text-[14px] outline-none text-foreground" value={data.profileVisits} onChange={e => updateField('profileVisits', parseInt(e.target.value) || 0)} />
                ) : (
                  <p className="text-[14px] text-foreground font-semibold">{data.profileVisits}</p>
                )}
                {isEditing ? (
                  <input className={cn("w-14 bg-secondary rounded text-right text-[11px] outline-none block ml-auto mt-0.5", changeColor(data.profileVisitsChange))} value={data.profileVisitsChange} onChange={e => updateField('profileVisitsChange', e.target.value)} />
                ) : (
                  <p className={cn("text-[11px]", changeColor(data.profileVisitsChange))}>{data.profileVisitsChange}</p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <p className="text-[14px] text-foreground">External link taps</p>
              <div className="text-right">
                {isEditing ? (
                  <input className="w-14 bg-secondary rounded text-right font-semibold text-[14px] outline-none text-foreground" value={data.linkTaps} onChange={e => updateField('linkTaps', parseInt(e.target.value) || 0)} />
                ) : (
                  <p className="text-[14px] text-foreground font-semibold">{data.linkTaps}</p>
                )}
                {isEditing ? (
                  <input className={cn("w-14 bg-secondary rounded text-right text-[11px] outline-none block ml-auto mt-0.5", changeColor(data.linkTapsChange))} value={data.linkTapsChange ?? "--"} onChange={e => updateField('linkTapsChange', e.target.value)} />
                ) : (
                  <p className={cn("text-[11px]", changeColor(data.linkTapsChange))}>{data.linkTapsChange ?? "--"}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {isEditing && (
          <motion.div 
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="fixed bottom-10 left-0 right-0 flex justify-center z-[60]"
          >
            <button 
              onClick={saveChanges}
              className="bg-[hsl(var(--ig-blue))] text-primary-foreground font-bold py-3 px-10 rounded-full shadow-2xl active:scale-[0.98] flex items-center gap-2 text-[14px]"
            >
              <Check size={18} strokeWidth={3} />
              SAVE CHANGES
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ViewsDetailScreen;
