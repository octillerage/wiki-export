import { graphEdges } from './graph.ts';
import { readerTemplates } from './templates.ts';
import { searchMarkup } from './search.ts';
import { vaultDetails } from './profile-page.ts';
import { findHome, type ExportInfo } from './home.ts';
import { escapeHtml, headingId, pdfPages, renderArticle, type Snapshot, type RichContent } from './markdown.ts';
import { attachmentPage, outputPath, relativeHref } from './paths.ts';

const policy = "default-src 'none'; style-src 'self' file:; img-src 'self' file:; media-src 'self' file:; font-src 'self' file:; script-src 'none'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

export function renderDocument(title: string, articleHtml: string, navigation = '', from = 'index.html', nonce = '', vault = title, notePath = ''): string {
	const aside = notePath && nonce ? `<aside id="page-panel" data-note="${escapeHtml(notePath.slice(0,-3))}" aria-label="Page tools">
<div class="page-controls"><button id="page-contents" aria-pressed="true">Contents</button><button id="page-links" aria-pressed="false">Links</button><input id="page-filter" type="search" placeholder="Search this page..." aria-label="Search this page"></div>
<div id="page-results"></div></aside>` : '';
	const safe = escapeHtml(title);
	const csp = nonce ? policy.replace("script-src 'none'", "frame-src 'self' file:; script-src 'nonce-" + nonce + "'") : policy;
	const home = nonce ? 'Open Wiki.html' : 'index.html';
	const script = nonce ? `<script defer nonce="${nonce}" src="${relativeHref(from, from === 'Search.html' ? 'search.js' : 'reader.js')}"></script>` : '';
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="x-dns-prefetch-control" content="off">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe}</title>
<link rel="stylesheet" href="${relativeHref(from, 'wiki.css')}">
${script}</head>
<body>
${nonce ? readerTemplates : ''}
<header><a href="${relativeHref(from, home)}">${escapeHtml(vault)}</a></header>
<div class="layout">${navigation}<main><h1 id="${escapeHtml(headingId(title))}">${safe}</h1>${articleHtml}${nonce ? `<footer><a href="${relativeHref(from, 'About.html')}">About this wiki</a> · <a href="${relativeHref(from, 'Files.html')}">Files</a></footer>` : ''}</main>${aside}</div>
${nonce && from !== 'Search.html' ? '<iframe hidden id="wiki-save" title="Save attachment" sandbox="allow-scripts"></iframe>' : ''}
</body>
</html>`;
}

function title(path: string) {
	return path.slice(path.lastIndexOf('/') + 1, -3);
}

function noteLink(from: string, path: string, label = title(path)) {
	const to = outputPath(path);
	const current = to === from ? ' aria-current="page"' : '';
	return `<a href="${escapeHtml(relativeHref(from, to))}"${current}>${escapeHtml(label)}</a>`;
}

type Folder = { folders: Map<string, Folder>; notes: string[] };

function folder(): Folder {
	return { folders: new Map(), notes: [] };
}

function treeOf(notes: Snapshot['notes']) {
	const root = folder();
	for (const { path } of notes) {
		let node = root;
		for (const part of path.split('/').slice(0, -1)) {
			const child = node.folders.get(part) ?? folder();
			node.folders.set(part, child);
			node = child;
		}
		node.notes.push(path);
	}
	return root;
}

function treeHtml(node: Folder, from: string, prefix = ''): string {
	const items = node.notes.map(path => '<li>' + noteLink(from, path) + '</li>');
	for (const [name, child] of node.folders) {
		const path = prefix + name + '/';
		const open = from === 'index.html' || from.startsWith('pages/' + path);
		items.push('<li><details' + (open ? ' open' : '') + '><summary>' + escapeHtml(name) +
			'</summary>' + treeHtml(child, from, path) + '</details></li>');
	}
	return '<ul>' + items.join('') + '</ul>';
}

function about(name:string, snapshot:Snapshot, info?: ExportInfo, profile?: RichContent['profile'], skipped:RichContent['onlineMedia']=[]) {

	const list = (items: ExportInfo['core']) => items.length ? '<ul>' + items.map(item => {
		const version = item.version ? ' ' + escapeHtml(item.version) : '';
		const state = item.enabled === undefined ? '' : item.enabled ? ' · Enabled' : ' · Disabled';
		return '<li>' + escapeHtml(item.name) + version + state + '</li>';
	}).join('') + '</ul>' : '<p>No plugin information available.</p>';
	const e=escapeHtml;
	const version=info ? e(info.exporter)+' '+e(info.version) : 'Wiki Export';
	const date=info ? `<div class="wa-date">Exported <time datetime="${e(info.exportedAt)}">${e(info.exportedLocal)}</time></div>` : '';
	const links=graphEdges(snapshot.notes,snapshot.backlinks).length;
	const settings=profile?vaultDetails(profile):info?'<h2>Community plugins</h2>'+list(info.community):'';
	const tools=info?'<details class="wa-panel"><summary>Core plugins · '+info.core.length+'</summary>'+list(info.core)+'</details>':'';
	return `<section class="wa-overview">
