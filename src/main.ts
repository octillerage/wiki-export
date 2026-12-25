import { onlineMedia } from './markdown.ts';
import { browserZip, chooseZip } from './browser-zip.ts';
import { nativeExporter } from './excalidraw.ts';
import { ExportDialog } from './export-dialog.ts';
import { packingMeter } from './progress.ts';
import { collectProfile } from './profile-data.ts';
import { samplePalette } from './palette.ts';
import { configuredHome, exportInfo, findHome, isHomeCandidate } from './home.ts';
import { renderPdf, type PdfLibrary } from './page-images.ts';
import { outputPath, relativeHref } from './paths.ts';
import { prepareRich, type Prism, type Mermaid } from './rich.ts';
import { AbstractInputSuggest, type App, apiVersion, loadPdfJs, loadPrism, loadMermaid, Notice, Plugin, PluginSettingTab, Setting } from 'obsidian';
import { needsDownloadCopy } from './pack.ts';
import { snapshotVault } from './plan.ts';
import { appearances, appearanceCss, sampleHtml, wikiLight, type Appearance } from './appearance.ts';

const homeKey = 'wiki-export:home';

function savedHome(app: App) {
	const path: unknown = app.loadLocalStorage(homeKey);
	return typeof path === 'string' ? path : undefined;
}

function addHomepage(setting: Setting, app: App) {
	const { vault, metadataCache } = app;
	const notes = vault.getMarkdownFiles().map(file => ({
		path: file.path, metadata: metadataCache.getFileCache(file),
	})).filter(isHomeCandidate);
	const automatic = findHome(notes, vault.getName(), configuredHome(app))?.path ?? '';
	const paths = notes.map(note => note.path).sort();
	const saved = savedHome(app);
	let chosen = saved && paths.includes(saved) ? saved : '';
	const describe = () => {
		setting.setDesc(chosen ? 'Custom homepage. Clear to use automatic detection.' :
			automatic ? 'Detected automatically. Type to choose another note.' : 'No home note found. Choose a note or leave blank to start with search.');
	};
	setting.addText(text => {
		const input = text.inputEl;
		input.addClass('wiki-export-home');
		text.setPlaceholder('Search notes').setValue(chosen || automatic);
		input.addEventListener('focus', () => input.select());
		const commit = (path: string) => {
			chosen = path;
			app.saveLocalStorage(homeKey, path || null);
			text.setValue(path || automatic);
			describe();
		};
		const suggest = new class extends AbstractInputSuggest<string> {
			getSuggestions(query: string) {
				const term = query === (chosen || automatic) ? '' : query.trim().toLowerCase();
				return paths.filter(path => path.toLowerCase().includes(term)).slice(0, 40);
			}
			renderSuggestion(path: string, el: HTMLElement) {
				el.setText(path);
			}
			selectSuggestion(path: string) {
				commit(path);
				this.close();
			}
		}(app, input);
		input.addEventListener('change', () => {
			const raw = input.value.trim();
			if (!raw) return commit('');
			const match = paths.find(path => path.toLowerCase() === (raw.toLowerCase().endsWith('.md') ? raw : raw + '.md').toLowerCase());
			if (match) commit(match);
			else {
				text.setValue(chosen || automatic);
				setting.setDesc('Note not found. Kept the previous homepage.');
			}
		});
		input.addEventListener('keydown', event => {
			if (event.key === 'Escape') {
				suggest.close();
				text.setValue(chosen || automatic);
				describe();
			}
		});
	});
	describe();
}

export default class WikiExportPlugin extends Plugin {
	private active?: AbortController;
	private readonly appearance:{choice:Appearance}={choice:'vault'};

