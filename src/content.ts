import type { Snapshot } from './markdown.ts';

type Note = Snapshot['notes'][number];

export function visibleProperties(note: Note) {
	const fields = note.metadata?.frontmatter;
	if (!fields) return [];
	return Object.entries(fields).filter(([key, value]) => {
		if (['template', 'wiki-home'].includes(key.toLowerCase())) return false;
		return !(key === 'position' && value && typeof value === 'object' && 'start' in value);
	}).map(([key, value]) => ({
		key,
		text: typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? ''),
	}));
}

function sourceBody(note: Note) {
	return note.metadata?.frontmatter
		? note.markdown.replace(/^\uFEFF?---[ \t]*\r?\n(?:[^\n]*\n)*?---[ \t]*(?:\r?\n|$)/, '')
		: note.markdown;
}

export function articleBody(note: Note) {
	return sourceBody(note).replace(/^(?:[ \t]*\r?\n)* {0,3}!\[tp\.web\.random_picture\]\(https?:\/\/[^\r\n]*\)[ \t]*(?:\r?\n|$)/i, '');
}

// Only the leading Templater cover is removed from the searchable note body.
export function coverUrl(note: Note) {
	const raw=sourceBody(note).match(/^\s*!\[tp\.web\.random_picture\]\(https:\/\/images\.unsplash\.com\/(photo-[\da-f-]+)(?:\?([^)\r\n]*))?\)/i);
	if (!raw) return;
	const query=new URLSearchParams(raw[2]);
	const number=(key:string,fallback:number)=>Math.min(2400,Math.max(1,Number.parseInt(query.get(key)??'',10)||fallback));
	return 'https://images.unsplash.com/'+raw[1]+'?fit=crop&crop=entropy&fm=jpg&q=80&w='+number('w',900)+'&h='+number('h',300);
}
