type Color = (key: string, fallback: string) => string;

export function retromaCss(color: Color) {
	const colors = ['#ff927e','#ffb354','#f6cf48','#70ef94','#6ccaff','#99adff','#df9de2','#ff867c','#ffb447','#abd566','#60d4be','#c599ff','#ed85d9','#ff86ad','#64dfe7'];
	const folders = colors.map((fallback, i) =>
		'.layout > nav details:nth-of-type(15n+' + (i + 1) + '){--folder:' + color('--rtm-folder-color-' + (i + 1), fallback) + '}'
	).join('\n');
	return `
:root {
 --wiki-retroma:1;
 --paper:${color('--rtm-bg-paper','#020b25')};
 --shell:${color('--rtm-workspace-root-bg','#050013')};
 --rim:${color('--rtm-workspace-primary-border-color','#60518a')};
 --edge:${color('--rtm-workspace-secondary-border-color','#446ba9')};
 --glow:inset 0 0 4px #79baff80;
}
body { --nav-gap:12px; background:var(--shell); padding:0 12px 12px }
body > header { padding:10px 12px; border:0; background:var(--shell); align-items:center }
header > a:first-child { font-size:14px; font-weight:600 }
header > a:first-child::before { content:'◇'; margin-right:8px }
.layout { max-width:none; gap:clamp(12px,3vw,60px); align-items:flex-start }
.layout > nav, .layout > main {
 background:var(--paper); border:4px ridge var(--edge); border-radius:6px;
 box-shadow:var(--glow),0 0 0 6px var(--shell),0 0 0 8px var(--rim);
 margin-block:8px; min-height:0
}
.layout > nav { flex:0 0 min(28%,296px); min-width:0; padding:12px 10px; top:12px; max-height:calc(100dvh - 58px) }
.layout > main { flex:1; max-width:none; padding:18px 16px 64px; min-width:0 }
.layout > main > * { width:100%; max-inline-size:700px; margin-inline:auto }
.layout > main > h1:first-child { border:0; padding:0; margin-bottom:14px }
header input, .layout > nav :is(input,button), .rt-tools :is(button,input),.layout .rt-tools a {
 line-height:1.4; font-family:inherit; font-size:14px; color:inherit; background:#040822;
 border:1px solid #746b96; border-radius:6px; box-shadow:inset 2px 2px #ffffff20,inset -2px -2px #5027ac;
 padding:4px 8px; text-decoration:none; cursor:pointer
}
header input[type=search] { cursor:text }
@media(min-width:62.01rem) {
 body > .layout {--rail-width:min(24%,320px);gap:clamp(20px,1.5vw,30px)}
 body > .layout > nav,body > .layout > #page-panel {margin-block:8px;top:calc(var(--wiki-bar,5rem) + 7px);height:calc(100dvh - var(--wiki-bar,5rem) - 20px)}
}
body > .layout > #page-panel {background:var(--paper);border:4px ridge var(--edge);border-radius:6px;box-shadow:var(--glow),0 0 0 6px var(--shell),0 0 0 8px var(--rim)}
#page-panel #page-filter {font:inherit;font-size:14px;padding:6px 8px;border:1px solid #746b96;background:#040822;box-shadow:inset 2px 2px #ffffff20,inset -2px -2px #5027ac}
#page-results .outline-row button:not(.outline-toggle),#page-results a {width:fit-content;max-width:100%;margin:3px 0;padding:1px 7px;border:1px solid currentColor;border-radius:4px;font-size:14px;line-height:20px;text-decoration:none}
#page-results .outline-row button[aria-current] {font-weight:700;background:#1c2044;box-shadow:0 0 0 3px #352579}

.layout > nav :is(summary,a) { font-size:14px; line-height:20px; font-weight:400; white-space:nowrap; text-overflow:ellipsis; overflow:hidden }
${folders}
.layout > nav summary {
 list-style:none; display:block; margin:0 0 8px; padding:4px; cursor:pointer;
 color:var(--folder); background:color-mix(in srgb,var(--folder) 4%,#030119);
 border:2px solid currentColor; border-radius:6px; box-shadow:0 2px #362275
}
.layout > nav summary::before {
 content:''; display:inline-block; vertical-align:middle; width:14px; height:11px; margin:0 6px 2px 0;
 background:currentColor; opacity:.76; clip-path:polygon(0 0,40% 0,54% 18%,100% 18%,100% 100%,0 100%)
}
.layout > nav details[open] > summary::before { transform:skewX(-12deg) }
.layout > nav details details { margin-inline-start:12px; border-left:2px solid var(--folder); padding-left:6px }
.layout > nav a {
 display:block; width:fit-content; max-width:calc(100% - 24px); margin:7px 0 7px 24px;
 padding:1px 7px; border:1px solid currentColor; border-radius:4px; background:transparent
}
.layout > nav a.file-row {display:flex;align-items:center;gap:.5rem}
.layout > nav a.file-row small {flex:none;max-width:50%;line-height:inherit}
.layout > nav a[aria-current] { font-weight:700; background:#1c2044; box-shadow:0 0 0 3px #352579 }
.layout > nav :is(summary,a,button):hover,.rt-tools button:hover { background:#22264d; font-weight:700 }
.layout :focus-visible { outline:2px solid #75dfff;outline-offset:2px }
.layout main p:has(> a[download]:first-child) { margin-block:3em 1em }
.layout main p > a[download]:not(.image-download) {
 display:block; padding:8px; text-align:center; background:#01041c; border-radius:10px;
 color:inherit; font-size:15px; line-height:22px; text-decoration:none; font-weight:400
}
.layout main p > a[download]:not(.image-download)::before {
 content:'';display:inline-block;width:10px;height:13px;border:1px solid currentColor;border-radius:2px;
 margin-right:9px;vertical-align:-2px;background:linear-gradient(45deg,transparent 48%,currentColor 50%) top right/4px 4px no-repeat
}
.layout main p > a[download]:hover { text-decoration:underline }
.layout main p:has(> .pdf-pages) { border:2px solid #595c7a; border-radius:12px; box-shadow:0 0 5px #a3acdc99; padding:8px; margin-block:3em 1em; background:#020722 }
.layout .media-links { gap:6px;align-items:center; justify-content:flex-start; padding:4px 0 }
.layout .rt-tools { display:flex;align-items:center;gap:4px; flex-wrap:wrap; font-size:14px; margin-right:0 }
.layout .rt-tools input { width:4em; text-align:right; padding:3px }
.layout .rt-tools button { min-width:28px; padding:3px 6px }
.layout .media-links a { font-size:13px; font-weight:500; overflow-wrap:anywhere }
.layout .pdf-pages { padding:3px; border:2px solid var(--edge); border-radius:8px; background:#000315; margin:0; max-height:68vh }
.layout .pdf-pages img { max-width:none; width:var(--pdf-width,100%); height:auto; margin:0 auto 12px; background:white }
body,.layout * { scrollbar-color:#504887 #030722; scrollbar-width:thin }

@media(max-width: 60rem) {
 .layout { gap:22px }
 .layout > nav { flex-basis:235px }
}
@media(max-width:42rem) {
 .layout > nav { position:static; max-height:32dvh; margin-bottom:24px }
 .layout > main { padding:16px 12px 36px }
 .layout main p:has(> .pdf-pages) { margin-top:1.5em }
 .layout .rt-tools { width:100%; justify-content:flex-start }
 .layout .rt-tools button { min-height:34px }
 .layout .media-links { justify-content:flex-start }
}
`;
}

