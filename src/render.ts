import { searchMarkup } from './search.ts';
import { vaultDetails } from './profile-page.ts';
import { findHome, type ExportInfo } from './home.ts';
import { escapeHtml, headingId, renderArticle, type Snapshot, type RichContent } from './markdown.ts';
import { outputPath, relativeHref } from './paths.ts';

const policy = "default-src 'none'; style-src 'self' file:; img-src 'self' file:; font-src 'self' file:; script-src 'none'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

export function renderDocument(title: string, articleHtml: string, navigation = '', from = 'index.html', nonce = '', vault = title): string {
	const safe = escapeHtml(title);
	const csp = nonce ? policy.replace("script-src 'none'", "script-src 'nonce-" + nonce + "'") : policy;
	const home = nonce ? 'Open Wiki.html' : 'index.html';
	const script = nonce ? `<script defer nonce="${nonce}" src="${relativeHref(from, from === 'Search.html' ? 'search.js' : 'reader.js')}"></script>` : '';
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe}</title>
<link rel="stylesheet" href="${relativeHref(from, 'wiki.css')}">
${script}</head>
<body>
<header><a href="${relativeHref(from, home)}">${escapeHtml(vault)}</a></header>
<div class="layout">${navigation}<main><h1 id="${escapeHtml(headingId(title))}">${safe}</h1>${articleHtml}${nonce ? `<footer><a href="${relativeHref(from, 'About.html')}">About this wiki</a> · <a href="${relativeHref(from, 'Files.html')}">Files</a></footer>` : ''}</main></div>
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

function about(info?: ExportInfo, profile?: RichContent['profile']) {
	if (!info) return '<p>Created with Wiki Export.</p>';
	const list = (items: ExportInfo['core']) => items.length ? '<ul>' + items.map(item => {
		const version = item.version ? ' ' + escapeHtml(item.version) : '';
		const state = item.enabled === undefined ? '' : item.enabled ? ' · Enabled' : ' · Disabled';
		return '<li>' + escapeHtml(item.name) + version + state + '</li>';
	}).join('') + '</ul>' : '<p>No plugin information available.</p>';
	return '<p>An Obsidian wiki export created with <strong>' + escapeHtml(info.exporter) + ' ' + escapeHtml(info.version) +
		'</strong> in Obsidian ' + escapeHtml(info.obsidian) + '.</p>' +
		'<p>Exported <time datetime="' + escapeHtml(info.exportedAt) + '">' + escapeHtml(info.exportedLocal) + '</time></p>' +
		(profile ? vaultDetails(profile) : '<h2>Community plugins</h2>' + list(info.community)) + '<h2>Core plugins</h2>' + list(info.core);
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
		yield { path: entry, html: renderDocument(home ? title(home.path) : name, content, nav, entry, nonce, name) };
		yield { path: 'Search.html', html: renderDocument('Search notes', searchMarkup, '', 'Search.html', nonce, name) };
		yield { path: 'About.html', html: renderDocument('About this wiki', about(rich?.info,rich?.profile), nav, 'About.html', nonce, name) };
		const entries = snapshot.attachments.map(asset => {
			const href = escapeHtml(relativeHref('Files.html', outputPath(asset)));
			const preview = rich?.drawings?.get(asset);
			const link = preview ? '<a href="' + escapeHtml(relativeHref('Files.html', preview)) + '">View drawing</a> · ' : '';
			const download = /\.(pdf|png|jpe?g|webp|gif|bmp|avif)$/i.test(asset) ? '' : ' download';
			const label = /\.pdf$/i.test(asset) ? 'Download PDF' : 'Download image';
			const save = download ? '' : ' · <a download href="' + href + '">' + label + '</a>';
			return '<li>' + link + '<a href="' + href + '"' + download + '>' + escapeHtml(asset) + '</a>' + save + '</li>';
		});
		const media = entries.length ? '<ul>' + entries.join('') + '</ul>' : '<p>No files attached.</p>';
		yield { path: 'Files.html', html: renderDocument('Files', media, nav, 'Files.html', nonce, name) };
	} else {
		yield { path: 'index.html', html: renderDocument(name, index) };
	}
	for (const note of snapshot.notes) {
		const path = outputPath(note.path);
		const incoming = [...(snapshot.backlinks.get(note.path) ?? [])];
		const backlinks = incoming.length ? '<section><h2>Backlinks</h2><ul>' +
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
		yield { path, html: renderDocument(title(note.path), article, navigation, path, nonce, name) };
	}
}