	onload() {
		const version = this.manifest.version;
		const appearance=this.appearance;
		const start = () => { void this.runExport(); };
		this.addCommand({ id: 'export-vault', name: 'Export Wiki', callback: start });
		this.addSettingTab(new class extends PluginSettingTab {
			getSettingDefinitions() {
				return [
					{name:'Homepage',render:(row:Setting)=>addHomepage(row,this.app)},
					{name:'Wiki Export v'+version,aliases:['Export Wiki','ZIP'],
						desc:'Save the ZIP outside your vault. Includes standalone files. Export runs offline. Online media is skipped and listed by note in About this wiki. Review vault contents before sharing.',
						render:(row:Setting)=>{ row.addButton(button=>button.setButtonText('Export Wiki').setClass('we-export-button').setCta().onClick(start)); }},
					{name:'Wiki appearance',desc:'Current vault follows Obsidian. Wiki Light and Wiki Dark replace vault styling for this session only.',
						render:(row:Setting)=>this.appearanceRow(row)},
				];
			}
			private appearanceRow(picker:Setting) {
				// Obsidian may attach the setting row only after render returns.
				picker.settingEl.addClass('we-appearance-row');
				const extra=picker.settingEl.createDiv({cls:'we-appearance-extra'});
				const preview=extra.createEl('iframe',{cls:'we-appearance-preview',attr:{sandbox:'',title:'Wiki appearance preview'}});
				preview.hidden=true;
				const sample=extra.createEl('details',{cls:'we-style-sample'});
				sample.createEl('summary',{text:'Show sample style'});
				sample.createEl('p',{text:'Wiki Light CSS for the exported wiki'});
				sample.createEl('pre').createEl('code',{text:wikiLight.trim()});
				function refresh() {
					preview.srcdoc=sampleHtml(appearanceCss(appearance.choice,preview.ownerDocument));
				}
				picker.addDropdown(menu=>menu.addOptions(appearances).setValue(appearance.choice).onChange(value=>{
					if (value==='vault' || value==='light' || value==='dark') appearance.choice=value;
					if (!preview.hidden) refresh();
				})).addButton(button=>button.setButtonText('Preview').onClick(()=>{
					preview.hidden=!preview.hidden;
					button.setButtonText(preview.hidden?'Preview':'Hide preview');
					if (preview.hidden) preview.removeAttribute('srcdoc');
					else refresh();
				}));
				return ()=>{extra.remove();picker.settingEl.removeClass('we-appearance-row');};
			}
		}(this.app, this));
	}

	onunload() {
		this.active?.abort();
	}

	private async runExport() {
		if (this.active) {
			new Notice('An export is already running.');
			return;
		}
		const vault = this.app.vault;
		const control = new AbortController();
		this.active = control;
		let progress: ExportDialog | undefined;
		try {
			const handle=await chooseZip(window,vault.getName()+'-Wiki.zip');
			if(control.signal.aborted) return;
			if(handle&&!handle.name.toLowerCase().endsWith('.zip')) throw new Error('Choose a file name ending in .zip.');
			progress = new ExportDialog(this.app, control);
			progress.open();
			const result=await this.exportTo(handle,control.signal,progress);
			progress.complete(result,result.bytes);
		} catch (error) {
			if (!progress && error instanceof Error && error.name==='AbortError') return;
			if (!progress && !control.signal.aborted) {
				progress = new ExportDialog(this.app,control);
				progress.open();
			}
			progress?.failed(error);
		} finally {
			this.active = undefined;
		}
	}

