export interface Complex {re:number;im:number}
export type Experiment=
  | {kind:"orbit";c:Complex;z0:Complex;limit:number;period:number}
  | {kind:"julia";c:Complex;compare:Complex|null;center:Complex;scale:number;width:number;height:number;limit:number;workers:number}
  | {kind:"bifurcation";min:number;max:number;columns:number;burn:number;keep:number;workers:number}
  | {kind:"cycle";c:Complex;seed:Complex;period:number;steps:number}
  | {kind:"center";seed:Complex;period:number;steps:number};
export interface Bounds {plane:number;x:number;y:number;width:number;height:number}
export interface ResearchPart {bounds:Bounds;stride:number;values:number[]}
export interface ResearchResult {job_id:string;parts:ResearchPart[];wall_ms:number;vm_ms_sum:number}
export interface ResearchProgress {job_id:string;done:number;total:number}
export type CsvKind="orbit"|"bifurcation"|"newton";
