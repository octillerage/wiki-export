import { wikiCss } from './styles.ts';
import { captureTheme } from './theme.ts';

export const appearances = {vault:'Current vault', light:'Wiki Light', dark:'Wiki Dark'};
export type Appearance = keyof typeof appearances;

const tableStyle = `
.note-table :is(th, td) {
	padding: 4px 8px;
	line-height: 1.4;
}
.note-table th { font-weight: 600; }
`;

export const wikiLight = `:root {
	color-scheme: light;
	--wiki-accent: #075fa7;
	--wiki-hover: #eaf2fa;
	--paper: #fff;
	--edge: #d9e1e8;
	color: #192f46;
	background: var(--paper);
}
header {
	color: #d1e5f6;
	background: #123353;
	border-bottom: 4px solid #23a1ad;
}
header input[type=search] {
	background: white;
	color: #192f46;
}
.layout > nav, .layout > #page-panel {
	background: #f6f9fc;
	border-color: var(--edge);
}
a { color: var(--wiki-accent); }
nav a[aria-current] {
	color: #123353;
	background: #dcecf9;
	border-left: 3px solid var(--wiki-accent);
}
th { background: var(--wiki-hover); }
` + tableStyle;
const dark = `
:root {color-scheme:dark;--wiki-accent:#af96ff;--wiki-hover:#39334c;--paper:#1e1e1e;--edge:#383838;color:#dadada;background:var(--paper)}
body,main {background:var(--paper);color:#dadada}
header,.layout > nav,.layout > #page-panel {background:#252525;color:#e6e6e6;border-color:var(--edge)}
header input[type=search],#page-filter {background:#1e1e1e;color:#e6e6e6;border-color:#666}
main > h1:first-child,section,th,td,nav ul ul {border-color:var(--edge)}
main :is(h1,h2,h3,h4,h5,h6) {color:#e6e6e6}
a {color:var(--wiki-accent)}
a:hover {color:#d1c2ff}
nav a,summary {color:#dadada}
nav a:hover,summary:hover,nav a[aria-current] {background:var(--wiki-hover);color:#eee;border-color:var(--wiki-accent)}
pre,code,th {background:#303030;color:#e6e6e6}
`;

export function appearanceCss(choice:Appearance, doc:Document, images?:ReadonlyMap<string,string>) {
	if (choice==='vault') return captureTheme(doc,images);
	return choice==='dark' ? dark + tableStyle : wikiLight;
}

// Static miniature, isolated from the settings window and the vault.
export function sampleHtml(css:string) {
	return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>${wikiCss}${css.replace(/</g,'\\3c ')}
html body {display:block;min-height:0;padding:0 10px 10px;font-size:14px}
body > header {padding:12px;gap:12px;display:flex;align-items:center}
header strong {margin-right:auto}
header span {border:1px solid currentColor;border-radius:5px;padding:2px 7px;font-size:12px}
body > .layout {display:flex;gap:10px;align-items:stretch;margin:0}
body > .layout > nav,body > .layout > main {position:static;min-height:0;max-height:none;height:auto;padding:12px;overflow:visible}
body > .layout > nav {flex:0 0 32%;font-size:13px}
body > .layout > main {flex:1;margin-inline:0}
main h1:first-child {font-size:1.4rem}
main h2 {font-size:1.1rem}
main p {margin:.7em 0}
</style></head><body><header><strong>Coastal Atlas</strong><span>Home</span><span>Graph</span></header>
<div class="layout"><nav><details><summary>Birds</summary></details><details><summary>Habitats</summary></details><details><summary>Routes</summary></details>
<a aria-current="page">Coastal field guide</a><a>Survey log</a><a>Reading list</a></nav>
<main><h1>Coastal field guide</h1><p>Explore the shoreline from the high dunes to the water’s edge.</p>
<h2>Walks by the water</h2><p><a href="#beach">North beach</a> · 2.4 km</p>
<p id="beach">Follow the dune trail to the headland. Look for sea stars in the tide pools.</p></main></div></body></html>`;
}
