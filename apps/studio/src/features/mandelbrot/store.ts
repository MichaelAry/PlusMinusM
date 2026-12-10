import { create } from "zustand";
import { paletteNames, type Palette } from "./palettes";

export const qualities = { preview: [240,180], standard: [480,360], high: [840,630] } as const;
export type Quality = keyof typeof qualities;
export interface Settings { palette: Palette; maxIter: number; quality: Quality; overlay: boolean; workers: number; tileSize: number; analytic: boolean; periodic: boolean; symmetry: boolean; cache: boolean; resume: boolean; adaptive: boolean; preview: boolean; snapPan: boolean }
const defaults: Settings = { palette: "Graphite Amber", maxIter: 64, quality: "standard", overlay: true, workers: 4, tileSize: 40, analytic: true, periodic: true, symmetry: true, cache: true, resume: true, adaptive: false, preview: true, snapPan: false };
const key = "studio5:mandelbrot:settings:v1";
function load(): Settings {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!v || typeof v !== "object") return defaults;
    return {
      palette: paletteNames.includes(v.palette) ? v.palette : defaults.palette,
      maxIter: Number.isInteger(v.maxIter) && v.maxIter >= 32 && v.maxIter <= 1024 ? v.maxIter : defaults.maxIter,
      quality: Object.hasOwn(qualities, v.quality) ? v.quality : defaults.quality,
      overlay: typeof v.overlay === "boolean" ? v.overlay : defaults.overlay,
      workers: Number.isInteger(v.workers)&&v.workers>=1&&v.workers<=8?v.workers:defaults.workers,
      tileSize: [16,24,32,40].includes(v.tileSize)?v.tileSize:defaults.tileSize,
      analytic: typeof v.analytic==="boolean"?v.analytic:defaults.analytic,
      periodic: typeof v.periodic==="boolean"?v.periodic:defaults.periodic,
      symmetry: typeof v.symmetry==="boolean"?v.symmetry:defaults.symmetry,
      cache: typeof v.cache==="boolean"?v.cache:defaults.cache,
      resume: typeof v.resume==="boolean"?v.resume:defaults.resume,
      adaptive: typeof v.adaptive==="boolean"?v.adaptive:defaults.adaptive,
      preview: typeof v.preview==="boolean"?v.preview:defaults.preview,
      snapPan: typeof v.snapPan==="boolean"?v.snapPan:defaults.snapPan,
    };
  } catch { return defaults; }
}
export const useMandelbrotSettings = create<Settings & { update: (change: Partial<Settings>) => void }>((set) => ({
  ...load(),
  update: (change) => set(s => {
    const { update: _update, ...settings } = s;
    void _update;
    const next = { ...settings, ...change };
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  }),
}));
