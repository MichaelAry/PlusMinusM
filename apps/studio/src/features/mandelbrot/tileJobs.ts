import { useCallback, useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { native } from "../../api/native";
import type { TileRenderRequest, TileUpdate, RenderStats, VisualizationRequest } from "../../api/visualization";

type Request = Omit<TileRenderRequest,"viewport"> & { viewport: Omit<VisualizationRequest,"job_id"> };
type Active = { id:string; done:Promise<boolean>; stopping:boolean };

// One parent job per pane; the Rust job owns the bounded child-process queue.
// Subscribe before starting IPC; replay from the final reply prevents dropped
// events from losing pixels. Every event/reply is tied to a job generation.
export function useTiledLane() {
  const generation=useRef(0);
  const active=useRef<Active|null>(null);
  const stop=useCallback((job:Active)=>{
    if(job.stopping)return;
    job.stopping=true;
    void (async()=>{
      while(active.current?.id===job.id){
        try { if(await native.cancelRun(job.id))return; } catch { /* retry registration race */ }
        await new Promise(resolve=>setTimeout(resolve,80));
      }
    })();
  },[]);
  const cancel=useCallback(()=>{
    generation.current++;
    if(active.current)stop(active.current);
  },[stop]);
  const submit=useCallback(async(request:Request,onTile:(tile:TileUpdate)=>void,
    onDone:(stats:RenderStats)=>void,onError:(message:string)=>void)=>{
    const current=++generation.current;
    const old=active.current;
    if(old){stop(old);await old.done;}
    if(current!==generation.current)return false;
    const id="mandelbrot-tiles-"+crypto.randomUUID();
    let unlisten:(()=>void)|undefined;
    let eventError:string|null=null;
    const done=(async()=>{
      try{
        unlisten=await listen<TileUpdate>("mandelbrot-tile-v1",event=>{
          if(current!==generation.current||event.payload.job_id!==id||eventError)return;
          try{onTile(event.payload);}
          catch(e){
            eventError=String(e);
            const job=active.current;
            if(job?.id===id)stop(job);
          }
        });
        if(current!==generation.current)return false;
        const result=await native.renderMandelbrotTiles({...request,viewport:{...request.viewport,job_id:id}});
        if(current!==generation.current)return false;
        if(eventError)throw Error(eventError);
        if(result.job_id!==id)throw Error("Mismatched tile job");
        for(const tile of result.tiles){
          if(tile.job_id!==id)throw Error("Mismatched tile identity");
          onTile(tile);
        }
        onDone(result.stats);
        return true;
      }catch(e){
        if(current===generation.current)onError(eventError??String(e));
        return false;
      }finally{unlisten?.();}
    })();
    active.current={id,done,stopping:false};
    const success=await done;
    if(active.current?.id===id)active.current=null;
    return success&&current===generation.current;
  },[stop]);
  useEffect(()=>cancel,[cancel]);
  return {submit,cancel};
}
