# Continuous Deep Zoom

Status: in_progress (verification NOT RUN).
Session: [20261212-continuous-deep-zoom](../../../sessions/2026/12/20261212-continuous-deep-zoom.md).

User requirement: Mandelbrot must keep rendering and zooming. Scope: Studio 5 Deep Zoom; automatically schedule the next frame after successful completion, allow pause/cancel, retain exact center, extend precision beyond the legacy limit without moving orbit mathematics out of PlusMinus. Acceptance: multiple native frames, exact halving and no overlapping jobs, working lifecycle, and visible uncertainty/resource errors. Literal unbounded computation is infeasible; current safety budget is 4096 decimal places. Existing tests unchanged; execution pending. Canonical guide: [Deep Zoom](../../../../DEEP_ZOOM_ENGINE.md).
