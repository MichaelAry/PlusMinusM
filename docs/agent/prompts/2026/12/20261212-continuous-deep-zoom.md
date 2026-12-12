# Continuous Deep Zoom

Status: in_progress (verification NOT RUN).
Session: [20261212-continuous-deep-zoom](../../../sessions/2026/12/20261212-continuous-deep-zoom.md).

User requirement: Mandelbrot must keep rendering and zooming. Scope: Studio 5 Deep Zoom; automatically schedule the next frame after successful completion, allow pause/cancel, retain exact center, extend precision beyond the legacy limit without moving orbit mathematics out of PlusMinus. Acceptance: multiple native frames, exact halving and no overlapping jobs, working lifecycle, and visible uncertainty/resource errors. Literal unbounded computation is infeasible; the former 4096-decimal ceiling is removed by the follow-up; finite wire types and resources remain. Existing tests unchanged; execution pending. Canonical guide: [Deep Zoom](../../../../DEEP_ZOOM_ENGINE.md).

Amendment: user requests removal of artificial depth restrictions and one unified PR. Adaptive precision/iterations and generated job lifetime are resource-driven; per-frame and machine representation bounds retained. Existing PR #37 updated; verification PARTIAL (navigation only).
