import {describe,it,expect} from "vitest";
import {studioChecks,runStudioCheck} from "../../../../../tests/studio/studioChecks";
describe("Studio application self-checks (same cases as the Test Lab)",()=>{
 it("has 71 unique stable IDs",()=>{expect(studioChecks.length).toBe(71);expect(new Set(studioChecks.map(t=>t.id)).size).toBe(studioChecks.length);});
 for(const test of studioChecks)it(test.id,()=>{const result=runStudioCheck(test);expect(result.status,result.error).toBe("PASS");});
 it("reports failed checks without throwing out of the runner",()=>{const result=runStudioCheck({id:"Test.failure",group:"Test",run:()=>{throw Error("expected failure");}});expect(result.status).toBe("FAIL");expect(result.error).toBe("expected failure");});
});
