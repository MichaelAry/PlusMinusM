export interface DeepRequest {
  center_re:string;center_im:string;scale:string;precision:number;
  width:number;height:number;limit:number;workers:number;
  direct:boolean;series:boolean;bla:boolean;verify:boolean;local_reference:boolean;
}
export interface DeepTile {x:number;y:number;width:number;height:number}
export interface DeepPart {tile:DeepTile;values:number[];verified:number;mismatches:number;indeterminate:number}
export interface DeepProgress {job_id:string;done:number;total:number;part:DeepPart}
export interface DeepResult {job_id:string;tiles:number;reference_rows:number;wall_ms:number;vm_ms_sum:number;parts:DeepPart[]}
