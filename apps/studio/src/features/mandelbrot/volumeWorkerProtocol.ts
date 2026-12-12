export const workerTints = ["#f88c57", "#61c5f4", "#86d69d", "#cf9aff"] as const;

export function volumeWorkerCount(cores: number) {
  return Math.max(2, Math.min(workerTints.length, cores || 2));
}

export interface WorkerView {
  width: number;
  height: number;
  eye: number[];
  inverseView: number[];
  inverseProjection: number[];
  family: number;
  iterations: number;
  exponent: number;
  boxScale: number;
  spongeDepth: number;
  shimanskiDepth: number;
  shimanskiTwist: number;
  julia: number[];
  slice: number;
  pixelAngle: number;
  tintA: number[];
  tintB: number[];
}

export interface TileJob {
  generation: number;
  view: WorkerView;
  tile: {x: number; y: number; width: number; height: number};
  color: string;
}

export type TileReply =
  | {ok: true; job: TileJob; pixels: ArrayBuffer}
  | {ok: false; message: string};
