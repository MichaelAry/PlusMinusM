import {renderCpuTile} from "./volumeCpuTile";
import type {TileJob, TileReply} from "./volumeWorkerProtocol";

self.addEventListener("message", (event: MessageEvent<TileJob>) => {
  try {
    const pixels = renderCpuTile(event.data);
    const reply: TileReply = {ok: true, job: event.data, pixels};
    self.postMessage(reply, {transfer:[pixels]});
  } catch (e) {
    const reply: TileReply = {ok: false, message: String(e)};
    self.postMessage(reply);
  }
});
