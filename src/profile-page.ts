import { type Part } from './templates.ts';
import type { VaultProfile } from './profile-data.ts';
import { escapeHtml } from './markdown.ts';

export function vaultDetails(p: VaultProfile) {
	const e = (v: unknown) => escapeHtml(String(v));
	const status = (flag: unknown) => flag === undefined ? 'Unknown' : flag ? 'Enabled' : 'Disabled';
	const block = (key: string, label: string, data: unknown, lead = '') => {
		const value = typeof data === 'string' ? data : JSON.stringify(data,null,2);
		return '<details class="vp-item"><summary>'+e(label)+'</summary>'+lead+'<div class="vp-line"><code>'+e(key)+'</code>'+
			'<button type="button" data-copy>Copy</button></div><pre tabindex="0">'+e(value)+'</pre></details>';
	};
	const samples = [...new Set(Object.values(p.palette).filter(v=>/^#[a-f0-9]{6,8}$/i.test(v)).map(v=>v.toUpperCase()))];
	const palette = samples.map(v => {
		if (!/^#[a-f0-9]{6,8}$/i.test(v)) return '';
		return '<div><svg width="21" height="21" aria-hidden="true"><rect x="1" y="1" width="19" height="19" rx="4" fill="'+v+'" stroke="currentColor"/></svg><code>'+e(v)+'</code></div>';
	}).join('');
	const titles: Record<string,string> = {'app.json':'Editor, files and PDF export','appearance.json':'Appearance and fonts','hotkeys.json':'Keyboard shortcuts','graph.json':'Graph filters, colors and forces','templates.json':'Templates','daily-notes.json':'Daily notes','backlink.json':'Backlinks','switcher.json':'Quick switcher','community-plugins.json':'Enabled community plugins','core-plugins.json':'Core plugin switches'};
	const settings = Object.entries(p.files).filter(([key]) => !key.includes('/')).map(([file,data]) =>
		block(file,titles[file] ?? file.replace('.json','').replaceAll('-',' '),data)).join('');
	const pluginCards = p.community.map(plugin => {
		const file = 'plugins/'+plugin.id+'/data.json';
		const label = plugin.name+' '+plugin.version+' · '+status(plugin.enabled);
		const m = p.requirements[plugin.id];
		const lead = '<p>'+[m?.author ? 'By '+e(m.author) : '',m?.minAppVersion ? 'Obsidian '+e(m.minAppVersion)+'+' : '',m?.isDesktopOnly?'Desktop only':''].filter(Boolean).join(' · ')+'</p>';
		return p.files[file] ? block(file,label,p.files[file],lead) :
			'<details class="vp-item"><summary>'+e(label)+'</summary>'+lead+'<p>Plugin ID <code>'+e(plugin.id)+'</code>. No supported saved preferences were available.</p></details>';
	}).join('');
	const snippets = p.snippets.map(s => {
		const key = 'snippets/'+s.name;
		return block(key,s.name+' · '+status(s.enabled),p.files[key] ?? 'Source excluded. Obtain this snippet separately.');
	}).join('');
	const theme = (p.theme || 'Default')+' '+(typeof p.manifest.version === 'string' ? p.manifest.version : '');
	const fonts = [['Interface',p.appearance.interfaceFontFamily],['Text',p.appearance.textFontFamily],['Monospace',p.appearance.monospaceFontFamily],['Base size',typeof p.appearance.baseFontSize === 'number' ? String(p.appearance.baseFontSize)+' px' : 'Default'],['Accent',p.appearance.accentColor || 'Theme default']];
	return `<section class="vault-profile" id="vault-settings">
<h2>Recreate this vault</h2>
<p>Start with a new vault. Install the matching theme and plugins, then compare the settings below. Back up your configuration before merging fields into the matching files with Obsidian closed.</p>
<div class="vp-hero"><strong>${e(theme)}</strong><span>${e(p.palette.Mode || p.appearance.theme || 'System')} · ${p.community.filter(x=>x.enabled).length} of ${p.community.length} community plugins enabled</span>
<div>${p.manifest.author?'By '+e(p.manifest.author):''}${p.manifest.minAppVersion?' · Requires Obsidian '+e(p.manifest.minAppVersion)+' or later':''}</div>
<dl>${fonts.map(([key,value])=>'<dt>'+e(key)+'</dt><dd>'+e(value || 'Inherited')+'</dd>').join('')}</dl></div>
<h3>Sampled vault colors</h3><div class="vp-colors">${palette}</div>
<p>Colors are sampled at export. Install the theme separately to reproduce its rules and effects. Fonts must be available on the destination device.</p>
<div class="vp-actions"><button type="button" data-save>Download settings report</button><input type="search" aria-label="Find a setting" placeholder="Find a plugin or setting"></div>
<div role="status" class="vp-feedback"></div>
<h3>Community plugins</h3><p>Install plugins by name and match the versions below. Copy only the preferences you need. An installed plugin may have no saved settings.</p>
${pluginCards}
<h3>Vault and core settings</h3><p>Paths below are relative to your configuration folder, usually <code>.obsidian</code>. Expand any row to copy its saved values. Defaults that were never saved may depend on the app version.</p>
${settings}
<h3>CSS snippets</h3><p>Save each reviewed snippet in the snippets folder, then turn on the ones marked Enabled under Appearance. Comments are omitted.</p>
${snippets||'<p>No snippet files found.</p>'}
<h3>Workspace and theme reference</h3>
${block('Reference only','Desktop and mobile panes',{desktop:p.desktop,mobile:p.mobile})}
${block('Reference only','Theme and sampled colors',{theme:p.manifest,colors:samples})}
<h3>Manual review</h3><p>These switches can run code or trigger automation. Review trusted plugins and templates before enabling them. They are excluded from the copyable preference files.</p>
<ul>${p.manual.map(s=>'<li>'+e(s)+'</li>').join('')||'<li>No supported automation switches recorded.</li>'}</ul>
<p>This is a selective reference, not a restorable backup. It excludes plugin binaries, arbitrary plugin data, command definitions, workspace history and drawing libraries. Check folder names and shortcuts before sharing the report.</p>
${p.notes.length?'<details><summary>Omissions and unavailable files</summary><ul>'+p.notes.map(s=>'<li>'+e(s)+'</li>').join('')+'</ul></details>':''}
<template id="vp-data">${e(JSON.stringify(p,null,2))}</template></section>`;
}

export const profileCss = `
.vault-profile { margin-block:2em; overflow-wrap:anywhere }
.vault-profile h3 { margin:2em 0 .8em; color:var(--wiki-accent) }
.vp-hero,.vp-item,.vp-colors>div { border:1px solid color-mix(in srgb,currentColor 36%,transparent);border-radius:7px }
.vp-hero { padding:1em 1.25em; background:var(--wiki-hover) }
.vp-hero strong { display:block;font-size:1.4em;color:var(--wiki-accent) }
.vp-hero dl { display:grid;grid-template-columns:1fr 2fr;gap:.3em;margin-bottom:0 }
.vp-hero dd { margin:0;font-weight:600 }
.vp-colors { display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,148px),1fr));gap:6px }
.vp-colors>div,.vp-line,.vp-actions { display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:.55em;font-size:14px }
.vp-line,.vp-actions { justify-content:space-between }
.vp-colors code { margin-left:0 }
.vault-profile code { background:transparent;color:inherit;overflow-wrap:anywhere }
.vp-item { margin:.45rem 0;padding:0 .7em }
.vp-item summary { padding:.6em 0;font-weight:600;color:inherit;cursor:pointer }
.vp-item pre { white-space:pre-wrap;overflow-wrap:anywhere;max-height:24rem;overflow:auto;font-size:14px;line-height:1.55;padding:12px }
.vault-profile :is(button,input) { border:1px solid currentColor;color:inherit;background:transparent;font:inherit;border-radius:5px;padding:.55em .8em;max-width:100% }
.vault-profile button { cursor:pointer;font-weight:600 }
.vault-profile button:hover,.vp-item summary:hover { background:var(--wiki-hover) }
.vp-actions { margin:1.6em 0 0;padding:0 }
.vp-actions input { flex:1;min-width:min(100%,14em) }
.vp-feedback { font-size:.9em }
`;

export function profileReader(part:Part) {
	const section = document.querySelector<HTMLElement>('.vault-profile');
	const data = document.querySelector<HTMLTemplateElement>('#vp-data');
	const status = section?.querySelector<HTMLElement>('.vp-feedback');
	if (!section || !data || !status) return;
	section.querySelector('[data-save]')?.addEventListener('click', () => {
		const blob = new Blob([data.content.textContent ?? ''], {type:'application/json'});
		const link = part('a');
		link.href = URL.createObjectURL(blob);
		link.download = 'Vault-settings.json';
		link.click();
		window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
	});
	const search = section.querySelector<HTMLInputElement>('input');
	search?.addEventListener('input', () => {
		let count = 0;
		const query = search.value.trim().toLowerCase();
		section.querySelectorAll<HTMLElement>('.vp-item').forEach(row => {
			row.hidden = !(row.textContent ?? '').toLowerCase().includes(query);
			if (!row.hidden) count++;
		});
		status.textContent = query ? count+' matching sections' : '';
	});
	section.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach(button => {
		button.addEventListener('click', () => { void (async () => {
			const pre = button.closest('details')?.querySelector('pre');
			if (!pre) return;
			try {
				await navigator.clipboard.writeText(pre.textContent ?? '');
				button.textContent = 'Copied';
				window.setTimeout(() => { button.textContent = 'Copy'; },1800);
			} catch {
				const range = document.createRange();
				range.selectNodeContents(pre);
				window.getSelection()?.removeAllRanges();
				window.getSelection()?.addRange(range);
				button.textContent = 'Selected · Ctrl+C';
			}
		})(); });
	});
}
