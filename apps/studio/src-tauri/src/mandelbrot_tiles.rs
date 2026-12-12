//! Bounded parallel rectangular tile scheduling for the canonical PM program.
//! The host performs placement, caching, validation and accounting only;
//! coordinates, escape decisions, cycles and continued iterations are in PM.
use crate::{ensure_native_fresh, mandelbrot, process, StudioState};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::VecDeque,
    fmt::Write,
    path::PathBuf,
    sync::{Arc, Mutex, OnceLock},
    time::Instant,
};
use tauri::{AppHandle, Emitter, State};
use tokio::{sync::Semaphore, task::JoinSet};
use tokio_util::sync::CancellationToken;

const SOURCE: &str = include_str!("../../../../examples/mandelbrot_interactive.pm");
const CACHE_BYTES: usize = 32 * 1024 * 1024;
const MAX_WORKERS: usize = 8;
const EVENT: &str = "mandelbrot-tile-v1";

#[derive(Clone, Deserialize)]
pub struct RenderRequest {
    pub viewport: mandelbrot::Request,
    pub workers: usize,
    pub tile_size: u32,
    pub analytic: bool,
    pub periodic: bool,
    pub symmetry: bool,
    pub cache: bool,
    pub resume: bool,
    pub focus_x: f64,
    pub focus_y: f64,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
pub struct Tile {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}
impl Tile {
    fn len(self) -> usize { self.width as usize * self.height as usize }
}

#[derive(Clone, Debug, Eq, PartialEq)]
struct Key {
    // All pixel coordinates must match bit-for-bit, not merely the tile center
    // or an approximate zoom bucket. This is cache identity only: PM still
    // computes the actual coordinates and all iterations from global indices.
    xs: Vec<u64>,
    ys: Vec<u64>,
    analytic: bool,
    periodic: bool,
}
impl Key {
    fn new(r: &RenderRequest, tile: Tile) -> Self {
        let v = &r.viewport;
        let xs=(tile.x..tile.x+tile.width).map(|x|{
            let offset=f64::from(x)+0.5-f64::from(v.width)/2.0;
            (v.center_re+offset*v.pixel_scale).to_bits()
        }).collect();
        let ys=(tile.y..tile.y+tile.height).map(|y|{
            let offset=f64::from(y)+0.5-f64::from(v.height)/2.0;
            (v.center_im-offset*v.pixel_scale).to_bits()
        }).collect();
        Self {xs,ys,analytic:r.analytic,periodic:r.periodic}
    }
    fn bytes(&self)->usize {
        (self.xs.capacity()+self.ys.capacity())*std::mem::size_of::<u64>()
    }
}

#[derive(Clone, Debug, PartialEq)]
struct Pixel {
    re: f64,
    im: f64,
    escape: u16,
    class: u8,
    steps: u16,
}
type Pixels = Arc<Vec<Pixel>>;
struct Entry { key: Key, limit: u32, pixels: Pixels, bytes: usize }
#[derive(Default)]
struct TileCache { entries: VecDeque<Entry>, bytes: usize, epoch: u64 }
impl TileCache {
    fn get(&mut self, key: &Key, limit: u32, resume: bool) -> Option<(u32, Pixels)> {
        let index = self.entries.iter().enumerate()
            .filter(|(_,e)| &e.key == key && (e.limit == limit || (resume && e.limit < limit)))
            .max_by_key(|(_,e)| e.limit).map(|(i,_)|i)?;
        let entry = self.entries.remove(index)?;
        let result = (entry.limit, entry.pixels.clone());
        self.entries.push_back(entry);
        Some(result)
    }
    fn put(&mut self, key: Key, limit: u32, pixels: Pixels) {
        let bytes = pixels.capacity()*std::mem::size_of::<Pixel>() + std::mem::size_of::<Entry>() + key.bytes();
        if bytes > CACHE_BYTES { return; }
        if let Some(i) = self.entries.iter().position(|e| e.key == key && e.limit == limit) {
            if let Some(old) = self.entries.remove(i) { self.bytes -= old.bytes; }
        }
        while self.bytes + bytes > CACHE_BYTES {
            let Some(old) = self.entries.pop_front() else { break; };
            self.bytes -= old.bytes;
        }
        self.bytes += bytes;
        self.entries.push_back(Entry{key,limit,pixels,bytes});
    }
}
static CACHE: OnceLock<Mutex<TileCache>> = OnceLock::new();
fn cache() -> &'static Mutex<TileCache> { CACHE.get_or_init(||Mutex::new(TileCache::default())) }
static SLOTS: OnceLock<Semaphore> = OnceLock::new();
pub(crate) fn host_worker_cap() -> usize {
    std::thread::available_parallelism().map(|n|n.get()).unwrap_or(1)
}
pub(crate) fn worker_cap() -> usize { host_worker_cap().clamp(1,MAX_WORKERS) }
pub(crate) fn slots() -> &'static Semaphore { SLOTS.get_or_init(||Semaphore::new(host_worker_cap())) }

#[tauri::command]
pub fn clear_mandelbrot_cache() -> Result<(), String> {
    let mut c = cache().lock().map_err(|e|e.to_string())?;
    c.entries.clear();
    c.bytes = 0;
    c.epoch = c.epoch.wrapping_add(1); // do not refill from in-flight old jobs
    Ok(())
}

fn mirror_enabled(r: &RenderRequest) -> bool { r.symmetry && r.viewport.center_im == 0.0 }
fn validate(r: &RenderRequest) -> Result<(), String> {
    mandelbrot::validate(&r.viewport)?;
    if !matches!(r.viewport.mode,mandelbrot::Mode::Raster) { return Err("Expected raster viewport".into()); }
    if !(1..=MAX_WORKERS).contains(&r.workers) || !(16..=40).contains(&r.tile_size) {
        return Err("Invalid tile size or worker count".into());
    }
    if !r.focus_x.is_finite() || !r.focus_y.is_finite() ||
        !(0.0..=1.0).contains(&r.focus_x) || !(0.0..=1.0).contains(&r.focus_y) {
        return Err("Invalid normalized render focus".into());
    }
    process::validate_request(&process::RunRequest {
        job_id:r.viewport.job_id.clone(),source:"print(0);".into(),mode:process::RunMode::Run,timeout_ms:120_000
    })
}
fn plan(r: &RenderRequest) -> VecDeque<Tile> {
    let v=&r.viewport;
    let height=if mirror_enabled(r) { v.height.div_ceil(2) } else { v.height };
    let mut tiles=Vec::new();
    for y in (0..height).step_by(r.tile_size as usize) {
        for x in (0..v.width).step_by(r.tile_size as usize) {
            tiles.push(Tile{x,y,width:r.tile_size.min(v.width-x),height:r.tile_size.min(height-y)});
        }
    }
    let fx=r.focus_x*f64::from(v.width);
    let mut fy=r.focus_y*f64::from(v.height);
    if mirror_enabled(r) { fy=fy.min(f64::from(v.height)-fy); }
    let distance=|t:&Tile| {
        let x=f64::from(t.x)+f64::from(t.width)/2.0-fx;
        let y=f64::from(t.y)+f64::from(t.height)/2.0-fy;
        x*x+y*y
    };
    tiles.sort_by(|a,b| distance(a).total_cmp(&distance(b)).then(a.y.cmp(&b.y)).then(a.x.cmp(&b.x)));
    tiles.into()
}

// Exact-state continuation is permitted only with a round-trip decimal literal.
// std::stod can reject subnormals; restart such a tile instead of changing z.
fn resumable(pixels: &[Pixel]) -> bool {
    pixels.iter().all(|p| [p.re,p.im].into_iter().all(|v| v==0.0 || v.abs()>=1e-290))
}
fn tile_source(r:&RenderRequest,t:Tile,old:Option<(u32,&[Pixel])>) -> String {
    let v=&r.viewport;
    let mut s=format!("mb_mode=3;mb_width={};mb_height={};mb_center_re={};mb_center_im={};mb_pixel_scale={};mb_max_iter={};mb_tile_x={};mb_tile_y={};mb_tile_width={};mb_tile_height={};mb_analytic={};mb_periodic={};mb_previous_limit={};\n",
        v.width,v.height,mandelbrot::decimal(v.center_re),mandelbrot::decimal(v.center_im),
        mandelbrot::decimal(v.pixel_scale),v.max_iter,t.x,t.y,t.width,t.height,
        u8::from(r.analytic),u8::from(r.periodic),old.map(|p|p.0).unwrap_or(0));
    if let Some((_,pixels))=old {
        s.push_str("mb_previous=[");
        for (i,p) in pixels.iter().enumerate() {
            if i>0 { s.push(','); }
            let _=write!(s,"{},{},{},{},0",p.escape,mandelbrot::decimal(p.re),
                mandelbrot::decimal(p.im),p.class);
        }
        s.push_str("];\n");
    }
    s.push_str(SOURCE);
    s
}
fn unsigned(v: &Value, limit: u16) -> Result<u16,String> {
    let n=v.as_f64().filter(|n|n.is_finite() && *n>=0.0 && *n<=f64::from(limit) && n.fract()==0.0)
        .ok_or("Invalid tile integer")?;
    Ok(n as u16)
}
fn finite(v: &Value) -> Result<f64,String> {
    v.as_f64().filter(|n|n.is_finite()).ok_or_else(||"Invalid tile coordinate".into())
}
fn parse_tile(report:&Value,r:&RenderRequest,t:Tile,old:Option<(u32,&[Pixel])>) -> Result<Pixels,String> {
    if report["ok"] != true {
        return Err(report["error"].as_str().unwrap_or("Tile execution failed").into());
    }
    let s=&report["series"];
    if s["version"].as_u64()!=Some(1) || s["stride"].as_u64()!=Some(5) || !report["raster"].is_null() {
        return Err("Invalid tile transport".into());
    }
    let values=s["values"].as_array().ok_or("Missing tile states")?;
    if values.len()!=t.len()*5 { return Err("Invalid tile state length".into()); }
    let limit=r.viewport.max_iter as u16;
    let old_limit=old.map(|p|p.0 as u16).unwrap_or(0);
    let mut result=Vec::with_capacity(t.len());
    for (i,row) in values.chunks_exact(5).enumerate() {
        let p=Pixel { escape:unsigned(&row[0],limit)?,re:finite(&row[1])?,im:finite(&row[2])?,
            class:unsigned(&row[3],3)? as u8,steps:unsigned(&row[4],limit-old_limit)? };
        let prior=old.map(|(_,ps)|&ps[i]);
        if let Some(previous)=prior.filter(|v|v.class!=0) {
            if p.steps!=0 || p.escape!=previous.escape || p.class!=previous.class ||
                p.re!=previous.re || p.im!=previous.im {
                return Err("Completed pixel changed during continuation".into());
            }
        } else {
            if p.class==0 && p.steps!=limit-old_limit { return Err("Unresolved pixel has incomplete iterations".into()); }
            if p.class==1 && (p.steps==0 || p.escape!=old_limit+p.steps) { return Err("Invalid first escape iteration".into()); }
            if p.class==2 && (old_limit!=0 || p.steps!=0 || p.re!=0.0 || p.im!=0.0) { return Err("Invalid analytic state".into()); }
            if p.class==3 && p.steps==0 { return Err("Invalid periodic state".into()); }
        }
        if (p.class==1)!=(p.escape>0) || (p.class==2 && !r.analytic) || (p.class==3 && !r.periodic) ||
            (p.class!=1 && (p.re.abs()>2.0 || p.im.abs()>2.0)) ||
            p.re.abs()>2_000_000.0 || p.im.abs()>2_000_000.0 {
            return Err("Invalid tile classification".into());
        }
        result.push(p);
    }
    Ok(Arc::new(result))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all="lowercase")]