// Serialized into the offline reader. Keep this function independent of the plugin.
export function retromaReader() {
	// A file opened directly can have a literal plus where the exported URL uses %2B.
	const nav = document.querySelector('.layout > nav');
	if (nav && !nav.querySelector('[aria-current]')) {
		const current = location.href.split('#')[0]?.replace(/%2B/gi, '+');
		nav.querySelectorAll<HTMLAnchorElement>('a').forEach(link => {
			if (link.href.replace(/%2B/gi, '+') === current) link.setAttribute('aria-current', 'page');
		});
	}
	document.querySelectorAll<HTMLElement>('.pdf-pages').forEach(panel => {
		const bar = panel.previousElementSibling;
		if (!bar?.matches('.media-links') || !panel.childElementCount || bar.querySelector('.rt-tools')) return;
		const tools = document.createElement('span');
		tools.className = 'rt-tools';
		const input = document.createElement('input');
		input.type = 'number';
		input.min = '1';
		input.max = String(panel.childElementCount);
		input.value = panel.dataset.page ?? '1';
		input.setAttribute('aria-label', 'PDF page');
		function jump(n: number) {
			const value = Math.min(panel.childElementCount, Math.max(1, Math.trunc(n) || 1));
			const page = panel.children[value - 1];
			if (page instanceof HTMLElement) panel.scrollTop = page.offsetTop;
			input.value = String(value);
		}
		function button(text: string, label: string, click: () => void) {
			const el = document.createElement('button');
			el.type = 'button';
			el.title = label;
			el.setAttribute('aria-label', label);
			el.textContent = text;
			el.addEventListener('click', click);
			tools.append(el);
		}
		let zoom = 100;
		function scale(delta: number) {
			zoom = Math.min(300, Math.max(50, zoom + delta));
			panel.style.setProperty('--pdf-width', zoom + '%');
			jump(input.valueAsNumber);
		}
		button('−', 'Zoom out', () => scale(-25));
		button('+', 'Zoom in', () => scale(25));
		button('‹', 'Previous page', () => jump(input.valueAsNumber - 1));
		tools.append(input, ' of ' + input.max);
		button('›', 'Next page', () => jump(input.valueAsNumber + 1));
		input.addEventListener('change', () => jump(input.valueAsNumber));
		panel.addEventListener('scroll', () => {
			if (document.activeElement === input) return;
			let index = 0;
			for (const item of Array.from(panel.children)) {
				if (!(item instanceof panel.ownerDocument.defaultView!.HTMLElement) || item.offsetTop > panel.scrollTop + panel.clientHeight / 2) break;
				index++;
			}
			input.value = String(Math.max(1, index));
		});
		const link = bar.querySelector('a.pdf');
		if (link) {
			link.setAttribute('aria-label', link.textContent ?? 'Open PDF');
			link.textContent = 'Open PDF';
		}
		bar.prepend(tools);
		jump(input.valueAsNumber);
	});
}
