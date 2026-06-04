## 2024-06-04 - Knowledge Graph O(E) Loop
**Learning:** In the `KnowledgeGraph` component, `connectedTo` performed an O(E) search over all edges to find neighbors of a given node, and this was called inside the `requestAnimationFrame` render loop (`draw()`), causing unnecessary CPU load and potential frame drops.
**Action:** Always pre-compute static adjacency lists for graphs in React on load instead of recalculating neighbors per-frame.