enum Origin { Fresh, Resume, Exact }

struct Completed {
    tile: Tile, pixels: Pixels, previous: Option<Pixels>, origin: Origin,
    worker: usize, wall_ms: f64, compile_ms: f64, vm_ms: f64,
}
async fn execute_tile(r: Arc<RenderRequest>,t:Tile,worker:usize,path:PathBuf,
    token:CancellationToken,epoch:u64) -> Result<Completed,String> {
    if token.is_cancelled() { return Err("Canceled by user".into()); }
    let key=Key::new(&r,t);
    let limit=r.viewport.max_iter;
    let found=if r.cache { cache().lock().map_err(|e|e.to_string())?.get(&key,limit,r.resume) } else {None};
    if let Some((n,pixels))=&found {
        if *n==limit {
            return Ok(Completed{tile:t,pixels:pixels.clone(),previous:None,origin:Origin::Exact,
                worker,wall_ms:0.0,compile_ms:0.0,vm_ms:0.0});
        }
    }
    let mut previous=found.filter(|(_,ps)|resumable(ps));
    let mut source=tile_source(&r,t,previous.as_ref().map(|(n,p)|(*n,p.as_slice())));
    if source.len()>900_000 {
        previous=None;
        source=tile_source(&r,t,None);
    }
    let permit=tokio::select! {
        _=token.cancelled()=>return Err("Canceled by user".into()),
        p=slots().acquire()=>p.map_err(|_|"Worker slots closed")?,
    };
    if token.is_cancelled() { return Err("Canceled by user".into()); }
    let response=process::execute_with_executable(path,process::RunRequest {
        job_id:r.viewport.job_id.clone(),source,mode:process::RunMode::Run,timeout_ms:120_000
    },token.clone()).await?;
    drop(permit);
    let pixels=parse_tile(&response.report,&r,t,previous.as_ref().map(|(n,p)|(*n,p.as_slice())))?;
    if r.cache && !token.is_cancelled() {
        let mut c=cache().lock().map_err(|e|e.to_string())?;
        if c.epoch==epoch { c.put(key,limit,pixels.clone()); }
    }
    let origin=if previous.is_some(){Origin::Resume}else{Origin::Fresh};
    Ok(Completed {tile:t,pixels,previous:previous.map(|p|p.1),origin,worker,
        wall_ms:response.wall_ms,compile_ms:response.report["metrics"]["compile_ms"].as_f64().unwrap_or(0.0),
        vm_ms:response.report["metrics"]["execute_ms"].as_f64().unwrap_or(0.0)})
}

