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
