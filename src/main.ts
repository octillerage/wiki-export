import { onlineMedia } from './markdown.ts';
import { diskMedia } from './media.ts';
import { nativeExporter } from './excalidraw.ts';
import { ExportDialog } from './export-dialog.ts';
import { packingMeter } from './progress.ts';
import { vaultProfile } from './vault-info.ts';
import { samplePalette } from './palette.ts';
import { configuredHome, exportInfo, findHome, isHomeCandidate } from './home.ts';
import { rasterize, type PdfLibrary } from './pdf.ts';
import { outputPath, relativeHref } from './paths.ts';
import { prepareRich, type Prism, type Mermaid } from './rich.ts';
import { AbstractInputSuggest, type App, apiVersion, loadPdfJs, loadPrism, loadMermaid, FileSystemAdapter, Notice, Plugin, PluginSettingTab, Setting } from 'obsidian';
import { constants } from 'node:fs';
import { access, realpath, stat } from 'node:fs/promises';
import { win32 } from 'node:path';
import { homedir } from 'node:os';
import { exportZip, zipTarget, selectedZip, needsDownloadCopy } from './archive.ts';
import { sourceFile } from './destination.ts';
import { snapshotVault } from './plan.ts';
import { appearances, appearanceCss, sampleHtml, wikiLight, type Appearance } from './appearance.ts';

type SaveDialog = {
	showSaveDialog(options: { defaultPath: string; filters: { name: string; extensions: string[] }[] }): Promise<{ canceled: boolean; filePath?: string }>;
};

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
						desc:'Includes standalone files. Export runs offline. Online media is skipped and listed by note in About this wiki. Review vault contents before sharing.',
						render:(row:Setting)=>{ row.addButton(button=>button.setButtonText('Export Wiki').setClass('we-export-button').setCta().onClick(start)); }},
					{name:'Wiki appearance',desc:'Current vault follows Obsidian. Wiki Light and Wiki Dark replace vault styling for this session only.',
						render:(row:Setting)=>this.appearanceRow(row)},
				];
			}
			private appearanceRow(picker:Setting) {
				const extra=picker.settingEl.createDiv();
				picker.settingEl.after(extra);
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
				return ()=>extra.remove();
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
		if (!(vault.adapter instanceof FileSystemAdapter) || process.platform !== 'win32') {
			new Notice('Export requires a Windows file system vault.');
			return;
		}
		const control = new AbortController();
		this.active = control;
		let progress: ExportDialog | undefined;
		try {
			const {dialog,app} = (window.require('electron') as {remote:{dialog:SaveDialog;app?:{getPath(name:string):string}}}).remote;
			let folder=homedir();
			for (const name of ['downloads','documents']) {
				try {
					const candidate=app?.getPath(name) || win32.join(homedir(),name==='downloads'?'Downloads':'Documents');
					if (!(await stat(candidate)).isDirectory()) continue;
					await access(candidate,constants.W_OK);
					folder=candidate;
					break;
				} catch {
					// A redirected Windows folder may be offline.
				}
			}
			const selection = await dialog.showSaveDialog({
				defaultPath: win32.join(folder,vault.getName()+'-Wiki.zip'),
				filters: [{ name: 'ZIP archive', extensions: ['zip'] }],
			});
			if (selection.canceled || !selection.filePath || control.signal.aborted) return;
			progress = new ExportDialog(this.app, control);
			progress.open();
			const result = await this.exportTo(selection.filePath, control.signal, progress, true);
			const bytes = await stat(result.target).then(file=>file.size).catch(()=>undefined);
			progress.complete(result,bytes);
		} catch (error) {
			if (!progress && !control.signal.aborted) {
				progress = new ExportDialog(this.app,control);
				progress.open();
			}
			progress?.failed(error);
		} finally {
			this.active = undefined;
		}
	}

	async exportTo(destination: string, signal = new AbortController().signal, progress?: ExportDialog, nativeSave=false) {
		const { vault } = this.app;
		if (!(vault.adapter instanceof FileSystemAdapter)) throw new Error('File system vault required.');
		const root = await realpath(vault.adapter.getBasePath());
		const targetPath=await zipTarget(root, destination);
		const selection=nativeSave ? await selectedZip(targetPath) : undefined;
		signal.throwIfAborted();
		const snapshot = await snapshotVault(this.app, async path => {
			signal.throwIfAborted();
			progress?.reading(path);
			await sourceFile(root, path);
		},await diskMedia(root,vault.configDir,signal));
		signal.throwIfAborted();
		const weights = new Map<string,number>();
		const sizes=new Map(vault.getFiles().map(file=>[file.path,file.stat?.size??0]));
		let total=0;
		let largest=0;
		for (const note of snapshot.notes) {
			const bytes=Buffer.byteLength(note.markdown);
			total+=bytes;
			largest=Math.max(largest,bytes);
			weights.set(outputPath(note.path),2048+Math.ceil(bytes*.6));
		}
		for (const asset of snapshot.attachments) {
			signal.throwIfAborted();
			const bytes=sizes.get(asset) ?? (await stat(await sourceFile(root,asset))).size;
			total+=bytes;
			largest=Math.max(largest,bytes);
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
			if (lib) rich.pdf = (path, abort, page) => rasterize(lib, path, abort, page);
		}
		rich.renderDrawing=nativeExporter(this.app);
		rich.drawingWarnings=[];
		rich.onlineMedia=skipped;
		rich.info = exportInfo(this.app, this.manifest, apiVersion, savedHome(this.app));
		rich.profile = await vaultProfile(root, vault.configDir, rich.info, samplePalette(document));
		signal.throwIfAborted();
		meter?.start('Checking destination');
		const target = await exportZip(root, destination, snapshot, vault.getName(), css, signal, rich, meter, selection);
		return { target, skipped:skipped.length, count: snapshot.notes.length, drawingWarnings:rich.drawingWarnings, warnings: snapshot.warnings };
	}
}
