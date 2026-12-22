export const searchStyle = `
header .vs-link { margin:0;cursor:pointer;background:transparent; color:inherit; font:600 14px/1.4 system-ui; border:1px solid currentColor; padding:.3rem .75rem; border-radius:6px; text-decoration:none }
header .vs-link:hover { text-decoration:underline }
body:has(#vault-search) .layout { display:block;max-width:1280px;margin:0 auto }
.layout > main:has(#vault-search) { padding:clamp(14px,3vw,42px);max-width:none;width:100% }
.layout > main:has(#vault-search) > * { max-inline-size:none }
#vault-search { --ink:var(--wiki-accent,#15558e);--line:color-mix(in srgb,currentColor 23%,transparent);--tint:color-mix(in srgb,var(--ink) 12%,transparent); font:16px/1.5 system-ui,sans-serif; color:inherit; }
#vault-search form,.vs-options { display:flex;align-items:stretch;gap:8px }
#vault-search form { margin:1em 0 1.5em }
#vault-search :is(button,select,input) { font:inherit; color:inherit; border:1px solid var(--line); background:transparent; padding:.45em .8em; border-radius:6px; cursor:pointer; text-align:left }
#vault-search :is(button,select) { font-size:14px }
#vault-search input { min-width:0; flex:1; cursor:text; font-size:18px; border-color:var(--ink); padding:.7em 1em; background:var(--tint) }
#vault-search button[type=submit] { font-weight:650; font-size:16px; background:var(--ink); color:var(--paper,#fff); padding-inline:1.5em }
#vault-search :is(button,select):hover { border-color:var(--ink);text-decoration:underline }
#vault-search :focus-visible { outline:2px solid var(--ink); outline-offset:2px }
.vs-options { align-items:center; flex-wrap:wrap; padding-block:14px; border-top:1px solid var(--line); border-bottom:1px solid var(--line) }
.vs-options strong { margin-right:0; font-size:15px; padding-inline:8px }
#vault-search .vs-active button { padding:.3em .65em; margin:12px 6px 0 0; color:var(--ink); background:var(--tint); overflow-wrap:anywhere }
.vs-grid { display:grid;grid-template-columns:260px minmax(0,1fr);gap:clamp(20px,3vw,48px);align-items:start;margin-top:22px }
.vs-grid.vs-wide { grid-template-columns:minmax(0,1fr) }
#vs-filters { border:1px solid var(--line);border-radius:10px;padding:14px;position:sticky;top:calc(var(--wiki-bar,5rem) + 14px);max-height:calc(100dvh - var(--wiki-bar,5rem) - 28px);overflow:auto }
#vault-search #vs-filters h2 { margin:18px 0 6px;padding:14px 6px 4px;font:650 15px/1.3 system-ui;color:inherit;border-top:1px solid var(--line) }
#vault-search #vs-filters h2:first-child { margin-top:0;padding-top:2px;border:0 }
#vault-search #vs-filters button { width:100%;display:flex;justify-content:space-between;align-items:baseline;gap:6px;overflow-wrap:anywhere;border-color:transparent;padding:.38em .5em; }
#vault-search button[aria-pressed=true] { color:var(--ink);background:var(--tint);font-weight:650 }
#vs-filters span { font-size:12px;font-variant-numeric:tabular-nums;opacity:.85 }
#vault-search #vs-filters .vs-reset { margin-top:16px;color:var(--ink);border-color:var(--line);justify-content:center }
.vs-scroll {max-height:240px;overflow:auto}
#vault-search article { padding:20px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere }
#vault-search article:first-child { padding-top:0 }
#vault-search .vs-path { font-size:13px; color:inherit }
#vault-search .vs-path button { padding:0 3px;border:none;font-size:13px }
#vault-search article h2 { font:650 21px/1.35 system-ui; margin:6px 0; padding:0;letter-spacing:-.015em }
#vault-search article h2 a { color:var(--ink);font:inherit;text-decoration:none }
#vault-search article h2 a:hover { text-decoration:underline }
#vault-search article p { margin:0; font-size:16px;line-height:1.55;color:inherit;background:none; padding:0; }
#vault-search mark { background:color-mix(in srgb,#f4bf40 28%,transparent);color:inherit;border-radius:3px;font-weight:700 }
#vault-search .vs-tag { margin:9px 6px 0 0;padding:2px 8px;font-size:13px;color:var(--ink);border-radius:12px }
#vault-search .vs-more { margin-top:1em }
@media(max-width:700px){
 .vs-grid{grid-template-columns:minmax(0,1fr)}
 #vs-filters{position:static;max-height:55vh}
 #vault-search button[type=submit]{padding-inline:.6em}
 #vault-search input{font-size:16px;padding:.6em}
 .vs-options{gap:6px}
 #vault-search .vs-options :is(select,button){font-size:13px;padding:.5em}
 .vs-options strong{padding:0;font-size:13px}
}
`;
