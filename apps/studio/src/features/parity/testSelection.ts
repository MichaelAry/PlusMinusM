import type { NativeCase, NativeResult } from "../../api/parity";
export type Selection = "quick" | "full" | "selected" | "filtered" | "failed";
export function visibleTests(tests: NativeCase[], results: Record<string, NativeResult>, group: string, filter: string, search: string) {
  const query=search.toLowerCase();
  return tests.filter(t=>{const record=results[t.id];return (group==="All groups"||t.group===group) && (filter==="all"||(filter==="failed"?(!!record&&record.status!=="PASS"):filter==="not_run"?!record:record?.status===filter)) && (t.id.toLowerCase().includes(query)||t.source.toLowerCase().includes(query));});
}
export function selectTests(tests: NativeCase[], results: Record<string, NativeResult>, visible: NativeCase[], selected: string, selection: Selection) {
  switch(selection){case "full":return tests;case "quick":return tests.filter(t=>!t.slow);case "selected":return tests.filter(t=>t.id===selected);case "failed":return tests.filter(t=>results[t.id]&&results[t.id].status!=="PASS");case "filtered":return visible;}
}