#[derive(Clone, Debug, Default, Serialize)]
pub struct Stats {
    pub tiles_total: usize,
    pub tiles_done: usize,
    pub worker_limit: usize,
    pub pixels_computed: usize,
    pub pixels_resumed: usize,
    pub pixels_reused: usize,
    pub pixels_mirrored: usize,
    pub escaped: usize,
    pub unresolved: usize,
    pub analytic: usize,
    pub periodic: usize,
    pub iterations: u64,
    pub baseline_iterations: u64,
    pub cache_bytes: usize,
    pub wall_ms: f64,
    pub compile_ms_sum: f64,
    pub vm_ms_sum: f64,
}
#[derive(Clone, Serialize)]
pub struct TileUpdate {
    pub job_id: String,
    pub tile: Tile,
    pub mirror: bool,
    pub worker: usize,
    origin: Origin,
    pub values: Vec<u16>,
    pub classes: Vec<u8>,
    pub steps: Vec<u16>,
    pub wall_ms: f64,
    pub progress: Stats,
}
fn collect(r:&RenderRequest,c:Completed,stats:&mut Stats,start:Instant) -> TileUpdate {
    let mirror=mirror_enabled(r);
    let t=c.tile;
    let mut values=Vec::with_capacity(t.len());
    let mut classes=Vec::with_capacity(t.len());
    let mut steps=Vec::with_capacity(t.len());
    for (i,p) in c.pixels.iter().enumerate() {
        let y=t.y+i as u32/t.width;
        let copies=if mirror && y!=r.viewport.height-1-y {2}else{1};
        let work=if c.origin==Origin::Exact {0}else{p.steps};
        match c.origin {
            Origin::Fresh=>stats.pixels_computed+=1,
            Origin::Exact=>stats.pixels_reused+=1,
            Origin::Resume=>if c.previous.as_ref().is_some_and(|ps|ps[i].class==0) {
                stats.pixels_resumed+=1;
            }else{stats.pixels_reused+=1;},
        }
        stats.pixels_mirrored+=copies-1;
        match p.class { 0=>stats.unresolved+=copies,1=>stats.escaped+=copies,
            2=>stats.analytic+=copies,_=>stats.periodic+=copies }
        stats.iterations+=u64::from(work);
        stats.baseline_iterations+=u64::from(if p.escape>0 {u32::from(p.escape)}else{r.viewport.max_iter})*copies as u64;
        values.push(p.escape);classes.push(p.class);steps.push(work);
    }
    stats.tiles_done+=1;
    stats.wall_ms=start.elapsed().as_secs_f64()*1000.0;
    stats.compile_ms_sum+=c.compile_ms;
    stats.vm_ms_sum+=c.vm_ms;
    stats.cache_bytes=cache().lock().map(|c|c.bytes).unwrap_or(0);
    TileUpdate{job_id:r.viewport.job_id.clone(),tile:t,mirror,worker:c.worker,
        origin:c.origin,values,classes,steps,wall_ms:c.wall_ms,progress:stats.clone()}
}

