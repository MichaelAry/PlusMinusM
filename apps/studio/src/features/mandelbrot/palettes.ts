export const paletteNames = ["Grayscale", "Fire", "Ocean", "Monochrome", "Spectrum", "Graphite Amber"] as const;
export type Palette = typeof paletteNames[number];
const stops: Record<Palette, number[][]> = {
  Grayscale: [[20,20,20],[240,240,240]],
  Fire: [[15,0,20],[170,15,20],[255,120,0],[255,255,190]],
  Ocean: [[5,20,55],[0,105,155],[130,240,255]],
  Monochrome: [[35,35,38],[130,140,145],[220,220,220]],
  Spectrum: [[85,0,125],[10,70,230],[20,205,130],[255,190,0],[255,50,45]],
  "Graphite Amber": [[35,35,38],[125,80,25],[250,184,75],[255,240,190]],
};
// Constant-memory evaluation for extended iteration budgets.
export function escapeColor(palette:Palette,n:number,limit:number):number[]{
  if(n===0)return [8,8,10,255];
  const colors=stops[palette],t=Math.sqrt((n-1)/Math.max(1,limit-1))*(colors.length-1);
  const index=Math.min(colors.length-2,Math.floor(t)),f=t-index;
  return [0,1,2].map(c=>colors[index][c]*(1-f)+colors[index+1][c]*f).concat(255);
}
export function makeLut(palette: Palette, maxIter: number): Uint8ClampedArray {
  if (!Number.isInteger(maxIter) || maxIter < 1 || maxIter > 1024) throw Error("Invalid maxIter");
  const lut = new Uint8ClampedArray(4 * (maxIter + 1));
  lut.set([8,8,10,255]);
  const colors = stops[palette];
  for (let i = 1; i <= maxIter; i++) {
    const t = Math.sqrt((i - 1) / Math.max(1, maxIter - 1)) * (colors.length - 1);
    const index = Math.min(colors.length - 2, Math.floor(t));
    const fraction = t - index;
    for (let channel = 0; channel < 3; channel++) {
      lut[4*i+channel] = colors[index][channel] * (1-fraction) + colors[index+1][channel] * fraction;
    }
    lut[4*i+3] = 255;
  }
  return lut;
}
export function recolor(values: Uint16Array, lut: Uint8ClampedArray): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(values.length * 4);
  for (let i = 0; i < values.length; i++) {
    const offset = values[i] * 4;
    if (offset + 3 >= lut.length) throw Error("Invalid escape-time value");
    const p = i * 4;
    rgba[p] = lut[offset]; rgba[p+1] = lut[offset+1]; rgba[p+2] = lut[offset+2]; rgba[p+3] = lut[offset+3];
  }
  return rgba;
}
