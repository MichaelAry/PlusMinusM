import type { DeepRequest, DeepProgress, DeepResult } from "./deepZoom";
import type { Experiment, ResearchResult, ResearchProgress, CsvKind } from "./dynamics";
import { invoke, type Channel } from "@tauri-apps/api/core";
import type { Document, RunMode, RunResponse, TreeEntry } from "./contracts";
import type { VisualizationRequest, TileRenderRequest, TileRenderResult, AdvancedRequest, AdvancedStats, AdvancedMessage } from "./visualization";

export const native = {
  chooseWorkspace: () => invoke<string>("choose_workspace"),
  listWorkspace: () => invoke<TreeEntry[]>("list_workspace"),
  openSource: (path: string) => invoke<Document>("open_source", { path }),
  createSource: (path: string) => invoke<Document>("create_source", { path }),
  saveSource: (path: string, source: string, expected: string) =>
    invoke<Document>("save_source", { path, source, expected }),
  runSource: (job_id: string, source: string, mode: RunMode, timeout_ms: number) =>
    invoke<RunResponse>("run_source", { request: { job_id, source, mode, timeout_ms } }),
  renderMandelbrot: (request: VisualizationRequest) => invoke<RunResponse>("render_mandelbrot", { request }),
  renderMandelbrotTiles: (request: TileRenderRequest) => invoke<TileRenderResult>("render_mandelbrot_tiles", { request }),
  clearMandelbrotCache: () => invoke<void>("clear_mandelbrot_cache"),
  renderMandelbrotAdvanced: (request: AdvancedRequest, channel: Channel<AdvancedMessage>) => invoke<AdvancedStats>("render_mandelbrot_advanced", {request,channel}),
  saveMandelbrotPng: (data:string) => invoke<string|null>("save_mandelbrot_png",{data}),
  runComplexDynamics: (job_id:string,experiment:Experiment,channel:Channel<ResearchProgress>) => invoke<ResearchResult>("run_complex_dynamics",{request:{job_id,experiment},channel}),
  renderDeepZoom: (job_id:string,request:DeepRequest,channel:Channel<DeepProgress>) => invoke<DeepResult>("render_deep_zoom",{request:{...request,job_id},channel}),
  deepZoomSource: () => invoke<string>("deep_zoom_source"),
  complexDynamicsSource: () => invoke<string>("complex_dynamics_source"),
  saveDynamicsCsv: (kind:CsvKind,rows:number[][]) => invoke<string|null>("save_dynamics_csv",{kind,rows}),
  mandelbrotAdvancedSource: () => invoke<string>("mandelbrot_advanced_source"),
  mandelbrotSource: () => invoke<string>("mandelbrot_source"),
  cancelRun: (jobId: string) => invoke<boolean>("cancel_run", { jobId }),
  engineStatus: () => invoke<string>("engine_status"),
  nativeTestStatus: () => invoke<string>("native_test_status"),
};