#[derive(Serialize)]
pub struct RenderResult {
    pub job_id:String,
    pub tiles:Vec<TileUpdate>, // authoritative replay if event delivery is late
    pub stats:Stats,
}
#[tauri::command]
pub async fn render_mandelbrot_tiles(app:AppHandle,state:State<'_,StudioState>,request:RenderRequest) -> Result<RenderResult,String> {
    validate(&request)?;
    ensure_native_fresh(&state)?;
    let executable=process::resolve_native(&app,"plusminus_runner")?;
    let request=Arc::new(request);
    let mut queue=plan(&request);
    let id=request.viewport.job_id.clone();
    let mut stats=Stats{tiles_total:queue.len(),worker_limit:request.workers.min(worker_cap()).min(queue.len()),..Stats::default()};
    let epoch=cache().lock().map_err(|e|e.to_string())?.epoch;
    let token=state.tasks.register(&id,"mandelbrot-tiles",queue.len())?;
    // Separate internal abort token: a tile failure is not a user cancellation.
    let batch=token.child_token();
    let start=Instant::now();
    let mut running=JoinSet::new();
    let mut completed=Vec::with_capacity(queue.len());
    let mut error=None;
    let spawn=|set:&mut JoinSet<Result<Completed,String>>,t:Tile,worker:usize| {
        set.spawn(execute_tile(request.clone(),t,worker,executable.clone(),batch.clone(),epoch));
    };
    for worker in 0..stats.worker_limit {
        if let Some(t)=queue.pop_front(){spawn(&mut running,t,worker);}
    }
    while let Some(join)=running.join_next().await {
        match join {
            Ok(Ok(c)) if error.is_none() && !token.is_cancelled()=>{
                let worker=c.worker;
                let update=collect(&request,c,&mut stats,start);
                if let Err(e)=state.tasks.advance(&id,true) {
                    error=Some(e);batch.cancel();continue;
                }
                // Late/missing events do not lose data: final reply replays all tiles.
                let _=app.emit(EVENT,update.clone());
                completed.push(update);
                if let Some(t)=queue.pop_front(){spawn(&mut running,t,worker);}
            }
            Ok(Ok(_))=>{},
            Ok(Err(e))=>{
                if error.is_none() && !token.is_cancelled() {
                    let _=state.tasks.advance(&id,false);
                    error=Some(e);
                }
                batch.cancel();
            }
            Err(e)=>{
                if error.is_none() && !token.is_cancelled(){error=Some(format!("Tile worker failed: {e}"));}
                batch.cancel();
            }
        }
    }
    let canceled=token.is_cancelled();
    if canceled{error=Some("Canceled by user".into());}
    if error.is_none() && completed.len()!=stats.tiles_total {error=Some("Incomplete tile render".into());}
    state.tasks.complete(&id,None,canceled,error.clone());
    if let Some(e)=error{return Err(e);}
    stats.wall_ms=start.elapsed().as_secs_f64()*1000.0;
    Ok(RenderResult{job_id:id,tiles:completed,stats})
}

