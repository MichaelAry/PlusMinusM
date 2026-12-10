import {describe,it,expect} from "vitest";
import {visibleTests,selectTests} from "./testSelection";
import {manifest} from "../../../../../tests/studio/testLabCases";
import type {NativeResult} from "../../api/parity";
const results:Record<string,NativeResult>={ [manifest[0].id]:{...manifest[0],status:"FAIL",error:"failure",elapsed_ms:2,test_ms:null,cpu_ms:null,peak_rss_mb:null},[manifest[1].id]:{...manifest[1],status:"PASS",error:"",elapsed_ms:2,test_ms:null,cpu_ms:null,peak_rss_mb:null}};
describe("Native Test Lab discovery and selection",()=>{
 it("lists new groups and all results",()=>expect(visibleTests(manifest,results,"All groups","all","")).toEqual(manifest));
 it("filters by group",()=>expect(visibleTests(manifest,results,"math_contract","all","")).toEqual([manifest[1]]));
 it("searches source path case-insensitively",()=>expect(visibleTests(manifest,results,"All groups","all","LANGUAGE_CONTRACT_TESTS")).toEqual([manifest[0]]));
 it("searches ID case-insensitively",()=>expect(visibleTests(manifest,results,"All groups","all","mathcontract.b")).toEqual([manifest[1]]));
 it("filters failed, passed, and not run",()=>{expect(visibleTests(manifest,results,"All groups","failed","")).toEqual([manifest[0]]);expect(visibleTests(manifest,results,"All groups","PASS","")).toEqual([manifest[1]]);expect(visibleTests(manifest,results,"All groups","not_run","")).toEqual([manifest[2]]);});
 it("full includes slow; quick excludes slow",()=>{expect(selectTests(manifest,results,[], "", "full")).toEqual(manifest);expect(selectTests(manifest,results,[], "", "quick")).toEqual(manifest.slice(0,2));});
 it("selected, filtered and failed preserve exact IDs",()=>{expect(selectTests(manifest,results,[],manifest[1].id,"selected")).toEqual([manifest[1]]);expect(selectTests(manifest,results,[manifest[2]],"","filtered")).toEqual([manifest[2]]);expect(selectTests(manifest,results,[],"","failed")).toEqual([manifest[0]]);});
 it("empty and stale selections return no tests",()=>{expect(selectTests(manifest,results,[],"missing","selected")).toEqual([]);expect(visibleTests(manifest,results,"missing","all","")).toEqual([]);});
});
