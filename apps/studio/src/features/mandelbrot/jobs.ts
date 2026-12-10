import { useCallback, useEffect, useRef } from "react";
import { native } from "../../api/native";
import type { RunResponse } from "../../api/contracts";
import type { VisualizationRequest } from "../../api/visualization";

// Serialized lane: old work settles before new work starts.
export function useJobLane() {
  const generation = useRef(0);
  const active = useRef<{ id: string; done: Promise<void> } | null>(null);
  const stop = useCallback((job: { id: string; done: Promise<void> }) => {
    void (async () => {
      for (let attempt = 0; attempt < 20 && active.current?.id === job.id; attempt++) {
        try { if (await native.cancelRun(job.id)) return; } catch { return; }
        await new Promise(resolve => setTimeout(resolve, 40));
      }
    })();
  }, []);
  const cancel = useCallback(() => {
    generation.current++;
    if (active.current) stop(active.current);
  }, [stop]);
  const submit = useCallback(async (request: Omit<VisualizationRequest, "job_id">,
    onResult: (response: RunResponse) => void, onError: (message: string) => void) => {
    const current = ++generation.current;
    const old = active.current;
    if (old) { stop(old); await old.done; }
    if (current !== generation.current) return false;
    const id = "mandelbrot-"+request.mode+"-"+crypto.randomUUID();
    let success=false;
    const done = (async () => {
      try {
        const result = await native.renderMandelbrot({ ...request, job_id: id });
        if (current === generation.current) {
          if (result.job_id !== id) throw Error("Mismatched job identity");
          onResult(result); success=true;
        }
      } catch (e) {
        if (current === generation.current) onError(String(e));
      }
    })();
    active.current = { id, done };
    await done;
    if (active.current?.id === id) active.current = null;
    return success && current===generation.current;
  }, [stop]);
  useEffect(() => cancel, [cancel]);
  return { submit, cancel };
}
