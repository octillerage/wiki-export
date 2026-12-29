export const graphStyle = `
header button[aria-controls="wiki-graph"],.wiki-graph :is(input,button) { padding:.42em .75em; border:1px solid currentColor; background:transparent; color:inherit; border-radius:6px; font:inherit; font-size:14px; cursor:pointer }
.wiki-graph { position:fixed; z-index:100; inset:10px; background:Canvas;color:CanvasText; background:var(--paper,Canvas); border:2px solid var(--edge,#719cca); box-shadow:0 8px 36px #0007; border-radius:12px; padding:24px 14px 14px; overflow:auto; font:15px/1.4 system-ui }
.wiki-graph:not([hidden]) { display:grid;grid-template-columns:clamp(min(180px,40%),25%,320px) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr); gap:10px }
.wiki-graph[hidden],.wiki-graph [hidden] { display:none }
.wiki-graph .toolbar {grid-column:1/-1;display:grid;grid-template-columns:subgrid;align-items:center}
.wiki-graph .toolbar > .graph-vault {grid-row:1;grid-column:1/-1;justify-self:center;max-width:100%;min-width:0;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;font-size:19px;font-weight:650;border:0;background:transparent;padding:0 6px;margin-bottom:10px;color:inherit}
.wiki-graph .toolbar > .graph-vault:enabled:hover {text-decoration:underline;background:transparent;color:inherit}
.wiki-graph .toolbar > .graph-vault:disabled {cursor:default}
.wiki-graph .camera {display:flex; flex-wrap:wrap; gap:6px;align-items:center}
.wiki-graph input[type=search] {box-sizing:border-box;width:100%;min-width:0;cursor:text}
.wiki-graph .edge-batch {fill:none;stroke:currentColor;stroke-width:.55;opacity:.09;pointer-events:none}
.wiki-graph .edge-selection {stroke:#ff8068;opacity:.65;stroke-dasharray:4 3;stroke-width:1.1}
.wiki-graph g[aria-current] circle {stroke:currentColor;stroke-width:1.5}
.wiki-graph .graph-empty {font-size:16px}
.wiki-graph button:hover {background:var(--wiki-accent,#14578c);color:var(--paper,white)}
.wiki-graph .camera span {font-size:13px;margin-left:auto;text-align:right;white-space:nowrap}
.wiki-graph .camera button[aria-label="Zoom out"] {margin-left:8px}
@media(max-width:600px){.wiki-graph .camera span{font-size:12px}}
.wiki-graph svg { grid-area:2/2;width:100%;height:100%;min-height:0; touch-action:none; cursor:grab; border-radius:6px; background:color-mix(in srgb,var(--wiki-accent,#14578c) 6%,transparent) }
.wiki-graph line { stroke:currentColor; opacity:.86;stroke-width:.8;stroke-dasharray:5 3 }
.wiki-graph g { cursor:pointer; fill:var(--wiki-accent,#14578c) }
.wiki-graph g[aria-current] {fill:#ff8068}
.wiki-graph text {font:18px system-ui; fill:currentColor;stroke:var(--paper,Canvas);stroke-width:4;paint-order:stroke;pointer-events:none}
.wiki-graph svg > text {font-weight:700;stroke-width:6;stroke-linejoin:round}
.wiki-graph :is(.compact,g:hover,g:focus,g[aria-current]) text {display:none}
.wiki-graph g:is(:hover,:focus) circle {stroke:currentColor;stroke-width:4}
.wiki-graph .graph-tree.layout > nav details :is(summary,a[data-id],a.file-row span) {white-space:normal;overflow-wrap:anywhere;text-overflow:clip;height:auto;max-height:none}
.wiki-graph .graph-tree.layout {grid-area:2/1;display:block;min-width:0;min-height:0;margin:0;overflow:hidden}
.wiki-graph .graph-tree.layout[hidden],.wiki-graph .graph-list[hidden] {display:none}
.wiki-graph .graph-tree.layout > nav {display:block;position:static;width:100%;height:100%;min-height:0;max-height:none;overflow:auto;padding:10px;box-sizing:border-box;margin:0}
.wiki-graph ul {list-style:none;overflow:auto;padding:0;margin:0;grid-area:2/1;display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:5px}
.wiki-graph li {overflow-wrap:anywhere}
.wiki-graph .graph-list button {width:100%;text-align:left;overflow-wrap:anywhere;border:0;padding:5px 6px}
.wiki-graph .graph-list button[aria-pressed=true] {background:color-mix(in srgb,#ff8068 23%,transparent);box-shadow:inset 3px 0 #ff8068;font-weight:700;color:inherit}
.wiki-graph .camera button:disabled {opacity:.45;cursor:default}
.wiki-graph .graph-hint {margin-left:6px}
@media(max-width:1150px){.wiki-graph .graph-hint{display:none}}
@media(max-width:600px){header {flex-wrap:wrap}.wiki-graph {padding:17px 9px 9px}.wiki-graph .camera button{padding:5px 7px}}
`;
