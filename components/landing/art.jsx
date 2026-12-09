import { Play } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/**
 * Hand-built SVG "photographs" used to show the product on the landing page.
 * Pure SVG: zero image requests, crisp at any size, no layout shift.
 */
const SCENES = {
  sunset: { sky: ["#ff9a76", "#ffd29d", "#7b5ea7"], sun: "#fff3c4", far: "#5b3f7a", near: "#2c1d4a" },
  alpine: { sky: ["#9ec5ff", "#e3efff", "#fdf4e3"], sun: "#ffffff", far: "#6f8fbd", near: "#35507a" },
  ocean: { sky: ["#ffd9a0", "#ffb3a7", "#6a8fd8"], sun: "#fff0c9", far: "#2d6aa3", near: "#133e6b" },
  night: { sky: ["#140f33", "#3b2a78", "#c05d9e"], sun: "#ffe9b8", far: "#241a52", near: "#0f0a2a" },
  meadow: { sky: ["#bfe8ff", "#f3fbff", "#fff4d6"], sun: "#fff6c9", far: "#7fbf6a", near: "#3f8a4f" },
  rose: { sky: ["#ffc4d6", "#ffe3ea", "#ffd9b8"], sun: "#ffffff", far: "#d97a97", near: "#8e3a62" },
};

export function Photo({ scene = "sunset", id, className, children, video, label }) {
  const c = SCENES[scene];
  const g = `ph-${scene}-${id}`;
  return (
    <div className={cn("relative overflow-hidden bg-zinc-200", className)}>
      <svg viewBox="0 0 120 150" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden="true">
        <defs>
          <linearGradient id={g} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={c.sky[0]} />
            <stop offset=".55" stopColor={c.sky[1]} />
            <stop offset="1" stopColor={c.sky[2]} />
          </linearGradient>
          <radialGradient id={`${g}-s`}>
            <stop offset="0" stopColor={c.sun} />
            <stop offset="1" stopColor={c.sun} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="120" height="150" fill={`url(#${g})`} />
        <circle cx="78" cy="68" r="34" fill={`url(#${g}-s)`} opacity=".9" />
        <circle cx="78" cy="68" r="9" fill={c.sun} />
        <path d="M0 98 L22 74 L40 92 L62 62 L88 96 L104 80 L120 96 V150 H0Z" fill={c.far} opacity=".85" />
        <path d="M0 118 Q30 100 58 116 T120 108 V150 H0Z" fill={c.near} />
        {scene === "night" && [[12, 14], [34, 30], [58, 10], [96, 22], [104, 44], [20, 52]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="0.9" fill="#fff" />)}
        {scene === "rose" && [[20, 120], [50, 130], [86, 124], [104, 134]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="7" fill="#ffd0df" opacity=".7" />)}
      </svg>
      <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-white/10" />
      {video && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-9 items-center justify-center rounded-full bg-white/90 shadow-lg backdrop-blur">
            <Play className="ml-0.5 size-3.5 fill-ink-950 text-ink-950" />
          </span>
        </span>
      )}
      {label && (
        <span className="absolute bottom-2 left-2 rounded-md bg-black/35 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur">{label}</span>
      )}
      {children}
    </div>
  );
}

const WALL = [
  { scene: "sunset", h: "h-36" },
  { scene: "alpine", h: "h-24", video: true },
  { scene: "rose", h: "h-32" },
  { scene: "ocean", h: "h-28" },
  { scene: "night", h: "h-40" },
  { scene: "meadow", h: "h-24" },
  { scene: "alpine", h: "h-32" },
  { scene: "sunset", h: "h-24", video: true },
  { scene: "rose", h: "h-36" },
];

function Chrome({ url, children, dark, className }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border shadow-lift", dark ? "border-white/10 bg-ink-900" : "border-line bg-white", className)}>
      <div className={cn("flex items-center gap-2 border-b px-3.5 py-2.5", dark ? "border-white/10" : "border-line")}>
        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
        <span className="size-2.5 rounded-full bg-[#febc2e]" />
        <span className="size-2.5 rounded-full bg-[#28c840]" />
        <span className={cn("mx-auto max-w-[60%] truncate rounded-md px-3 py-0.5 font-mono text-[10px]", dark ? "bg-white/5 text-zinc-400" : "bg-canvas text-ink-500")}>
          {url}
        </span>
        <span className="w-10" />
      </div>
      {children}
    </div>
  );
}

/** The public masonry gallery as a guest sees it. */
export function GalleryMock({ className, cols = 3 }) {
  const columns = Array.from({ length: cols }, (_, c) => WALL.filter((_, i) => i % cols === c));
  return (
    <Chrome url="droptogether.app/gallery/k7Hq2…" className={className}>
      <div className="relative h-24 overflow-hidden bg-ink-950">
        <Photo scene="night" id="hero" className="absolute inset-0 size-full opacity-80" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950/80 to-transparent" />
        <div className="absolute bottom-3 left-4">
          <div className="text-[9px] tracking-[0.18em] text-white/70 uppercase">Event gallery</div>
          <div className="font-display text-2xl leading-none text-white">Priya &amp; Arjun</div>
        </div>
        <div className="absolute right-3 bottom-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-medium text-ink-950">Download all</div>
      </div>
      <div className="flex gap-2 bg-canvas p-2.5">
        {columns.map((col, ci) => (
          <div key={ci} className="flex flex-1 flex-col gap-2">
            {col.map((t, i) => (
              <Photo key={i} id={`${ci}${i}`} scene={t.scene} video={t.video} className={cn("rounded-xl", t.h)} />
            ))}
          </div>
        ))}
      </div>
    </Chrome>
  );
}

