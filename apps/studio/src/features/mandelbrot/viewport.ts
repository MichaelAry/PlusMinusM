export interface Viewport { centerRe: number; centerIm: number; pixelScale: number; width: number; height: number }
export interface ComplexPoint { re: number; im: number }
export function resetView(width: number, height: number): Viewport {
  return { centerRe: -0.5, centerIm: 0, pixelScale: 3.5 / width, width, height };
}
export function toComplex(v: Viewport, x: number, y: number): ComplexPoint {
  return { re: v.centerRe + (x - v.width / 2) * v.pixelScale,
           im: v.centerIm - (y - v.height / 2) * v.pixelScale };
}
export function toRaster(v: Viewport, c: ComplexPoint) {
  return { x: (c.re - v.centerRe) / v.pixelScale + v.width / 2,
           y: (v.centerIm - c.im) / v.pixelScale + v.height / 2 };
}
function valid(v:Viewport) {
  return Math.abs(v.centerRe)<=1e6 && Math.abs(v.centerIm)<=1e6 &&
    v.pixelScale<=1 && v.pixelScale>=8*Number.EPSILON*Math.max(1,Math.abs(v.centerRe),Math.abs(v.centerIm));
}
export function zoomAt(v: Viewport, factor: number, x: number, y: number): Viewport {
  if (!Number.isFinite(factor) || factor <= 0) throw Error("Invalid zoom factor");
  const c = toComplex(v, x, y);
  const s = Math.min(1, v.pixelScale * factor);
  const next={ ...v, pixelScale:s, centerRe:c.re-(x-v.width/2)*s, centerIm:c.im+(y-v.height/2)*s };
  return valid(next)?next:v;
}
export function pan(v: Viewport, dx: number, dy: number): Viewport {
  const next={ ...v, centerRe: v.centerRe - dx * v.pixelScale, centerIm: v.centerIm + dy * v.pixelScale };
  return valid(next)?next:v;
}
export function resizeRaster(v: Viewport, width: number, height: number): Viewport {
  const next={ ...v, width, height, pixelScale: v.pixelScale * v.width / width };
  return valid(next)?next:v;
}
