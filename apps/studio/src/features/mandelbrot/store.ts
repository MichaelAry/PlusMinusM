import { create } from "zustand";
import { paletteNames, type Palette } from "./palettes";

export const qualities = { preview: [240,180], standard: [480,360], high: [840,630] } as const;
export type Quality = keyof typeof qualities;
interface Settings { palette: Palette; maxIter: number; quality: Quality; overlay: boolean }
const defaults: Settings = { palette: "Graphite Amber", maxIter: 64, quality: "standard", overlay: true };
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
    };
  } catch { return defaults; }
}
export const useMandelbrotSettings = create<Settings & { update: (change: Partial<Settings>) => void }>((set) => ({
  ...load(),
  update: (change) => set(s => {
    const next = { palette: s.palette, maxIter: s.maxIter, quality: s.quality, overlay: s.overlay, ...change };
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  }),
}));
