import { retromaCss } from './retroma.ts';
const properties = [
	'color', 'background-color', 'background-image', 'background-size', 'background-repeat', 'font-family', 'font-size', 'font-weight', 'font-style',
	'line-height', 'letter-spacing', 'text-transform', 'text-decoration', 'text-shadow',
	'border-radius', 'box-shadow', 'border-bottom', 'border-left', 'padding-inline-start',
	'padding-inline-end', 'padding-block-start', 'padding-block-end', 'margin-block-end',
];

export function safeStyle(value: string) {
	return value.length <= 2000 && /^[\p{L}\p{N} */#.,()"'%+-]+$/u.test(value) &&
		!value.includes('/*') && !/["']\s*\(/.test(value) &&
		!/(?:url|image|image-set|cross-fade|expression|var|attr|paint|element|src)\s*\(/i.test(value);
}

export function localTexture(value: string, images: ReadonlyMap<string, string>) {
	const url = /^url\("([^"]+)"\)$/.exec(value)?.[1];
	if (!url || !/^(?:app|file):\/\//i.test(url)) return '';
	const path = images.get(url.split('?')[0]!);
	return path && /^assets\/[\w%./!~*'()-]+$/u.test(path) && !path.split('/').includes('..') ? 'url("' + path + '")' : '';
}

export function captureTheme(doc: Document, images: ReadonlyMap<string, string> = new Map()) {
	const probe = doc.createDocumentFragment().createDiv();
	probe.className = 'workspace-leaf-content';
	probe.dataset.type = 'markdown';
	probe.hidden = true;
	const view = probe.createDiv('markdown-reading-view');
	const content = view.createDiv('markdown-preview-view markdown-rendered');
	const article = content.createDiv('markdown-preview-sizer markdown-preview-section');
	const nav = probe.createDiv('nav-files-container');
	const item = nav.createDiv('nav-file-title');
	const input = probe.createEl('input', { type: 'search' });
	const samples: [string, HTMLElement][] = [
		['body, main', content], ['header, .layout > nav, .layout > #page-panel', nav], ['nav a, summary', item],
		['header input, nav input, nav button', input], ['main a', article.createEl('a', { cls: 'internal-link' })],
		['.callout', article.createDiv('callout')], ['.tag', article.createEl('a', { cls: 'tag' })],
	];
	for (const tag of ['p','h1','h2','h3','h4','h5','h6','strong','em','ul','ol','li','pre','code','table','th','td','blockquote','img'] as const) {
		samples.push(['main ' + tag, article.createEl(tag)]);
	}
		const pre = article.createEl('pre');
	const code = pre.createEl('code');
	for (const type of ['keyword','string','number','comment','operator','function','boolean','punctuation']) {
		samples.push(['main .token.' + type, code.createSpan({ cls: 'token ' + type })]);
	}
	doc.body.appendChild(probe);
	try {
		const dark = doc.body.classList.contains('theme-dark');
		let css = '\n:root{color-scheme:' + (dark ? 'dark' : 'light') + '}\n';
		const body = getComputedStyle(doc.body);
		const palette = probe.createEl('canvas').getContext('2d');
		const color = (key: string, fallback: string) => {
			const value = body.getPropertyValue(key).trim();
			if (!CSS.supports('color', value) || !palette) return fallback;
			palette.fillStyle = fallback;
			palette.fillStyle = value;
			return safeStyle(palette.fillStyle) ? palette.fillStyle : fallback;
		};
		const primary = color('--background-primary', dark ? '#1e1e1e' : '#fff');
		const secondary = color('--background-secondary', dark ? '#262626' : '#f5f5f5');
		const accent = color('--text-accent', dark ? '#b6a2ff' : '#6543ad');
		const active = color('--background-modifier-hover', dark ? '#383838' : '#eee');
		css += ':root{--wiki-accent:' + accent + ';--wiki-hover:' + active + '}';
		for (const [selector, el] of samples) {
			const style = getComputedStyle(el);
			const rules: string[] = [];
			for (const key of properties) {
				if (selector.includes(',') && !/^(color|background-|font-|line-height|letter-spacing)/.test(key)) continue;
				let value = style.getPropertyValue(key).replace(/\s+/g, ' ').trim();
				if (key === 'font-family') value = value.split(',').filter(face => safeStyle(face)).join(',');
				if (key === 'background-color' && (el === content || el === nav || el === item)) {
					if (value === 'rgba(0, 0, 0, 0)' || value === 'transparent') value = el === content ? primary : secondary;
				}
				if (key === 'background-image') {
					if (value === 'none') continue;
					const texture = localTexture(style.backgroundImage, images);
					if (texture) {
						rules.push(key + ':' + texture);
						continue;
					}
				}
				if (safeStyle(value)) rules.push(key + ':' + value);
			}
			css += selector + '{' + rules.join(';') + '}\n';
		}
		css += 'header{border-color:' + accent + '}header a:hover{color:' + accent + '}' +
			'nav a[aria-current],nav a:hover,summary:hover{background:' + active + ';color:inherit;border-color:' + accent + '}' +
			'header, .layout > nav, main > h1:first-child, th, td{border-color:' + color('--background-modifier-border', active) + '}';
		if (dark && body.getPropertyValue('--rtm-nav-item-size').trim()) css += retromaCss(color);
		return css;
	} finally {
		probe.remove();
	}
}
