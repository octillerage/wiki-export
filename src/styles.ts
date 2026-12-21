export const wikiCss = `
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
header { display: flex; align-items: baseline; gap: 1.2rem; padding: 1.3rem 4% .85rem; background: #123353; border-bottom: 4px solid #23a1ad; color: #d1e5f6 }
header > a:first-child { color: inherit; font-size: 1.4rem; text-decoration: none; font-weight: 600; overflow-wrap: anywhere }
.layout { display: flex; max-width: 90rem; margin: auto }
.layout > nav { flex: 0 0 min(28%, 20rem); padding: 2rem 1.4rem; border-right: 1px solid #d9e1e8; background: #f6f9fc; min-height: calc(100vh - 4rem) }
nav { overflow-wrap: anywhere }
nav ul { list-style: none; margin: .3rem 0; padding: 0 }
nav ul ul { border-left: 1px solid #d5dfe8; padding-left: .7rem; margin-left: .4rem }
nav a, summary { display: block; padding: .25rem .45rem; text-decoration: none }
summary { display: list-item; cursor: pointer; font-weight: 600 }
nav a:hover, summary:hover { background: #eaf2fa }
nav a[aria-current] { color: #123353; background: #dcecf9; border-left: 3px solid #075fa7; font-weight: 600 }
main { margin: 0 auto; padding: 2rem 5% 5rem; width: 100%; min-width: 0; max-width: 62rem; overflow-wrap: anywhere }
h1, h2, h3 { line-height: 1.25; font-weight: 650; scroll-margin-top: 1rem }
main > h1:first-child { margin-top: 0; padding-bottom: .65rem; border-bottom: 1px solid #d9e1e8 }
main > nav { font-size: 1.05rem }
pre, code { font: .94em/1.55 Consolas, monospace; background: #f0f4f8 }
pre { padding: 1rem; overflow: auto; border-left: 3px solid #5b879e }
img { max-width: 100%; height: auto }
table { border-collapse: collapse; display: block; overflow: auto }
th, td { text-align: left; border: 1px solid #d9e1e8; padding: .4rem .85rem }
th { background: #eaf2fa }
.missing { color: #875016; border-bottom: 1px dotted }
section { margin-top: 3rem; border-top: 1px solid #d9e1e8 }
@media (max-width: 42rem) {
 .layout { display: block }
 .layout > nav { min-height: 0; max-height: 12rem; overflow: auto; padding: .8rem 5% }
 header { flex-wrap: wrap; gap: .5rem }
}
nav input { width: 100%; border: 1px solid currentColor; border-radius: .4rem; padding: .6rem; margin-bottom: .8rem }
nav small { display: block }
nav button { margin: .35rem .3rem .35rem 0; border: 1px solid currentColor; border-radius: .4rem; cursor: pointer }
nav details details, nav details a { margin-inline-start: .75rem }
.layout > nav { max-height: 100vh; overflow: auto; position: sticky; top: 0 }
@media(max-width:42rem) { .layout > nav { position: static; min-height: 0; max-height: 35vh } }
main .task-list-item { list-style: none }
main .task-list-item input { margin-inline-start: -1.3em; accent-color: var(--wiki-accent); opacity: 1 }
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
.media-links { display: flex; flex-wrap: wrap; gap: .5rem 1rem; justify-content: space-between }
.image-download { display: block; font-size: .9em }
.pdf-pages { display: block; position: relative; max-height: 68vh; overflow: auto; background: var(--wiki-hover); margin-block: .5rem; padding: .6rem }
main .pdf-pages img { display: block; width: 100%; height: auto; margin: 0 auto .75rem; box-shadow: 0 1px 4px #0004 }
body:has(> .layout) { display:flex;flex-direction:column;min-height:100dvh }
body > .layout { flex:1;width:100%;margin-block:0 }
body > .layout > nav { min-height:0 }
body > .layout > main:has(> footer) { display:flex;flex-direction:column;align-self:stretch;padding-bottom:1.25rem }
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
.wa-top {justify-content:space-between;margin-bottom:.6rem}.wa-top a {white-space:nowrap}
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
