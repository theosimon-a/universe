# Engineering measurements

## Camera-space attractor precomputation

During development, moving the camera-space attractor-center transformation
outside the per-sample ray-marching loop reduced the measured nearest-rank
median GPU draw time from 7.91 ms to 6.42 ms (18.8%) across eight paired
views. Seven of eight views improved; the conventional median of paired
improvements was 0.40 ms. One view was 1.36 ms slower.

Conditions: RTX 3050-class GPU, WebGL 2 / ANGLE D3D11,
valid GPU timer queries without disjoint measurements, 1,439 deposits and
three cores at gravity setting 100; 1,280 x 720 CSS viewport, 1,190 x 670
framebuffer, 845 x 476 volume buffer, quality tier 2, 36 ray-march steps,
291,813 vertices and five draw calls. Eight alternating paired camera views
were recorded after three warm-ups at the same workload.

The A/B image check used 60 RGBA8 buffers: 57 were byte-identical, and only
10 individual byte components differed by one; none differed by more than
one. The released material shader retains the camera-space precomputation
technique.

This is a historical, in-engine isolated A/B measurement for that
optimization, not a current-product FPS figure, comparative benchmark,
hardware guarantee, or claim of overall superiority. Other scene settings,
devices and rendering workloads can produce different results.

## Reproducibility

Run npm test to verify the released CPU model's bounded nucleus admission,
tidal deposits, undo/redo, snapshot replay, sampled forward/inverse mapping
and deterministic build. The test validates model invariants, not rendering
speed.
