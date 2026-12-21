export const graphStyle = `
header button[aria-controls="wiki-graph"],.wiki-graph :is(input,button) { padding:.42em .75em; border:1px solid currentColor; background:transparent; color:inherit; border-radius:6px; font:inherit; font-size:14px; cursor:pointer }
.wiki-graph { position:fixed; z-index:100; inset:10px; background:Canvas;color:CanvasText; background:var(--paper,Canvas); border:2px solid var(--edge,#719cca); box-shadow:0 8px 36px #0007; border-radius:12px; padding:24px 14px 14px; overflow:auto; font:15px/1.4 system-ui }
.wiki-graph:not([hidden]) { display:grid;grid-template-columns:clamp(100px,23%,300px) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr); gap:10px }
.wiki-graph[hidden],.wiki-graph [hidden],.wiki-graph[data-list] svg { display:none }
.wiki-graph .toolbar {grid-column:1/-1;display:grid;grid-template-columns:subgrid;align-items:center}
.wiki-graph .camera {display:flex; flex-wrap:wrap; gap:6px;align-items:center}
.wiki-graph input[type=search] {box-sizing:border-box;width:100%;min-width:0;cursor:text}
.wiki-graph[data-list] ul {grid-column:1/-1}
.wiki-graph button:hover {background:var(--wiki-accent,#14578c);color:var(--paper,white)}
.wiki-graph .camera span {font-size:13px;margin-left:auto;text-align:right;white-space:nowrap}
.wiki-graph .camera button:nth-of-type(3),.wiki-graph .camera button:last-of-type {margin-left:8px}
@media(max-width:600px){.wiki-graph .camera span{font-size:12px}}
.wiki-graph svg { grid-area:2/2;width:100%;height:100%;min-height:0; touch-action:none; cursor:grab; border-radius:6px; background:color-mix(in srgb,var(--wiki-accent,#14578c) 6%,transparent) }
.wiki-graph line { stroke:currentColor; opacity:.86;stroke-width:.8;stroke-dasharray:5 3 }
.wiki-graph g { cursor:pointer; fill:var(--wiki-accent,#14578c) }
.wiki-graph g[aria-current] {fill:#ff8068}
.wiki-graph text {font:18px system-ui; fill:currentColor;stroke:var(--paper,Canvas);stroke-width:4;paint-order:stroke;pointer-events:none}
.wiki-graph svg > text {font-weight:700;stroke-width:6;stroke-linejoin:round}
.wiki-graph :is(.compact,g:hover,g:focus,g[aria-current]) text {display:none}
.wiki-graph g:is(:hover,:focus) circle {stroke:currentColor;stroke-width:4}
.wiki-graph ul {list-style:none;overflow:auto;padding:0;margin:0;grid-area:2/1;display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:5px}
.wiki-graph li {overflow-wrap:anywhere}
.wiki-graph .graph-list button {width:100%;text-align:left;overflow-wrap:anywhere;border:0;padding:5px 6px}
.wiki-graph .graph-list button[aria-pressed=true] {background:color-mix(in srgb,#ff8068 23%,transparent);box-shadow:inset 3px 0 #ff8068;font-weight:700;color:inherit}
.wiki-graph .camera button:disabled {opacity:.45;cursor:default}
.wiki-graph .graph-hint {margin-left:6px}
@media(max-width:1150px){.wiki-graph .graph-hint{display:none}}
@media(max-width:600px){header {flex-wrap:wrap}.wiki-graph {padding:17px 9px 9px}.wiki-graph .camera button{padding:5px 7px}}
`;
