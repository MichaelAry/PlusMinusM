export interface RasterPayload {
  version: 1; width: number; height: number; format: "u16-le"; encoding: "base64"; data: string;
}
export interface SeriesPayload { version: 1; stride: number; values: number[] }
export interface VisualizationRequest {
  job_id: string; mode: "raster" | "orbit"; width: number; height: number;
  center_re: number; center_im: number; pixel_scale: number; max_iter: number;
  selected_re: number; selected_im: number;
}