<div class="wa-top"><h2>${e(name)}</h2><a href="https://github.com/octillerage/wiki-export" target="_blank" rel="noopener noreferrer">View Wiki Export on GitHub</a></div>
${date}
<div class="wa-counts">${[[snapshot.notes.length,'Notes'],[snapshot.attachments.length,'Attachments'],[links,'Note connections']].map(([n,label])=>'<div><strong>'+Number(n).toLocaleString('en-US')+'</strong>'+label+'</div>').join('')}</div>
<div class="wa-actions"><a href="Open%20Wiki.html">Open home</a><a href="Search.html">Advanced search</a><a href="Files.html">Browse files</a></div>
</section>
<section class="wa-guide"><h2>Reading this wiki</h2>
<p>Use the sidebar to search note names and content, or open <strong>Advanced search</strong> to filter by folder and tag. Choose <strong>Graph</strong> to explore connections. Each pair of linked notes counts once, even if both notes link to each other.</p>
<p>This is a read-only snapshot. Keep the extracted folder together so links, images and downloads work offline.</p>
<p class="wa-meta">${info?'Created with Obsidian '+e(info.obsidian)+' · ':' '}${version}${profile?' · Theme: '+e([profile.theme||'Default',profile.palette.Mode].filter(Boolean).join(' ')):''}</p></section>
${skipped.length ? '<details class="wa-panel"><summary>Online media omitted · '+skipped.length+'</summary><p>Wiki Export works offline and does not download online media. Save a local copy in your vault and embed it to include it. Addresses below omit credentials, queries and fragments.</p><ul>'+
skipped.map(({url,owners})=>'<li>'+owners.map(path=>e(path.replace(/\.md$/i,''))).join(', ')+' — <code>'+e(url)+'</code></li>').join('')+'</ul></details>' : ''}
<!--wiki-storage-->
${settings?'<details class="wa-panel"><summary>Appearance, plugins and vault settings</summary>'+settings+'</details>':''}
${tools}`;
}

export function* renderPages(snapshot: Snapshot, name = 'Documentation', nonce = '', rich?: RichContent) {
	if (nonce) rich = { ...rich, diagrams: rich?.diagrams ?? new Map<string, string>(), backlinks: snapshot.backlinks };
	const notes = new Map(snapshot.notes.map(note => [note.path, note]));
	const root = treeOf(nonce ? [] : snapshot.notes);
	const index = '<p>' + snapshot.notes.length + (snapshot.notes.length === 1 ? ' note' : ' notes') + '</p><nav aria-label="Contents">' +
		treeHtml(root, 'index.html') + '</nav>';
	if (nonce) {
		const entry = 'Open Wiki.html';
		const nav = '<nav aria-label="Contents"></nav>';
		const home = findHome(snapshot.notes, name, rich?.info?.configured, rich?.info?.selected);
		const content = home ? renderArticle(home, snapshot.outputs, rich, notes, entry) :
			'<p>' + (notes.size ? 'Search this vault or choose a note from the sidebar.' : 'This vault has no notes.') + '</p>';
		const showFiles=!home && snapshot.notes.every(note=>rich?.drawings?.has(note.path));
		if (!showFiles) yield { path: entry, html: renderDocument(home ? title(home.path) : name, content, nav, entry, nonce, name, home?.path) };
		yield { path: 'Search.html', html: renderDocument('Advanced search', searchMarkup, '', 'Search.html', nonce, name) };
		yield { path: 'About.html', html: renderDocument('About this wiki', about(name,snapshot,rich?.info,rich?.profile,rich?.onlineMedia), nav, 'About.html', nonce, name) };
		const referenced = new Set(snapshot.notes.flatMap(note=>note.references.map(ref=>ref.target)));
		const entries:string[] = [];
		const standalone:string[] = [];
		for (const asset of snapshot.attachments) {
			const path = attachmentPage(asset);
			const original = outputPath(asset);
			const href = escapeHtml(relativeHref(path,original));
			const label = escapeHtml(asset);
			const drawing = rich?.drawings?.get(asset);
			let preview = '';
			if (drawing || /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(asset)) {
				preview = '<img src="'+escapeHtml(relativeHref(path,drawing ?? original))+'" alt="'+label+'">';
			} else if (/\.(mp4|webm|mov|m4v|ogv)$/i.test(asset)) {
				preview = '<video controls playsinline preload="metadata" src="'+href+'"></video>';
			} else if (/\.(mp3|wav|m4a|ogg|flac|opus|aac)$/i.test(asset)) {
				preview = '<audio controls preload="none" src="'+href+'"></audio>';
			} else if (/\.pdf$/i.test(asset)) {
				const pages = rich?.pages?.get(asset) ?? [];
				preview = '<p><span class="media-links"><a href="'+href+'" target="_blank" rel="noopener noreferrer">Open original PDF</a>' +
					'<a download href="'+href+'">Download PDF</a></span>'+pdfPages(pages,path)+'</p>';
			}
			const body = /\.pdf$/i.test(asset) ? preview : preview+'<p><a download href="'+href+'">Download '+label+'</a></p>';
			yield {path,html:renderDocument(asset,body,nav,path,nonce,name)};
			const group = referenced.has(asset) ? entries : standalone;
			const image = drawing || /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(asset);
			const pdf = /\.pdf$/i.test(asset);
			const direct = escapeHtml(relativeHref('Files.html',original));
			const view = image ? '<a data-view-image href="'+escapeHtml(relativeHref('Files.html',drawing ?? original))+'">'+label+'</a>' :
				pdf ? '<a target="_blank" rel="noopener noreferrer" href="'+direct+'">'+label+'</a>' : label;
			group.push('<li>'+view+' · <a href="'+escapeHtml(relativeHref('Files.html',path))+'">View file</a> · <a download href="'+direct+'">Download'+(pdf?' PDF':image?' image':'')+'</a></li>');
		}
		const drawings:string[] = [];
		for (const note of snapshot.notes) {
			const drawing=rich?.drawings?.get(note.path);
			if (drawing) drawings.push('<li><a data-view-image href="'+escapeHtml(relativeHref('Files.html',drawing))+'">'+escapeHtml(note.path)+'</a> · <a href="'+escapeHtml(relativeHref('Files.html',outputPath(note.path)))+'">Open drawing note</a></li>');
		}
		const section = (heading:string,items:string[],description='') => '<h2>'+heading+' ('+items.length+')</h2>'+(description?'<p class="files-help">'+description+'</p>':'')+(items.length?'<ul>'+items.join('')+'</ul>':'<p>None</p>');
		const media = section('Referenced files',entries,'Files linked or embedded in at least one note.')+section('Standalone files',standalone,'Files in the vault that no note links to or embeds. These can include files added through File Explorer.')+(drawings.length?section('Drawing notes',drawings):'');
		if (showFiles) yield { path: entry, html: renderDocument(name, media, nav, entry, nonce, name) };
		yield { path: 'Files.html', html: renderDocument('Files', media, nav, 'Files.html', nonce, name) };
	} else {
		yield { path: 'index.html', html: renderDocument(name, index) };
	}
	for (const note of snapshot.notes) {
		const path = outputPath(note.path);
		const incoming = [...(snapshot.backlinks.get(note.path) ?? [])];
		const backlinks = incoming.length ? '<section class="wiki-backlinks"><h2>Backlinks</h2><ul>' +
			incoming.map(source => '<li>' + noteLink(path, source, source.slice(0, -3)) + '</li>').join('') +
			'</ul></section>' : '';
		const home = '<a href="' + relativeHref(path, nonce ? 'Open Wiki.html' : 'index.html') + '">All notes</a>';
		// Avoid copying thousands of links into every article of a large vault.
		const tree = !nonce && snapshot.notes.length <= 200 ? treeHtml(root, path) : '';
		const navigation = '<nav aria-label="Contents">' + home + tree + '</nav>';
		const drawing = rich?.drawings?.get(note.path);
		const canvas = nonce && (/\.excalidraw\.md$/i.test(note.path) || /^excalidraw-plugin:/m.test(note.markdown));
		const preview = drawing ? '<img class="drawing" alt="Drawing" src="' + escapeHtml(relativeHref(path, drawing)) + '">' : '<p>Drawing preview unavailable.</p>';
		const article = (canvas ? preview + '<p><a download href="' + escapeHtml(relativeHref(path, 'sources/' + note.path)) + '">Download Excalidraw source</a></p>' :
			renderArticle(note, snapshot.outputs, rich, notes)) + backlinks;
		yield { path, html: renderDocument(title(note.path), article, navigation, path, nonce, name, note.path) };
	}
}
