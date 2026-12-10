//! Research orchestration only. All recurrence, derivative and root-finding
//! mathematics lives in the embedded PlusMinus program.
use crate::{ensure_native_fresh,mandelbrot,mandelbrot_tiles,process,StudioState};
use serde::{Deserialize,Serialize};
use std::{io::Write,path::PathBuf,sync::Arc,time::Instant};
use tauri::{ipc::Channel,AppHandle,State};
use tauri_plugin_dialog::DialogExt;
use tokio::task::JoinSet;
use tokio_util::sync::CancellationToken;

const SOURCE:&str=include_str!("../../../../examples/complex_dynamics_research.pm");
#[derive(Clone,Copy,Debug,Deserialize,Serialize)]
pub struct Complex {re:f64,im:f64}
#[derive(Clone,Debug,Deserialize)]
#[serde(tag="kind",rename_all="snake_case")]
enum Experiment {
    Orbit{c:Complex,z0:Complex,limit:u32,period:u32},
    Julia{c:Complex,compare:Option<Complex>,center:Complex,scale:f64,width:u32,height:u32,limit:u32,workers:usize},
    Bifurcation{min:f64,max:f64,columns:u32,burn:u32,keep:u32,workers:usize},
    Cycle{c:Complex,seed:Complex,period:u32,steps:u32},
    Center{seed:Complex,period:u32,steps:u32},
}
#[derive(Clone,Debug,Deserialize)]
pub struct Request {job_id:String,experiment:Experiment}
fn coordinate(z:Complex)->bool{
    [z.re,z.im].iter().all(|&x|x.is_finite()&&x.abs()<=4.0&&(x==0.0||x.abs()>=1e-290))
}
fn validate(r:&Request)->Result<(),String>{
    let valid=match r.experiment{
        Experiment::Orbit{c,z0,limit,period}=>coordinate(c)&&coordinate(z0)&&(1..=512).contains(&limit)&&(1..=64).contains(&period),
        Experiment::Julia{c,compare,center,scale,width,height,limit,workers}=>{
            let floor=8.0*f64::EPSILON*1.0_f64.max(center.re.abs()).max(center.im.abs());
            coordinate(c)&&compare.is_none_or(coordinate)&&coordinate(center)&&scale.is_finite()&&scale>=floor&&scale<=1.0
                &&(1..=480).contains(&width)&&(1..=360).contains(&height)&&(16..=512).contains(&limit)&&(1..=8).contains(&workers)
        }
        Experiment::Bifurcation{min,max,columns,burn,keep,workers}=>{
            min.is_finite()&&max.is_finite()&&(-2.0..0.25).contains(&min)&&max>min&&max<=0.25
                &&max-min>=1e-12&&(2..=512).contains(&columns)&&(1..=2048).contains(&burn)
                &&(1..=128).contains(&keep)&&(1..=8).contains(&workers)
        }
        Experiment::Cycle{c,seed,period,steps}=>coordinate(c)&&coordinate(seed)&&(1..=32).contains(&period)&&(1..=64).contains(&steps),
        Experiment::Center{seed,period,steps}=>coordinate(seed)&&(1..=32).contains(&period)&&(1..=64).contains(&steps),
    };
    if !valid{return Err("Research parameters outside bounded experiment domain".into());}
    process::validate_request(&process::RunRequest{job_id:r.job_id.clone(),source:"print(0);".into(),mode:process::RunMode::Run,timeout_ms:120_000})
}
#[derive(Clone,Copy,Debug,Serialize,PartialEq,Eq)]
pub struct Bounds {plane:u32,x:u32,y:u32,width:u32,height:u32}
fn plan(e:&Experiment)->(Vec<Bounds>,usize){
    match *e{
        Experiment::Julia{width,height,compare,workers,..}=>{
            let mut out=Vec::new();
            for plane in 0..if compare.is_some(){2}else{1}{
                for y in (0..height).step_by(40){for x in (0..width).step_by(40){
                    out.push(Bounds{plane,x,y,width:40.min(width-x),height:40.min(height-y)});
                }}
            }
            out.sort_by_key(|t|{
                let dx=i64::from(2*t.x+t.width)-i64::from(width);
                let dy=i64::from(2*t.y+t.height)-i64::from(height);
                (dx*dx+dy*dy,t.plane)
            });
            (out,workers)
        }
        Experiment::Bifurcation{columns,keep,workers,..}=>{
            let size=(8192/(4*keep)).min(32);
            ((0..columns).step_by(size as usize).map(|x|Bounds{plane:0,x,y:0,width:size.min(columns-x),height:keep}).collect(),workers)
        }
        _=>(vec![Bounds{plane:0,x:0,y:0,width:1,height:1}],1)
    }
}
fn source(e:&Experiment,t:Bounds)->String{
    let d=mandelbrot::decimal;
    let prefix=match *e{
        Experiment::Orbit{c,z0,limit,period}=>format!("cdr_mode=1;cdr_cr={};cdr_ci={};cdr_zr={};cdr_zi={};cdr_limit={limit};cdr_period={period};",d(c.re),d(c.im),d(z0.re),d(z0.im)),
        Experiment::Julia{c,compare,center,scale,width,height,limit,..}=>{
            let c=if t.plane==1{compare.unwrap_or(c)}else{c};
            format!("cdr_mode=2;cdr_cr={};cdr_ci={};cdr_center_re={};cdr_center_im={};cdr_scale={};cdr_width={width};cdr_height={height};cdr_limit={limit};cdr_x={};cdr_y={};cdr_tw={};cdr_th={};",d(c.re),d(c.im),d(center.re),d(center.im),d(scale),t.x,t.y,t.width,t.height)
        }
        Experiment::Bifurcation{min,max,columns,burn,keep,..}=>format!("cdr_mode=3;cdr_min={};cdr_max={};cdr_columns={columns};cdr_burn={burn};cdr_keep={keep};cdr_first={};cdr_count={};",d(min),d(max),t.x,t.width),
        Experiment::Cycle{c,seed,period,steps}=>format!("cdr_mode=4;cdr_cr={};cdr_ci={};cdr_seed_re={};cdr_seed_im={};cdr_period={period};cdr_newton={steps};",d(c.re),d(c.im),d(seed.re),d(seed.im)),
        Experiment::Center{seed,period,steps}=>format!("cdr_mode=5;cdr_cr=0;cdr_ci=0;cdr_seed_re={};cdr_seed_im={};cdr_period={period};cdr_newton={steps};",d(seed.re),d(seed.im)),
    };
    format!("{prefix}\n{SOURCE}")
}
#[derive(Clone,Debug,Serialize)]
pub struct Part {bounds:Bounds,stride:usize,values:Vec<f64>}
fn integer(n:f64,max:u32)->bool{n>=0.0&&n<=f64::from(max)&&n.fract()==0.0}
fn parse(e:&Experiment,t:Bounds,report:&serde_json::Value)->Result<Part,String>{
    if report["ok"]!=true{return Err(report["error"].as_str().unwrap_or("PlusMinus research failed").into());}
    if let Experiment::Julia{limit,..}=*e{
        let f=&report["raster"];
        if f["version"].as_u64()!=Some(1)||f["width"].as_u64()!=Some(u64::from(t.width))||f["height"].as_u64()!=Some(u64::from(t.height))
            ||f["format"].as_str()!=Some("u16-le")||f["encoding"].as_str()!=Some("base64")||!report["series"].is_null(){
            return Err("Invalid Julia raster schema".into());
        }
        let bytes=mandelbrot::decode_base64(f["data"].as_str().ok_or("Missing Julia raster")?,t.width as usize*t.height as usize*2)?;
        let mut values=Vec::with_capacity(bytes.len()/2);
        for b in bytes.chunks_exact(2){
            let v=u16::from_le_bytes([b[0],b[1]]);
            if u32::from(v)>limit+1{return Err("Invalid Julia escape index".into());}
            values.push(f64::from(v));
        }
        return Ok(Part{bounds:t,stride:1,values});
    }
    let stride=match e{Experiment::Orbit{..}=>10,Experiment::Bifurcation{..}=>4,_=>12};
    let s=&report["series"];
    if s["version"].as_u64()!=Some(1)||s["stride"].as_u64()!=Some(stride as u64)||!report["raster"].is_null(){
        return Err("Invalid research series schema".into());
    }
    let raw=s["values"].as_array().filter(|v|!v.is_empty()&&v.len()<=8192&&v.len()%stride==0).ok_or("Invalid research series length")?;
    let values:Vec<f64>=raw.iter().map(|n|n.as_f64().filter(|n|n.is_finite()).ok_or("Nonfinite research value")).collect::<Result<_,_>>()?;
    match *e{
        Experiment::Orbit{limit,period,z0,..}=>{
            let rows=values.len()/stride;
            if rows>limit as usize+1{return Err("Orbit exceeds limit".into());}
            for (i,row) in values.chunks_exact(stride).enumerate(){
                if row[0]!=i as f64||row[3]<0.0||row[4].abs()>std::f64::consts::PI+1e-12||row[5]<0.0||
                    (i<period as usize&&row[8]!=-1.0)||(i>=period as usize&&row[8]<0.0)||
                    !integer(row[9],1)||(row[9]==1.0&&i+1!=rows){
                    return Err("Invalid research orbit row".into());
                }
            }
            if values[1]!=z0.re||values[2]!=z0.im||values[5]!=0.0||values[6]!=-1e6||values[7]!=-1e6||
                (values[values.len()-1]==0.0&&rows!=limit as usize+1){return Err("Incomplete orbit or wrong initial state".into());}
        }
        Experiment::Bifurcation{min,max,keep,..}=>{
            if values.len()!=t.width as usize*keep as usize*4{return Err("Incomplete bifurcation tile".into());}
            for column in values.chunks_exact(keep as usize*4){
                let c=column[0];
                if c<min-1e-12||c>max+1e-12{return Err("Invalid bifurcation parameter".into());}
                for row in column.chunks_exact(4){
                    if row[0]!=c||!integer(row[2],1)||row[1].abs()>2.0||
                        (row[2]==0.0&&(row[1]!=0.0||row[3]!=-1e6)){
                        return Err("Invalid bifurcation row".into());
                    }
                }
            }
        }
        Experiment::Cycle{period,steps,..}|Experiment::Center{period,steps,..}=>{
            if values.len()!=12||!integer(values[0],4)||values[3]<0.0||values[8]<0.0||
                !integer(values[9],period)||!integer(values[10],steps)||!integer(values[11],4)||
                (values[0]==1.0&&(values[3]>=1e-12||values[9]==0.0||values[11]==0.0))||
                (values[0]!=1.0&&(values[9]!=0.0||values[11]!=0.0)){
                return Err("Invalid Newton result".into());
            }
        }
        Experiment::Julia{..}=>unreachable!(),
    }
    Ok(Part{bounds:t,stride,values})
}
#[derive(Clone,Serialize)]
pub struct Progress {job_id:String,done:usize,total:usize}
#[derive(Serialize)]
pub struct ResultData {job_id:String,parts:Vec<Part>,wall_ms:f64,vm_ms_sum:f64}
async fn execute(r:Arc<Request>,t:Bounds,path:PathBuf,token:CancellationToken)->Result<(Part,f64),String>{
    let permit=tokio::select!{
        _=token.cancelled()=>return Err("Canceled".into()),
        p=mandelbrot_tiles::slots().acquire()=>p.map_err(|_|"Worker slots closed")?,
    };
    if token.is_cancelled(){return Err("Canceled".into());}
    let response=process::execute_with_executable(path,process::RunRequest{
        job_id:r.job_id.clone(),source:source(&r.experiment,t),mode:process::RunMode::Run,timeout_ms:120_000
    },token).await?;
    drop(permit);
    let part=parse(&r.experiment,t,&response.report)?;
    Ok((part,response.report["metrics"]["execute_ms"].as_f64().unwrap_or(0.0)))
}
#[tauri::command]
pub async fn run_complex_dynamics(app:AppHandle,state:State<'_,StudioState>,request:Request,
    channel:Channel<Progress>)->Result<ResultData,String>{
    validate(&request)?;
    ensure_native_fresh(&state)?;
    let path=process::resolve_native(&app,"plusminus_runner")?;
    let r=Arc::new(request);
    let (plan,workers)=plan(&r.experiment);
    let total=plan.len();
    let mut queue=plan.into_iter();
    let token=state.tasks.register(&r.job_id,"complex-dynamics",total)?;
    let batch=token.child_token();
    let mut running=JoinSet::new();
    let spawn=|set:&mut JoinSet<Result<(Part,f64),String>>,tile:Bounds|{
        set.spawn(execute(r.clone(),tile,path.clone(),batch.clone()));
    };
    let start=Instant::now();
    for _ in 0..workers.min(mandelbrot_tiles::worker_cap()){
        if let Some(t)=queue.next(){spawn(&mut running,t);}
    }
    let mut parts=Vec::with_capacity(total);
    let mut vm=0.0;
    let mut error=None;
    while let Some(join)=running.join_next().await{
        match join{
            Ok(Ok((part,ms))) if error.is_none()&&!token.is_cancelled()=>{
                vm+=ms;parts.push(part);
                let sent=state.tasks.advance(&r.job_id,true).and_then(|_|channel.send(Progress{job_id:r.job_id.clone(),done:parts.len(),total}).map_err(|e|e.to_string()));
                if let Err(e)=sent{error=Some(e);batch.cancel();continue;}
                if let Some(t)=queue.next(){spawn(&mut running,t);}
            }
            Ok(Ok(_))=>{},
            Ok(Err(e))=>{
                if error.is_none()&&!token.is_cancelled(){let _=state.tasks.advance(&r.job_id,false);error=Some(e);}
                batch.cancel();
            }
            Err(e)=>{
                if error.is_none()&&!token.is_cancelled(){error=Some(e.to_string());}
                batch.cancel();
            }
        }
    }
    let canceled=token.is_cancelled();
    if canceled{error=Some("Canceled by user".into());}
    if error.is_none()&&parts.len()!=total{error=Some("Incomplete research result".into());}
    state.tasks.complete(&r.job_id,None,canceled,error.clone());
    if let Some(e)=error{return Err(e);}
    parts.sort_by_key(|p|(p.bounds.plane,p.bounds.y,p.bounds.x));
    Ok(ResultData{job_id:r.job_id.clone(),parts,wall_ms:start.elapsed().as_secs_f64()*1000.0,vm_ms_sum:vm})
}
#[tauri::command]
pub fn complex_dynamics_source()->&'static str{SOURCE}

