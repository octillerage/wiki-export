export function outputPath(source: string): string {
	if (source.length === 0) {
		throw new Error(source);
	}
	if (source.startsWith('/') || source.includes(':') || source.includes('\\')) {
		throw new Error(source);
	}

	const segments = source.split('/');
	for (const segment of segments) {
		if (segment === '' || segment === '.' || segment === '..') {
			throw new Error(source);
		}
		// Windows forbidden characters: < > : " / \ | ? *
		if (/[<>:"|?*]/.test(segment)) {
			throw new Error(source);
		}
		// Control characters
		for (let i = 0; i < segment.length; i++) {
			const code = segment.charCodeAt(i);
			if (code <= 0x1F || code === 0x7F) {
				throw new Error(source);
			}
		}
		// Reserved device names
		const baseName = segment.split('.')[0]?.replace(/\x20+$/, '') ?? '';
		const reserved = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]|COM[\u00B9\u00B2\u00B3]|LPT[\u00B9\u00B2\u00B3])$/i;
		if (reserved.test(baseName)) {
			throw new Error(source);
		}
		// Trailing dots or spaces in segment
		if (segment.endsWith('.') || segment.endsWith(' ')) {
			throw new Error(source);
		}
	}

	if (source.toLowerCase().endsWith('.md')) {
		const lastDotIndex = source.lastIndexOf('.');
		const base = source.substring(0, lastDotIndex);
		return `pages/${base}.html`;
	} else {
		return `assets/${source}`;
	}
}

export function relativeHref(fromFile: string, toFile: string): string {
	const fromParts = fromFile.split('/');
	const toParts = toFile.split('/');

	const fromDir = fromParts.slice(0, -1);
	const toDir = toParts.slice(0, -1);

	let common = 0;
	while (common < fromDir.length && common < toDir.length && fromDir[common] === toDir[common]) {
		common++;
	}

	const upSteps = fromDir.length - common;
	const up = Array.from({ length: upSteps }, () => '..');

	const remainingTo = toParts.slice(common);
	const encodedTo = remainingTo.map(part => encodeURIComponent(part));

	return [...up, ...encodedTo].join('/');
}

export function planPaths(sources: readonly string[]): Map<string, string> {
	const plan = new Map<string, string>();
	const files = new Map<string, string>();
	const dirs = new Map<string, string>();

	for (const source of sources) {
		const out = outputPath(source);
		const normalizedOut = out.normalize('NFC').toLowerCase();

		if (files.has(normalizedOut)) {
			const original = files.get(normalizedOut)!;
			throw new Error(`Duplicate output path: ${out} (from ${source} and ${original})`);
		}

		if (dirs.has(normalizedOut + '/')) {
			const original = dirs.get(normalizedOut + '/')!;
			throw new Error(`Conflict between ${source} and ${original}`);
		}

		const parts = out.split('/');
		for (let i = 1; i < parts.length; i++) {
			const ancestor = parts.slice(0, i).join('/');
			const normalizedAncestor = ancestor.normalize('NFC').toLowerCase();

			if (files.has(normalizedAncestor)) {
				const original = files.get(normalizedAncestor)!;
				throw new Error(`Conflict between ${source} and ${original}`);
			}

			if (!dirs.has(normalizedAncestor + '/')) {
				dirs.set(normalizedAncestor + '/', source);
			}
		}

		plan.set(source, out);
		files.set(normalizedOut, source);
	}

	return plan;
}

export function attachmentPage(asset: string) {
	outputPath(asset);
	return 'file-pages/' + asset + '.html';
}