	async exportTo(handle:Awaited<ReturnType<typeof chooseZip>>, signal = new AbortController().signal, progress?: ExportDialog) {
		const { vault } = this.app;
		const adapter=vault.adapter;
		const media:string[]=[];
		const pending=[''];
		const visited=new Set<string>();
		while(pending.length) {
			signal.throwIfAborted();
			const dir=pending.pop()!;
			if(visited.has(dir)) continue;
			if(dir.split('/').length>128) throw new Error('Vault folder nesting is too deep. Check for linked folders.');
			visited.add(dir);
			const list=await adapter.list(dir);
			const folders=new Set(list.folders);
			for(const path of [...list.files,...list.folders]) {
				if(path.split('/').some(part=>part.startsWith('.'))||path.toLowerCase()===vault.configDir.toLowerCase()) continue;
				outputPath(path);
				if(path.slice(0,path.lastIndexOf('/')+1)!==(dir?dir+'/':'')) throw new Error('Unexpected path: '+path);
				if(folders.has(path)) pending.push(path);
				else if(!/\.md$/i.test(path)) media.push(path);
			}
		}
		const snapshot = await snapshotVault(this.app, path => {
			signal.throwIfAborted();
			progress?.reading(path);
			return Promise.resolve();
		},media);
		signal.throwIfAborted();
		const weights = new Map<string,number>();
		const sizes=new Map(vault.getFiles().map(file=>[file.path,file.stat?.size??0]));
		let total=0;
		let largest=0;
		const largeFiles=new Map<string,File>();
		for (const note of snapshot.notes) {
			const bytes=new TextEncoder().encode(note.markdown).length;
			total+=bytes;
			largest=Math.max(largest,bytes);
			weights.set(outputPath(note.path),2048+Math.ceil(bytes*.6));
		}
		for (const asset of snapshot.attachments) {
			signal.throwIfAborted();
			const bytes=sizes.get(asset) ?? (await adapter.stat(asset))?.size ?? 0;
			total+=bytes;
			largest=Math.max(largest,bytes);
			if(bytes>=1024**3 && progress) {
				const stat=await adapter.stat(asset);
				if(!stat) throw new Error(asset);
				largeFiles.set(asset,await progress.selectLargeFile(asset,bytes,stat.mtime,signal));
			}
			weights.set(outputPath(asset),Math.max(1,Math.ceil(bytes*(needsDownloadCopy(asset,bytes)?(bytes>16777216?2.34:2):1))));
		}
		if (total>1024**3 || largest>100*1024**2) progress?.showLargeExport(total);
		signal.throwIfAborted();
		const skipped=onlineMedia(snapshot.notes);
		if (skipped.length) progress?.showOnlineWarning(skipped.length);
		progress?.prepare(snapshot.notes.length,snapshot.attachments.length,[...weights.values()].reduce((a,b)=>a+b,0));
		const meter=progress ? packingMeter(weights,data=>progress.update(data)) : undefined;
		const images = new Map<string, string>();
		for (const asset of snapshot.attachments) {
			if (!/\.(png|jpe?g|webp|gif|avif|bmp)$/i.test(asset)) continue;
			const url = vault.adapter.getResourcePath(asset).split('?')[0]!;
			images.set(url, relativeHref('wiki.css', outputPath(asset)));
		}
		const css = appearanceCss(this.appearance.choice,document,images);
		const prism = await loadPrism().catch(() => undefined) as Prism | undefined;
		const mermaid = snapshot.notes.some(n => n.markdown.includes('mermaid'))
			? await loadMermaid().catch(() => undefined) as Mermaid | undefined : undefined;
		const rich = await prepareRich(snapshot.notes, signal, prism, mermaid);
		if (snapshot.attachments.some(path => /\.pdf$/i.test(path))) {
			const lib = await loadPdfJs().catch(() => undefined) as PdfLibrary | undefined;
			if (lib) rich.pdf = (path, abort, page) => renderPdf(lib,async()=>{if(((await adapter.stat(path))?.size??Infinity)>128*1024*1024) throw new Error('PDF too large for preview');return adapter.readBinary(path);},abort,page);
		}
		rich.renderDrawing=nativeExporter(this.app);
		rich.drawingWarnings=[];
		rich.onlineMedia=skipped;
		rich.info = exportInfo(this.app, this.manifest, apiVersion, savedHome(this.app));
		const configPath=(rel:string)=>{
			const path=vault.configDir+'/'+rel;
			outputPath(path);
			return path;
		};
		rich.profile=await collectProfile({
			async text(rel) {
				const path=configPath(rel);
				if(((await adapter.stat(path))?.size??Infinity)>4194304) return '';
				return adapter.read(path);
			},
			async names(rel) {
				const list=await adapter.list(configPath(rel));
				return [...list.files,...list.folders].map(path=>path.split('/').pop()!);
			},
		},rich.info,samplePalette(document));
		signal.throwIfAborted();
		const archive=await browserZip(adapter,handle,snapshot,vault.getName(),css,signal,rich,meter,largeFiles,total>=256*1024**2);
		return { ...archive, skipped:skipped.length, count: snapshot.notes.length, drawingWarnings:rich.drawingWarnings, warnings: snapshot.warnings };
	}
}