#[derive(Deserialize)]
#[serde(rename_all="snake_case")]
pub enum CsvKind {Orbit,Bifurcation,Newton}
fn csv(kind:&CsvKind,rows:&[Vec<f64>])->Result<String,String>{
    let (header,width,max)=match kind{
        CsvKind::Orbit=>("n,re,im,modulus,arg,step,log_sensitivity,finite_time_lyapunov,lag_residual,escaped",10,513),
        CsvKind::Bifurcation=>("c,x,valid,finite_time_lyapunov",4,65536),
        CsvKind::Newton=>("status,root_re,root_im,residual,derivative_re,derivative_im,multiplier_re,multiplier_im,multiplier_mod,candidate_period,newton_steps,stability",12,1),
    };
    if rows.is_empty()||rows.len()>max||rows.iter().any(|r|r.len()!=width||r.iter().any(|n|!n.is_finite())){
        return Err("Invalid numeric CSV rows".into());
    }
    let mut text=String::from(header);text.push('\n');
    for row in rows{
        for (i,n) in row.iter().enumerate(){if i>0{text.push(',');}text.push_str(&n.to_string());}
        text.push('\n');
    }
    if text.len()>8*1024*1024{return Err("CSV exceeds size limit".into());}
    Ok(text)
}
#[tauri::command]
pub async fn save_dynamics_csv(app:AppHandle,kind:CsvKind,rows:Vec<Vec<f64>>)->Result<Option<String>,String>{
    tauri::async_runtime::spawn_blocking(move||{
        let text=csv(&kind,&rows)?;
        let Some(file)=app.dialog().file().add_filter("Research CSV",&["csv"]).set_file_name("complex-dynamics.csv").blocking_save_file() else{return Ok(None);};
        let path=file.into_path().map_err(|e|e.to_string())?;
        if !path.extension().and_then(|s|s.to_str()).is_some_and(|s|s.eq_ignore_ascii_case("csv")){
            return Err("Choose a filename ending in .csv".into());
        }
        if path.symlink_metadata().is_ok_and(|m|m.file_type().is_symlink()){return Err("Refusing symbolic link".into());}
        let mut temp=tempfile::NamedTempFile::new_in(path.parent().ok_or("Invalid location")?).map_err(|e|e.to_string())?;
        temp.write_all(text.as_bytes()).map_err(|e|e.to_string())?;
        temp.as_file().sync_all().map_err(|e|e.to_string())?;
        temp.persist(&path).map_err(|e|e.error.to_string())?;
        Ok(Some(path.to_string_lossy().into_owned()))
    }).await.map_err(|e|e.to_string())?
}
#[cfg(test)]
mod tests{
    use super::*;
    const ZERO:Complex=Complex{re:0.0,im:0.0};
    #[test]
    fn bounded_plans_cover_both_julia_planes(){
        let e=Experiment::Julia{c:ZERO,compare:Some(ZERO),center:ZERO,scale:0.01,width:81,height:63,limit:64,workers:4};
        let (p,_)=plan(&e);
        let mut coverage=vec![0;2*81*63];
        for t in p{for y in t.y..t.y+t.height{for x in t.x..t.x+t.width{coverage[(t.plane*81*63+y*81+x) as usize]+=1;}}}
        assert!(coverage.iter().all(|n|*n==1));
        let b=Experiment::Bifurcation{min:-2.0,max:0.25,columns:512,burn:1024,keep:128,workers:4};
        let (p,_)=plan(&b);
        assert_eq!(p.iter().map(|t|t.width).sum::<u32>(),512);
        assert!(p.iter().all(|t|t.width*t.height*4<=8192));
    }
    #[test]
    fn validates_series_and_csv(){
        let e=Experiment::Orbit{c:ZERO,z0:ZERO,limit:1,period:1};
        let t=plan(&e).0[0];
        let mut v=serde_json::json!({"ok":true,"series":{"version":1,"stride":10,"values":[0,0,0,0,0,0,-1000000,-1000000,-1,0,1,0,0,0,0,0,0,-1000000,0,0]}});
        assert!(parse(&e,t,&v).is_ok());
        v["series"]["values"][10]=serde_json::json!(2);
        assert!(parse(&e,t,&v).is_err());
        assert!(csv(&CsvKind::Orbit,&[vec![0.0;10]]).unwrap().starts_with("n,re,im"));
        assert!(csv(&CsvKind::Newton,&[vec![0.0;11]]).is_err());
        assert!(csv(&CsvKind::Bifurcation,&[vec![f64::NAN;4]]).is_err());
    }
}
