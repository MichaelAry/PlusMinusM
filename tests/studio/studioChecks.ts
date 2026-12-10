// Side-effect-free, bounded application checks; shared by Studio 5 and Vitest.
// No external commands, filesystem, browser storage, user workspace or network.
import {validSessionPath,parseSession,snapshotSession,MAX_SESSION_TABS} from "../../apps/studio/src/model/session";
import {validateNotebook,encodeNotebook,sourceText,streamOutput,errorOutput,outputText,withCell} from "../../apps/studio/src/model/notebook";
import {diagnose} from "../../apps/studio/src/model/sourceDiagnostics";
import {analyzeSource} from "../../apps/studio/src/model/sourceMetrics";
import {completionCandidates} from "../../apps/studio/src/model/completion";
import {formatMetric,renderOutput} from "../../apps/studio/src/features/output/present";
import type {RunnerReport} from "../../apps/studio/src/api/contracts";
import {parseExpression,evaluate} from "../../apps/studio/src/features/plot/expression";
import {defaultViewport,validViewport,toScreen,toData,pointRows} from "../../apps/studio/src/features/plot/document";
import {resetView,toComplex,toRaster,zoomAt,pan,resizeRaster} from "../../apps/studio/src/features/mandelbrot/viewport";
import {decodeRaster} from "../../apps/studio/src/features/mandelbrot/raster";
import {makeLut,recolor,paletteNames} from "../../apps/studio/src/features/mandelbrot/palettes";
import {parseFixed,formatFixed,choosePrecision,pixelCoordinate,checkedRequest} from "../../apps/studio/src/features/mandelbrot/deepDecimal";
import type {DeepRequest} from "../../apps/studio/src/api/deepZoom";
import {visibleTests,selectTests} from "../../apps/studio/src/features/parity/testSelection";
import {manifest} from "./testLabCases";
export interface StudioCheck {id:string;group:string;run:()=>void}
export interface StudioCheckResult {id:string;status:"PASS"|"FAIL";elapsed_ms:number;error:string}
const cases:StudioCheck[]=[];
function check(group:string,id:string,run:()=>void){cases.push({group,id:group+"."+id,run});}
function eq(actual:unknown,expected:unknown){if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error("Expected "+JSON.stringify(expected)+", got "+JSON.stringify(actual));}
function ok(value:unknown){if(!value)throw Error("Expected true");}
function near(a:number,b:number){if(!Number.isFinite(a)||Math.abs(a-b)>1e-10)throw Error("Expected "+b+", got "+a);}
function rejects(fn:()=>unknown){try{fn();}catch{return;}throw Error("Expected rejection");}
const session=(paths:unknown[],activePath:unknown)=>JSON.stringify({version:1,paths,activePath});
check("Workspace","SupportedPaths",()=>{for(const path of ["x.pm","a/b.cpp","a.hpp","x.h","n.ipynb"])ok(validSessionPath(path));});
check("Workspace","RejectTraversal",()=>{for(const path of ["","/x.pm","../x.pm","a/../x.pm","a/./x.pm","a//x.pm","a\\x.pm","a\0.pm","a.exe"])eq(validSessionPath(path),false);});
check("Workspace","MalformedSession",()=>eq(parseSession("{"),{version:1,paths:[],activePath:null}));
check("Workspace","UnknownSessionVersion",()=>eq(parseSession('{"version":2,"paths":["a.pm"]}').paths,[]));
check("Workspace","DeduplicateAndValidate",()=>eq(parseSession(session(["a.pm","a.pm","../a.pm","b.pm",7],"b.pm")),{version:1,paths:["a.pm","b.pm"],activePath:"b.pm"}));
check("Workspace","MissingActiveTab",()=>eq(parseSession(session(["a.pm"],"b.pm")).activePath,null));
check("Workspace","BoundedTabs",()=>eq(parseSession(session(Array.from({length:110},(_,i)=>i+".pm"),"109.pm")).paths.length,MAX_SESSION_TABS));
check("Workspace","SnapshotExcludesInvalid",()=>eq(snapshotSession([{path:"a.pm"},{path:"a.pm"},{path:"../bad.pm"}],"a.pm"),{version:1,paths:["a.pm"],activePath:"a.pm"}));
check("Workspace","OversizedSession",()=>eq(parseSession(" ".repeat(32769)).paths,[]));
const nb=()=>({nbformat:4,nbformat_minor:5,metadata:{},cells:[{id:"a",cell_type:"code",metadata:{},source:"2+2",outputs:[],execution_count:null}]});
check("Notebook","RoundTrip",()=>eq(JSON.parse(encodeNotebook(validateNotebook(nb()))),nb()));
check("Notebook","SourceLines",()=>eq(sourceText(["a\n","b"]),"a\nb"));
check("Notebook","InvalidVersion",()=>rejects(()=>validateNotebook({...nb(),nbformat:3})));
check("Notebook","ForeignKernel",()=>rejects(()=>validateNotebook({...nb(),metadata:{kernelspec:{name:"python3"}}})));
check("Notebook","InvalidCellSource",()=>rejects(()=>validateNotebook({...nb(),cells:[{...nb().cells[0],source:[1]}]})));
check("Notebook","InvalidExecutionCount",()=>rejects(()=>validateNotebook({...nb(),cells:[{...nb().cells[0],execution_count:-1}]})));
check("Notebook","InvalidOutputs",()=>rejects(()=>validateNotebook({...nb(),cells:[{...nb().cells[0],outputs:[null]}]})));
check("Notebook","ImmutableCellEdit",()=>{const a=validateNotebook(nb());const b=withCell(a,0,c=>({...c,source:"3"}));eq(a.cells[0].source,"2+2");eq(b.cells[0].source,"3");});
check("Notebook","StreamOutput",()=>eq(outputText(streamOutput("0\n")),"0\n"));
check("Notebook","ErrorOutput",()=>ok(outputText(errorOutput("bad")).includes("bad")));
check("Editor","BracketsInComments",()=>eq(diagnose('print("}"); /* [ */ // )').length,0));
check("Editor","BracketLocation",()=>{const e=diagnose("x=1;\n]")[0];eq([e.code,e.line,e.column],["PM1002",2,1]);});
check("Editor","UnclosedBracket",()=>ok(diagnose("if(1){").some(e=>e.code==="PM1001")));
check("Editor","MissingSync",()=>ok(diagnose("go work();").some(e=>e.code==="PM3001")));
check("Editor","SyncPresent",()=>ok(!diagnose("go work();sync;").some(e=>e.code==="PM3001")));
check("Editor","LockMismatch",()=>ok(diagnose("lock(x);").some(e=>e.code==="PM3002")));
check("Editor","NestedBlocks",()=>ok(diagnose("{{{{{}}}}}").some(e=>e.code==="PM4001")));
check("Editor","CompletionBound",()=>eq(completionCandidates("alpha=0;alpine=1;","al",1).length,1));
check("Editor","CompletionComment",()=>ok(!completionCandidates("// invisibleName","invisible").includes("invisibleName")));
check("Editor","CompletionCase",()=>ok(completionCandidates("myValue=2;","MY").includes("myValue")));
check("Editor","MetricsIgnoreComment",()=>{const m=analyzeSource("// if while go\nx=1;");eq([m.branches,m.loops,m.go_calls,m.comments,m.variables],[0,0,0,1,1]);});
check("Editor","MetricsComplexity",()=>eq(analyzeSource("if(x&&y){while(z){x=1;}}").complexity_estimate,4));
const report:RunnerReport={ok:true,output:"",result:"0",variables:"",bytecode:"",error:"",diagnostics:[],trace:[],trace_truncated:false,metrics:{compile_ms:0,execute_ms:null,program_instructions:0,executed_instructions:0,opcode_hits:{}}};
check("Output","ZeroIsNotEmpty",()=>ok(renderOutput(report).includes("Return value: 0")));
check("Output","NoStdout",()=>ok(renderOutput(report).includes("(No stdout produced)")));
check("Output","MissingMetric",()=>eq(formatMetric(null,"ms"),"not measured"));
check("Output","ZeroMetric",()=>eq(formatMetric(0,"ms"),"0.00 ms"));
check("Output","Failure",()=>ok(renderOutput({...report,ok:false,error:"bad"}).includes("Execution failed")));
check("Plot","PowerAssociativity",()=>eq(evaluate(parseExpression("2^3^2"),0,{}),512));
check("Plot","UnaryPrecedence",()=>eq(evaluate(parseExpression("-2^2"),0,{}),-4));
check("Plot","Parameter",()=>eq(evaluate(parseExpression("a*x+b"),2,{a:3,b:1}),7));
check("Plot","PoleUndefined",()=>eq(evaluate(parseExpression("1/x"),0,{}),undefined));
check("Plot","InvalidFormula",()=>rejects(()=>parseExpression("sin(")));
check("Plot","InvalidViewport",()=>eq(validViewport({...defaultViewport,xmin:10,xmax:-10}),false));
check("Plot","CoordinateRoundTrip",()=>{const rect={left:10,top:15,width:500,height:300};const p=toData(defaultViewport,rect,toScreen(defaultViewport,rect,[1,1]));near(p[0],1);near(p[1],1);});
check("Plot","NumericRows",()=>eq(pointRows([["1","2"],["","1"],["0xFF","2"],["3","1e-3"]]),[[1,2],[3,.001]]));
const view=()=>resetView(480,360);
check("Mandelbrot","PixelRoundTrip",()=>{const v=view(),p=toRaster(v,toComplex(v,123,45));near(p.x,123);near(p.y,45);});
check("Mandelbrot","ZoomAnchor",()=>{const v=view(),a=toComplex(v,110,91),b=toComplex(zoomAt(v,.5,110,91),110,91);near(a.re,b.re);near(a.im,b.im);});
check("Mandelbrot","InvalidZoom",()=>{for(const x of [0,-1,NaN,Infinity])rejects(()=>zoomAt(view(),x,10,10));});
check("Mandelbrot","PrecisionLimit",()=>{const v=view();ok(zoomAt(v,1e-30,240,180)===v);});
check("Mandelbrot","PanReversible",()=>{const v=view(),p=pan(pan(v,10,-20),-10,20);near(p.centerRe,v.centerRe);near(p.centerIm,v.centerIm);});
check("Mandelbrot","ResizePreservesSpan",()=>{const v=view(),r=resizeRaster(v,240,180);near(v.width*v.pixelScale,r.width*r.pixelScale);});
const frame={version:1,width:2,height:1,format:"u16-le",encoding:"base64",data:"AAAgAA=="} as const;
check("Raster","LittleEndian",()=>eq([...decodeRaster(frame,64)],[0,32]));
check("Raster","RejectBadVersion",()=>rejects(()=>decodeRaster({...frame,version:2} as unknown as typeof frame,64)));
check("Raster","RejectBadBase64",()=>rejects(()=>decodeRaster({...frame,data:"AAAgAA=!"},64)));
check("Raster","RejectEscapeAboveLimit",()=>rejects(()=>decodeRaster(frame,31)));
check("Raster","RejectOversizedDimensions",()=>rejects(()=>decodeRaster({...frame,width:4097},64)));
check("Palette","EveryPaletteOpaque",()=>{for(const p of paletteNames){const lut=makeLut(p,64);eq(lut.length,260);for(let i=3;i<lut.length;i+=4)eq(lut[i],255);}});
check("Palette","RecolorPreservesRaster",()=>{const v=decodeRaster(frame,64);recolor(v,makeLut("Fire",64));eq([...v],[0,32]);});
check("Palette","InvalidLookupIndex",()=>rejects(()=>recolor(new Uint16Array([65]),makeLut("Fire",64))));
const deep:DeepRequest={center_re:"-2",center_im:"0",scale:"1e-100",precision:128,width:2,height:1,limit:16,workers:1,direct:false,series:true,bla:true,verify:false,local_reference:false};
check("DeepZoom","ExactDecimal",()=>eq(formatFixed(parseFixed("-1.234567890123456789",64),64),"-1.234567890123456789"));
check("DeepZoom","ScientificNotation",()=>ok(parseFixed("1e-100",128)===10n**28n));
check("DeepZoom","RejectRounding",()=>rejects(()=>parseFixed("1e-33",32)));
check("DeepZoom","RejectWhitespace",()=>rejects(()=>parseFixed(" 1",64)));
check("DeepZoom","AutoPrecision",()=>eq(choosePrecision("-2","0","1e-100","auto"),128));
check("DeepZoom","PixelPrecision",()=>{const a=pixelCoordinate(deep,0,0),b=pixelCoordinate(deep,1,0);ok(a.re!==b.re);ok(Number(a.re)===Number(b.re));});
check("DeepZoom","InvalidPixel",()=>rejects(()=>pixelCoordinate(deep,2,0)));
check("DeepZoom","WorkerLimit",()=>rejects(()=>checkedRequest({...deep,workers:9})));
check("DeepZoom","VerificationBudget",()=>rejects(()=>checkedRequest({...deep,width:160,height:120,verify:true})));
check("TestLab","GroupFilter",()=>eq(visibleTests(manifest,{},"math_contract","all","").map(t=>t.id),["MathContract.B"]));
check("TestLab","QuickSelection",()=>eq(selectTests(manifest,{},[],"","quick").map(t=>t.id),["LanguageContract.A","MathContract.B"]));
check("TestLab","FullSelection",()=>eq(selectTests(manifest,{},[],"","full").length,3));
check("TestLab","MissingSelection",()=>eq(selectTests(manifest,{},[],"missing","selected"),[]));
export const studioChecks: readonly StudioCheck[]=cases;
export function runStudioCheck(test:StudioCheck):StudioCheckResult {
 const start=performance.now();
 try{test.run();return {id:test.id,status:"PASS",elapsed_ms:performance.now()-start,error:""};}
 catch(e){return {id:test.id,status:"FAIL",elapsed_ms:performance.now()-start,error:e instanceof Error?e.message:String(e)};}
}