#[cfg(test)]
mod tests {
    use super::*;
    fn request()->RenderRequest {
        RenderRequest{viewport:mandelbrot::Request{job_id:"mandelbrot-test".into(),mode:mandelbrot::Mode::Raster,
            width:81,height:63,center_re:-0.5,center_im:0.0,pixel_scale:0.025,max_iter:64,
            selected_re:0.0,selected_im:0.0},workers:4,tile_size:40,analytic:true,periodic:true,
            symmetry:true,cache:true,resume:true,focus_x:0.5,focus_y:0.5}
    }
    #[test]
    fn odd_and_even_mirror_cover_exactly() {
        let mut r=request();
        for height in [1,62,63,64,127] {
            r.viewport.height=height;
            for symmetry in [false,true] {
                r.symmetry=symmetry;
                let mut covered=vec![0;r.viewport.width as usize*height as usize];
                for t in plan(&r) {
                    assert!(t.len()*5<=8192);
                    for y in t.y..t.y+t.height {
                        for x in t.x..t.x+t.width {
                            covered[(y*r.viewport.width+x) as usize]+=1;
                            if mirror_enabled(&r)&&y!=height-1-y {
                                covered[((height-1-y)*r.viewport.width+x) as usize]+=1;
                            }
                        }
                    }
                }
                assert!(covered.iter().all(|&n|n==1));
            }
        }
    }
    #[test]
    fn cache_exact_lower_and_options() {
        let mut r=request();let t=plan(&r)[0];let key=Key::new(&r,t);
        let mut c=TileCache::default();
        let pixels=Arc::new(vec![Pixel{escape:0,re:0.0,im:0.0,class:0,steps:32};t.len()]);
        c.put(key.clone(),32,pixels.clone());
        assert!(c.get(&key,64,false).is_none());
        assert_eq!(c.get(&key,64,true).unwrap().0,32);
        assert!(Arc::ptr_eq(&c.get(&key,32,true).unwrap().1,&pixels));
        r.periodic=false;
        assert!(c.get(&Key::new(&r,t),64,true).is_none());
        assert!(c.get(&key,16,true).is_none());
        assert!(c.bytes<=CACHE_BYTES);
    }
    #[test]
    fn validation_and_progress_accounting() {
        let mut r=request();r.viewport.width=1;r.viewport.height=3;
        let t=Tile{x:0,y:0,width:1,height:2};
        let mut report=serde_json::json!({"ok":true,"series":{"version":1,"stride":5,"values":[1,3,0,1,1,0,0,0,2,0]}});
        let pixels=parse_tile(&report,&r,t,None).unwrap();
        let mut stats=Stats::default();
        let update=collect(&r,Completed{tile:t,pixels,previous:None,origin:Origin::Fresh,worker:0,
            wall_ms:1.0,compile_ms:0.1,vm_ms:0.8},&mut stats,Instant::now());
        assert_eq!(update.values,vec![1,0]);assert_eq!(stats.pixels_mirrored,1);
        assert_eq!(stats.escaped,2);assert_eq!(stats.analytic,1);assert_eq!(stats.iterations,1);
        assert_eq!(stats.baseline_iterations,66);
        report["series"]["values"][4]=serde_json::json!(2);
        assert!(parse_tile(&report,&r,t,None).is_err());
    }
    #[test]
    fn exact_aligned_pan_reuses_coordinate_key() {
        let mut r=request();r.viewport.width=120;r.viewport.height=80;
        r.viewport.pixel_scale=0.125;r.viewport.center_re=-0.5;
        let old=Tile{x:40,y:0,width:40,height:40};
        let key=Key::new(&r,old);
        r.viewport.center_re+=5.0;
        let shifted=Tile{x:0,y:0,width:40,height:40};
        assert_eq!(Key::new(&r,shifted),key);
        r.viewport.center_re+=0.00001;
        assert_ne!(Key::new(&r,shifted),key);
    }
    #[tokio::test]
    async fn staged_real_runner_resumes_and_reuses_exact_tiles() {
        let folder=std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("binaries");
        let Some(path)=std::fs::read_dir(folder).ok().into_iter().flatten().filter_map(Result::ok)
            .map(|e|e.path()).find(|p|p.file_name().and_then(|n|n.to_str()).is_some_and(|n|
                n.starts_with("plusminus_runner-") && n.ends_with(std::env::consts::EXE_SUFFIX))) else {
            // CTest covers the real PM independently; stage-native enables this integration test.
            return;
        };
        let mut r=request();r.viewport.width=8;r.viewport.height=4;r.viewport.center_re=0.0;
        r.viewport.center_im=0.0;r.viewport.max_iter=32;r.analytic=false;r.periodic=false;
        r.symmetry=false;r.cache=true;r.resume=true;
        let t=Tile{x:0,y:0,width:8,height:4};
        let token=CancellationToken::new();
        let epoch=cache().lock().unwrap().epoch;
        let first=execute_tile(Arc::new(r.clone()),t,0,path.clone(),token.clone(),epoch).await.unwrap();
        assert_eq!(first.origin,Origin::Fresh);
        assert!(first.pixels.iter().all(|p|p.class==0&&p.steps==32));
        r.viewport.max_iter=64;
        let next=execute_tile(Arc::new(r.clone()),t,0,path.clone(),token.clone(),epoch).await.unwrap();
        assert_eq!(next.origin,Origin::Resume);
        assert!(next.pixels.iter().all(|p|p.class==0&&p.steps==32));
        let replay=execute_tile(Arc::new(r.clone()),t,0,path.clone(),token.clone(),epoch).await.unwrap();
        assert_eq!(replay.origin,Origin::Exact);
        assert!(Arc::ptr_eq(&next.pixels,&replay.pixels));
        r.cache=false;
        let cold=execute_tile(Arc::new(r),t,0,path,token,epoch).await.unwrap();
        assert_eq!(cold.origin,Origin::Fresh);
        for (a,b) in next.pixels.iter().zip(cold.pixels.iter()){
            assert_eq!((a.escape,a.class,a.re,a.im),(b.escape,b.class,b.re,b.im));
            assert_eq!(b.steps,64);
        }
    }
    #[test]
    fn invalid_options_and_subnormal_state() {
        let mut r=request();assert!(validate(&r).is_ok());
        r.tile_size=41;assert!(validate(&r).is_err());r.tile_size=40;
        r.workers=0;assert!(validate(&r).is_err());r.workers=1;
        r.focus_y=f64::NAN;assert!(validate(&r).is_err());
        assert!(!resumable(&[Pixel{escape:0,re:1e-310,im:0.0,class:0,steps:32}]));
    }
}