/** A phone showing the guest upload screen. */
export function PhoneMock({ className }) {
  return (
    <div className={cn("relative w-[220px] rounded-[34px] border border-white/15 bg-ink-900 p-2 shadow-lift", className)}>
      <div className="absolute top-3.5 left-1/2 z-10 h-4 w-16 -translate-x-1/2 rounded-full bg-black" />
      <div className="overflow-hidden rounded-[27px] bg-white">
        <div className="bg-gradient-to-b from-brand-50 to-white px-4 pt-9 pb-4">
          <div className="text-[9px] font-medium tracking-[0.16em] text-brand-600 uppercase">You&apos;re invited</div>
          <div className="mt-1 font-display text-[22px] leading-[1.05] text-ink-950">Sangeet Night</div>
          <div className="mt-1 text-[10px] text-ink-500">Share your photos &amp; videos</div>
          <div className="mt-3 flex flex-col items-center rounded-xl border border-dashed border-brand-300 bg-white/80 py-3.5">
            <div className="flex size-8 items-center justify-center rounded-full bg-brand-600 text-white">
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4m0 0-4 4m4-4 4 4M4 20h16" /></svg>
            </div>
            <div className="mt-1.5 text-[10px] font-medium text-ink-950">Tap to add photos</div>
          </div>
        </div>
        <div className="flex flex-col gap-2 px-3 pb-4">
          {[
            ["sunset", "IMG_4021.HEIC", 100],
            ["alpine", "VID_0388.MOV", 72],
            ["rose", "IMG_4025.JPG", 34],
          ].map(([sc, name, p]) => (
            <div key={name} className="flex items-center gap-2 rounded-xl border border-line p-1.5">
              <Photo scene={sc} id={name} className="size-9 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10px] font-medium text-ink-950">{name}</div>
                <div className="mt-1 h-1 rounded-full bg-zinc-100">
                  <div className={cn("h-1 rounded-full", p === 100 ? "bg-emerald-500" : "bg-brand-500")} style={{ width: `${p}%` }} />
                </div>
              </div>
              <span className="text-[9px] text-ink-500">{p === 100 ? "Done" : `${p}%`}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The organizer's sharing controls. */
export function SharingMock({ className }) {
  return (
    <Chrome url="droptogether.app/dashboard/events/…" className={className}>
      <div className="bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold text-ink-950">Public gallery</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
            <span className="size-1.5 rounded-full bg-emerald-500" /> Live
          </span>
        </div>
        <div className="mt-3 grid grid-cols-[1fr_auto] gap-3">
          <div className="flex flex-col gap-2">
            <div className="rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-[10px] text-ink-700">droptogether.app/gallery/k7Hq2Xp9…</div>
            {[
              ["Sharing enabled", true],
              ["Allow downloads", true],
            ].map(([l, on]) => (
              <div key={l} className="flex items-center justify-between rounded-lg border border-line px-3 py-2">
                <span className="text-[11px] text-ink-900">{l}</span>
                <span className={cn("flex h-4 w-7 items-center rounded-full p-0.5", on ? "justify-end bg-emerald-500" : "bg-zinc-300")}>
                  <span className="size-3 rounded-full bg-white" />
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between rounded-lg border border-line px-3 py-2">
              <span className="text-[11px] text-ink-900">Expires</span>
              <span className="text-[10px] text-ink-500">31 Dec, 11:59 PM</span>
            </div>
          </div>
          <div className="flex w-24 flex-col items-center rounded-xl border border-line p-2">
            <svg viewBox="0 0 21 21" className="size-full" shapeRendering="crispEdges" aria-hidden="true">
              <rect width="21" height="21" fill="#fff" />
              {QR.map(([x, y], i) => <rect key={i} x={x} y={y} width="1" height="1" fill="#08080f" />)}
              {[[0, 0], [14, 0], [0, 14]].map(([x, y]) => (
                <g key={x + "" + y}>
                  <rect x={x} y={y} width="7" height="7" fill="#08080f" />
                  <rect x={x + 1} y={y + 1} width="5" height="5" fill="#fff" />
                  <rect x={x + 2} y={y + 2} width="3" height="3" fill="#08080f" />
                </g>
              ))}
            </svg>
            <span className="mt-1 text-[9px] text-ink-500">Scan to view</span>
          </div>
        </div>
      </div>
    </Chrome>
  );
}

// Deterministic pseudo-QR pattern (decorative).
const QR = Array.from({ length: 21 * 21 }, (_, i) => [i % 21, Math.floor(i / 21)]).filter(([x, y], i) => {
  const inFinder = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
  return !inFinder && ((x * 7 + y * 13 + x * y) % 5 < 2 || (i * 31) % 11 === 0);
});
