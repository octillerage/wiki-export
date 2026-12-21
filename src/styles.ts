export const wikiCss = `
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
`;
