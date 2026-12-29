export const wikiCss = `
body > .layout > main.wide-view {max-width:none;flex:1 1 0%;min-width:0}
body > .layout > main.wide-view > * {max-inline-size:100%}
.wiki-graph .camera button[aria-pressed=true] {
 background:color-mix(in srgb,var(--wiki-accent,#14578c) 32%,transparent);
 border-color:var(--wiki-accent,#14578c);box-shadow:inset 0 -3px var(--wiki-accent,#14578c);color:inherit
}
.wiki-header .wiki-actions > button.wiki-width {cursor:pointer}
@media(min-width:62.01rem){
 body > header.wiki-header .wiki-actions {max-width:var(--title-cap);justify-content:flex-start}
}
@media(max-width:62rem){
 body > .layout > main.wide-view {flex:auto}
}
body > header.wiki-header {display:grid;grid-template-columns:minmax(0,1fr);padding-inline:0;padding-block:14px;gap:.45rem}
.wiki-header .wiki-actions {display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;justify-content:center;justify-self:start}
.wiki-header .wiki-actions > :is(button,a) {font:600 14px/1.4 system-ui;padding:.35rem .65rem;border:1px solid currentColor;border-radius:6px;color:inherit;background:transparent;text-decoration:none;margin:0}
body > header.wiki-header > a:first-child {justify-self:center;max-width:95%;font-size:1.175rem;text-align:center}
@media(min-width:62.01rem){
 body > header.wiki-header > input[type=search] {grid-area:2/1;width:calc(var(--tree-width) - 16px);margin-left:calc(var(--tree-left) + 8px);min-width:0}
 .wiki-header .wiki-actions {grid-area:2/1;margin-left:var(--actions-left);width:max-content}
 body > header.wiki-header > a:first-child {grid-area:2/1;justify-self:start;margin-left:var(--page-center);transform:translateX(-50%);max-width:var(--title-width)}
 body > header.wiki-header.title-above > a:first-child {grid-row:1;max-width:min(45%,var(--title-cap,45%))}
 body > header.wiki-header:not(.title-above) {row-gap:0}
}
@media(max-width:62rem){
 .wiki-header .wiki-actions {justify-self:center}
 body > header.wiki-header > input[type=search] {order:1;width:100%;min-width:0}
 body > header.wiki-header {padding:12px}
 .wiki-header .wiki-actions > :is(button,a) {padding:.3rem .45rem;font-size:13px}
}
@media print { .wiki-header .wiki-actions {display:none} }

.page-tabs { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem;grid-column:1/-1 }
.page-tabs button {font:600 14px/1.4 system-ui;padding:.35rem .65rem;border:1px solid currentColor;border-radius:6px;color:inherit;background:transparent;cursor:pointer}
.page-tabs button:is([aria-pressed=true],:hover) {background:color-mix(in srgb,currentColor 15%,transparent)}
@media(min-width:62.01rem) {
 .wiki-header .page-tabs {grid-area:2/1;justify-self:start;margin-left:calc(var(--tools-left) + 8px);width:calc(var(--tree-width) - 16px)}
 body:has(> .layout) {padding-inline:16px}
 body > .layout {--rail-width:min(24%,21rem);gap:clamp(10px,1.5vw,30px)}
 body > .layout > nav,body > .layout > #page-panel {flex:0 0 var(--rail-width);min-width:0;padding:12px 10px;align-self:flex-start;position:sticky;top:calc(var(--wiki-bar,5rem) + var(--nav-gap,0px));height:calc(100dvh - var(--wiki-bar,5rem) - 2 * var(--nav-gap,0px));max-height:none}
 .layout > #page-panel {background:#f6f9fc;border-left:1px solid #d9e1e8}
}
@media print { .page-tabs {display:none} }
.layout > main > blockquote.callout {width:100%;margin-inline:auto;margin-block:.4rem;padding:.7em 1em}
.layout > main > blockquote.callout > :first-child {margin-top:0}
.layout > main > blockquote.callout > :last-child {margin-bottom:0}
main > video, main video.note-video { display:block;aspect-ratio:auto 16 / 9;object-fit:contain;background:#000;height:auto }
main > .files-help {font-size:.9em;opacity:.8;margin-top:-.4rem}
#page-panel { position:sticky; top:calc(var(--wiki-bar,5rem) + 1rem); align-self:flex-start; flex:0 0 min(23%,19rem); min-width:0; max-height:calc(100dvh - var(--wiki-bar,5rem) - 2rem); display:flex; flex-direction:column; gap:.75rem; padding:.5rem }
.page-controls,#page-results {min-width:0;padding:0}
.page-controls { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem }
#page-panel :is(button,input) {color:inherit;font:inherit;background:transparent;border:1px solid currentColor;border-radius:5px;min-width:0;padding:.35rem;cursor:pointer}
#page-panel input {grid-column:1/-1;width:100%;cursor:text}
#page-panel :is([aria-pressed=true],[aria-current],button:hover) {background:color-mix(in srgb,currentColor 14%,transparent);font-weight:600}
#page-results .outline-row {display:flex;align-items:start}
#page-results .outline-row button {min-width:0;overflow-wrap:anywhere}
#page-results .outline-row .outline-toggle {flex:0 0 1.5rem;text-align:center}
#page-results a {color:inherit;text-decoration:underline}
#page-results {overflow:auto;overflow-wrap:anywhere;font-size:.93em}
#page-results :is(a,button,strong) {display:block;text-align:left;width:100%;padding:.35rem;border:none}
main :is(h1,h2,h3,h4,h5,h6) {scroll-margin-top:calc(var(--wiki-bar,5rem) + 1rem)}
@media(max-width:62rem){body > .layout:has(#page-panel){gap:.5rem;display:flex;flex-direction:column}body > .layout:has(#page-panel)>nav:not(.quick-results){position:static}body > .layout:has(#page-panel)>nav{flex:none;width:100%;max-height:22vh}#page-panel{position:static;flex:none;width:100%;max-height:34vh}body > .layout:has(#page-panel)>main{order:2}}
@media print {#page-panel{display:none}}

.wiki-storage > div {overflow-x:auto}
.wiki-storage table {width:100%;font-variant-numeric:tabular-nums;font-size:.9em}
.wiki-storage :is(th,td):not(:first-child) {text-align:right;white-space:nowrap}
.wiki-storage td:first-child {overflow-wrap:anywhere}
:root { color-scheme: light; font: 16px/1.6 system-ui, sans-serif; color: #192f46; background: #fff }
* { box-sizing: border-box }
body { margin: 0 }
a { color: #075fa7; text-underline-offset: .18em }
a:hover { color: #984409 }
:focus-visible { outline: 3px solid #e78e18; outline-offset: 2px }
main [id] { scroll-margin-top:calc(var(--wiki-bar, 5rem) + .75rem) }
header { position:sticky; top:0; z-index:20; display:flex; align-items:center; justify-content:flex-start; flex-wrap:wrap; gap:.55rem; padding:.7rem clamp(12px,2vw,28px); background: #123353; border-bottom: 4px solid #23a1ad; color: #d1e5f6 }
header > a:first-child { min-width:0; max-width:min(24vw,20rem); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; color: inherit; font-size: 1.4rem; text-decoration: none; font-weight: 600; overflow-wrap: anywhere }
.layout { display: flex; max-width: none; margin: auto }
.layout > nav { flex: 0 0 min(28%, 20rem); padding: 2rem 1.4rem; border-right: 1px solid #d9e1e8; background: #f6f9fc; min-height: calc(100vh - 4rem) }
nav { overflow-wrap: anywhere }
nav ul { list-style: none; margin: .3rem 0; padding: 0 }
nav ul ul { border-left: 1px solid #d5dfe8; padding-left: .7rem; margin-left: .4rem }
nav a, summary { display: block; padding: .25rem .45rem; text-decoration: none }
summary { display: list-item; cursor: pointer; font-weight: 600 }
nav a:hover, summary:hover { background: #eaf2fa }
nav a[aria-current] { color: #123353; background: #dcecf9; border-left: 3px solid #075fa7; font-weight: 600 }
main { margin: 0 auto; padding: 2rem min(3vw,2rem) 5rem; padding-inline-end:max(.5rem,calc(min(3vw,2rem) - var(--wiki-scrollbar,0px))); width: 100%; min-width: 0; max-width: calc(700px + 4rem); overflow-wrap: anywhere }
h1, h2, h3 { line-height: 1.25; font-weight: 650; scroll-margin-top: 1rem }
main > h1:first-child { margin-top: 0; padding-bottom: .65rem; border-bottom: 1px solid #d9e1e8 }
main > nav { font-size: 1.05rem }
pre, code { font: .94em/1.55 Consolas, monospace; background: #f0f4f8 }
pre { padding: 1rem; overflow: auto; border-left: 3px solid #5b879e }
img { max-width: 100%; height: auto }
table { border-collapse: collapse; display: block; overflow: auto }
th, td { text-align: left; border: 1px solid #d9e1e8; padding: .4rem .85rem }
th { background: #eaf2fa }
nav a.file-row { display:flex; align-items:center; gap:.5em; min-width:0 }
nav a.file-row span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
nav a.file-row small { margin-inline-start:auto; font-size:.72em; opacity:.8; max-width:45%; overflow:hidden; text-overflow:ellipsis }
main video, main audio { width:100%; max-height:75vh }
.note-table { max-width:100%; min-width:0; overflow-x:auto }
.note-table > table { display:table; max-width:none; width:auto; overflow:visible; table-layout:auto }
.note-table :is(th, td) { vertical-align:top }
.note-table :is(th, td):empty::before { content:"\\200B" }
.note-table th, .note-table th * { white-space:normal; overflow-wrap:normal; word-break:normal }
.note-table td { overflow-wrap:anywhere }
.note-table td img { max-width:min(100%, 60vw); height:auto }
.note-table:focus-visible { outline-offset:-2px }
@media print {
 .note-table { overflow:visible }
 .note-table > table { width:auto; table-layout:auto }
 .note-table th, .note-table th *, .note-table td, .note-table td * { white-space:normal; overflow-wrap:anywhere }
 .note-table tr { break-inside:avoid }
}
.share-path {white-space:pre-wrap;overflow-wrap:anywhere}
.copy-path {padding:.3em .65em;color:inherit;background:transparent;border:1px solid currentColor;border-radius:6px;cursor:pointer}
.missing { color: inherit }
main :is(h1,h2,h3,h4,h5,h6) a, main .properties a { font:inherit; letter-spacing:inherit }
main .note-cover { display:block; width:100%; height:auto; margin-block:1rem }
main .properties dd {min-width:0;overflow-wrap:anywhere}
section { margin-top: 3rem; border-top: 1px solid #d9e1e8 }
@media (max-width: 42rem) {
 .layout { display: block }
 .layout > nav { min-height: 0; max-height: 12rem; overflow: auto; padding: .8rem 5% }
 header { flex-wrap: wrap; gap: .5rem }
}
body > header input[type=search] { flex:0 1 18rem; min-width:8rem; border:1px solid currentColor; border-radius:6px; padding:.48rem .7rem; margin:0; font:inherit; line-height:1.25 }
@media(max-width:48rem){
 body > header {gap:.4rem;padding:.55rem .75rem}
 body > header input[type=search] {order:1;flex:1 0 100%;width:100%;min-width:0}
 body > header > a:first-child {font-size:1rem;flex:0 1 auto;max-width:max(3rem,calc(100% - 15rem))}
}
@media print { body > header {position:static} body > header :is(input,button,.vs-link){display:none} }
nav input { width: 100%; border: 1px solid currentColor; border-radius: .4rem; padding: .6rem; margin-bottom: .8rem }
nav small { display: block }
nav button { margin: .35rem .3rem .35rem 0; border: 1px solid currentColor; border-radius: .4rem; cursor: pointer }
body > .layout > nav details.before-root-files[open] {
 padding-block-end:.55rem;
 margin-block-end:.55rem;
 border-block-end:1px solid color-mix(in srgb,currentColor 40%,transparent);
}
nav details details, nav details a { margin-inline-start: .75rem }
@media(min-width:42.01rem){
 body .layout > nav { align-self:flex-start; min-height:0; height:calc(100dvh - var(--wiki-bar,5rem) - var(--nav-gap,0px) * 2); max-height:none; overflow:auto; position:sticky; top:calc(var(--wiki-bar,5rem) + var(--nav-gap,0px)) }
}
@media(max-width:62rem){
 body .layout > nav:has(> div:last-child[hidden]) {height:var(--tree-height,32dvh)}
 body .layout > nav.quick-results {position:sticky;top:var(--wiki-bar,5rem);z-index:10;overflow:auto}
}
@media(max-width:42rem) { .layout > nav { position: static; min-height: 0; max-height: 35vh } }
.layout > main > ul:not(:has(> .task-list-item)), main li > ul:not(:has(> .task-list-item)) {padding-inline-start:1.5em}
.layout > main > ul li:not(.task-list-item) {line-height:1.7}
.layout > main > ul li:not(.task-list-item)::marker {color:color-mix(in srgb,currentColor 45%,transparent);font-size:.85em}
.layout > main > :is(h1,h2,h3,h4,h5,h6):has(+ ul) {margin-bottom:0}
.layout > main > :is(h1,h2,h3,h4,h5,h6) + ul:not(:has(> .task-list-item)) {margin-top:0}
main ul:has(> .task-list-item) {padding-inline-start:2em}
main ul > li.task-list-item {list-style:disc outside;line-height:1.8}
main .task-list-item::marker {color:currentColor;color:color-mix(in srgb,currentColor 45%,transparent)}
main .task-list-item input { font:inherit;width:1em;height:1em;vertical-align:middle;margin:0 .25em 0 0; accent-color: var(--wiki-accent); opacity: 1 }
main .tag { font-size: .9em; padding: .1em .45em; background: var(--wiki-hover); border-radius: 1em }
main blockquote.callout, .note-embed { display: block; margin: 1em 0; padding: .85em 1em; border-inline-start: 3px solid var(--wiki-accent); background: var(--wiki-hover); border-radius: .35em }
.callout-title { display: block }
.note-embed { max-height: 24em; overflow: auto }
main math { font-family: "Cambria Math", "STIX Two Math", math; font-size: 1.12em }
main .katex:has(math[display=block]) { display: block; overflow-x: auto; padding: .3em 0; margin: 1em 0 }
.mermaid { margin: 1em auto; text-align: center; overflow: auto }
.mermaid svg { max-width: 100%; height: auto; fill: none; stroke: currentColor }
.mermaid text, .mermaid marker { font: 14px system-ui; stroke: none; fill: currentColor }
.mermaid rect, .mermaid polygon, .mermaid circle { stroke: var(--wiki-accent); fill: var(--wiki-hover) }
.mermaid path { stroke-width: 1.5 }
.token.keyword, .token.number, .token.string { color: var(--wiki-accent) }
.media-links { display: flex; flex-wrap: wrap; gap: .5rem 1rem; justify-content: flex-start }
.image-download { display: block; font-size: .9em }
.pdf-pages { display: block; position: relative; max-height: 68vh; overflow: auto; background: var(--wiki-hover); margin-block: .5rem; padding: .6rem }
main .pdf-pages img { display: block; width: 100%; height: auto; margin: 0 auto .75rem; box-shadow: 0 1px 4px #0004 }
body:has(> .layout) { display:flex;flex-direction:column;min-height:100dvh }
body > .layout { flex:1;width:100%;margin-block:0 }
body > .layout > nav { min-height:0 }
body > .layout > main:has(> footer) { display:flex;flex-direction:column;align-self:stretch;padding-bottom:1.25rem }
@media screen and (min-width:62.01rem) and (min-height:24rem) {
 body:has(> header.wiki-header + .layout > nav) {height:100dvh}
 body > header.wiki-header {flex:none}
 body > header.wiki-header + .layout:has(> nav) {min-height:0;margin-block:0}
 body > header.wiki-header + .layout:has(> nav) > :is(nav,main,#page-panel) {
  position:static;align-self:stretch;height:auto;min-height:0;max-height:none;
 }
 body > header.wiki-header + .layout:has(> nav) > main {overflow:auto;scrollbar-gutter:stable}
 body > header.wiki-header + .layout:has(> nav) > main :is([id],h1,h2,h3,h4,h5,h6) {scroll-margin-top:1rem}
 body > header.wiki-header + .layout:has(> nav) > main > * {flex-shrink:0}
}
.layout > main > footer { width:100%;margin-top:auto }
.layout > main > :has(+ footer) { margin-bottom:2rem }
@media(max-width:42rem) { body > .layout {display:flex;flex-direction:column} body > .layout > nav {flex:none} body > .layout > main {flex:1} }
main footer { padding-top: 1rem; border-top: 1px solid currentColor; font-size: .85rem }
main footer a { color: inherit; text-decoration: none }
main footer a:hover { text-decoration: underline }
main .properties { font-size: .9em; margin-block: .8rem 1.4rem }
main .properties summary { width: fit-content; opacity: .8; font-weight: 500 }
main .properties dl { display: grid; grid-template-columns: minmax(6em, 30%) 1fr; gap: .5rem 1rem; margin: .5rem }
main .properties dt { font-weight: 600 }
main .properties dd { margin: 0; white-space: pre-wrap }
main .linked-notes td:nth-child(n+2) { white-space: nowrap }
.wa-overview,.wa-guide,.wa-panel {--wa:var(--wiki-accent,#075fa7);--rule:color-mix(in srgb,currentColor 20%,transparent);font-variant-numeric:tabular-nums}
.wa-guide,.wa-panel .wiki-storage {margin-top:0;border-top:0}
@media(max-width:42rem){body > .layout:has(.wa-overview) > nav {align-self:stretch;width:100%}}
.wa-overview {margin-top:0;padding:clamp(16px,3vw,28px);border:1px solid var(--rule);border-radius:12px;background:transparent;position:relative;overflow:hidden}
.wa-top,.wa-actions {display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:.9em}
.wa-top {justify-content:flex-start;gap:1rem;margin-bottom:.6rem}.wa-top a {white-space:nowrap}
.wa-top a {font-weight:600;text-underline-offset:4px}
main .wa-overview h2 {font-size:clamp(1.7rem,4vw,2.4rem);line-height:1.17;letter-spacing:-.035em;margin:0;padding:0;border:0;color:inherit}
.wa-date,.wa-meta {font-size:.87em;opacity:.85}
.wa-counts {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:1.3rem 0;padding:1rem 0;border-block:1px solid var(--rule);font-size:.88em;line-height:1.4}
.wa-counts div+div {border-left:1px solid var(--rule);padding-left:clamp(8px,2vw,24px)}
.wa-counts strong {display:block;font-size:1.65em;color:inherit;line-height:1.2;margin-bottom:.2em}
main .wa-actions a {display:inline-block;border:1px solid var(--rule);padding:.5em 1em;border-radius:8px;text-decoration:none;font-weight:600;color:inherit}
main .wa-actions a:first-child {background:var(--wa);color:var(--paper,white)}
main .wa-actions a:hover {outline:2px solid var(--wa);outline-offset:2px}
main .wa-guide h2 {font-size:1.15em;margin:1.5em 0 .4em}
main .wa-guide p {margin:.55em 0}
main .wa-guide {padding-bottom:1.2em}
main .wa-panel,main .wa-panel details {
	--pad:clamp(14px,2vw,20px);
	padding:0 var(--pad);margin-block:0 10px;border:1px solid var(--rule);
	border-radius:12px;overflow:hidden;background:transparent;box-shadow:none
}
main .wa-panel details {--pad:14px;margin-block:8px;font-size:.94rem}
main .wa-panel summary {
	display:block;list-style:none;cursor:pointer;color:inherit;font-weight:600;
	margin:0 calc(-1 * var(--pad));padding:14px var(--pad);background:transparent;
	border:0;box-shadow:none;line-height:1.45
}
main .wa-panel summary::-webkit-details-marker {display:none}
main .wa-panel summary::marker {content:""}
main .wa-panel summary::before,main .wa-panel summary::after {content:none}
main .wa-panel summary:hover,main .wa-panel summary:focus-visible {background:color-mix(in srgb,var(--wa) 9%,transparent);outline-offset:-3px}
main .wa-panel[open]>summary,main .wa-panel details[open]>summary {border-bottom:1px solid var(--rule);margin-bottom:12px}
main .wa-panel :is(.vault-profile,.wiki-storage) {margin:0 0 18px;padding:0;background:transparent;border:0}
main .wa-panel :is(h2,h3) {font-size:1.06rem;line-height:1.4;letter-spacing:normal;color:inherit;border:0;padding:0;margin:1.35rem 0 .55rem}
main .wa-panel :is(p,li) {font-size:.94rem;line-height:1.55}
main .wa-panel ul {list-style:disc outside;margin:1rem 0;padding:0;padding-inline-start:1.35rem}
main .wa-panel ul > li {margin:0;padding:0;text-indent:0;overflow-wrap:anywhere}
main .wa-panel :is(.vp-hero,.vp-colors>div,pre) {background:transparent;box-shadow:none;border:1px solid var(--rule);border-radius:10px;color:inherit}
main .wa-panel .vp-item pre {padding:12px}
main .wa-panel .vp-line {padding-inline:0}
main .wa-panel .vp-hero strong {color:inherit;font-size:1.1rem}
main .wa-panel button:hover {background:color-mix(in srgb,var(--wa) 9%,transparent)}
main .wa-panel:last-of-type {margin-bottom:2rem}
@media(max-width:520px){.wa-counts {font-size:.78em;grid-template-columns:.7fr 1fr 1fr}.wa-actions a {flex:1 1 auto;text-align:center}.wa-overview .wa-actions a {padding:.5em}.wa-top {font-size:.82em}}
`;
