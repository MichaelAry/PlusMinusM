import type {PlotEvent} from "../../api/contracts";

export function drawingData(events: PlotEvent[]) {
  const last = new Map<number, PlotEvent>();
  const counts = new Map<number, number>();
  let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
  const strokes = events.map(e => {
    const start = e.kind === "point" ? last.get(e.thread) ?? e : e;
    if (e.kind === "point") last.set(e.thread, e);
    const x2 = e.kind === "line" ? e.x2 : e.x;
    const y2 = e.kind === "line" ? e.y2 : e.y;
    left = Math.min(left, start.x, x2);
    right = Math.max(right, start.x, x2);
    bottom = Math.min(bottom, start.y, y2);
    top = Math.max(top, start.y, y2);
    counts.set(e.thread, (counts.get(e.thread) ?? 0) + 1);
    return {thread:e.thread, x:start.x, y:start.y, x2, y2};
  });
  return {strokes, counts:[...counts].sort(([a],[b])=>a-b), left, right, bottom, top};
}
