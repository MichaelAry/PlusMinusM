import type { RasterPayload } from "../../api/visualization";
export function decodeRaster(frame: RasterPayload, maxIter: number): Uint16Array {
  const { width, height, data } = frame;
  if (frame.version !== 1 || frame.format !== "u16-le" || frame.encoding !== "base64" ||
      !Number.isInteger(maxIter) || maxIter < 1 || maxIter > 1024 ||
      !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      width > 4096 || height > 4096 || width * height > 540000) throw Error("Invalid raster metadata");
  const count = width * height;
  if (typeof data !== "string" || data.length !== 4 * Math.ceil(count * 2 / 3) ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) throw Error("Invalid raster base64");
  const raw = atob(data);
  if (raw.length !== count * 2 || btoa(raw) !== data) throw Error("Invalid raster data length or encoding");
  const values = new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    values[i] = raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8);
    if (values[i] > maxIter) throw Error("Escape-time value exceeds maxIter");
  }
  return values;
}
