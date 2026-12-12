import {it, expect} from "vitest";
import {drawingData} from "./drawing";

it("keeps independent cursors in recorded order across dots and explicit lines",()=>{
  const data=drawingData([
    {thread:2,kind:"point",x:1,y:2},
    {thread:1,kind:"point",x:4,y:3},
    {thread:2,kind:"dot",x:5,y:-1},
    {thread:2,kind:"line",x:6,y:1,x2:-10,y2:20},
    {thread:2,kind:"point",x:2,y:4}
  ]);
  expect(data.counts).toEqual([[1,1],[2,4]]);
  expect(data.strokes[4]).toEqual({thread:2,x:1,y:2,x2:2,y2:4});
  expect(data.strokes[1].x).toBe(4);
  expect([data.left,data.right,data.bottom,data.top]).toEqual([-10,6,-1,20]);
});
