export interface RasterPayload {
  version: 1; width: number; height: number; format: "u16-le"; encoding: "base64"; data: string;
}
export interface SeriesPayload { version: 1; stride: number; values: number[] }
export interface VisualizationRequest {
  job_id: string; mode: "raster" | "orbit"; width: number; height: number;
  center_re: number; center_im: number; pixel_scale: number; max_iter: number;
  selected_re: number; selected_im: number;
}

export interface TileRenderOptions {
  workers: number; tile_size: number;
  analytic: boolean; periodic: boolean; symmetry: boolean; cache: boolean; resume: boolean;
  focus_x: number; focus_y: number;
}
export interface TileRenderRequest extends TileRenderOptions { viewport: VisualizationRequest }
export interface TileBounds { x: number; y: number; width: number; height: number }
export interface RenderStats {
  tiles_total: number; tiles_done: number; worker_limit: number;
  pixels_computed: number; pixels_resumed: number; pixels_reused: number; pixels_mirrored: number;
  escaped: number; unresolved: number; analytic: number; periodic: number;
  iterations: number; baseline_iterations: number; cache_bytes: number;
  wall_ms: number; compile_ms_sum: number; vm_ms_sum: number;
}
export interface TileUpdate {
  job_id: string; tile: TileBounds; mirror: boolean; worker: number;
  origin: "fresh" | "resume" | "exact";
  values: number[]; classes: number[]; steps: number[];
  wall_ms: number; progress: RenderStats;
}
export interface TileRenderResult { job_id: string; tiles: TileUpdate[]; stats: RenderStats }

export interface AdvancedRequest {
  job_id:string; width:number; height:number; center_re:number; center_im:number;
  pixel_scale:number; max_iter:number; samples:number; workers:number;
  trap_kind:number; trap_re:number; trap_im:number; trap_radius:number;
}
export interface AdvancedChunk {
  job_id:string; tile:TileBounds; data:string; done:number; total:number;
}
export interface AdvancedStats {
  job_id:string; tiles:number; samples:number; wall_ms:number; vm_ms_sum:number; compile_ms_sum:number;
}
export type AdvancedMessage = {kind:"tile";chunk:AdvancedChunk} | {kind:"finished";stats:AdvancedStats};
