import { readFile, readdir, stat, realpath } from 'node:fs/promises';
import { win32 } from 'node:path';
import { sourceFile } from './destination.ts';
import type { ExportInfo } from './home.ts';

type Fields = Record<string, unknown>;
const object = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string' && value.length < 240 && !Array.from(value).some(c => c.charCodeAt(0)<32) &&
	!/(?:[a-z]:[\\/]|\/\/|\\{2}|(?:^|\/)\.\.(?:\/|$)|^\/(?:Users|home|etc|var)\/|@|(?:key|token|secret|password)\s*[=:]|[a-z0-9_-]{48,})/i.test(value);
const scalar = (v: unknown) => typeof v === 'boolean' || typeof v === 'number' || text(v);
const filePart = (value: unknown): value is string => text(value) && !!value && !/[\\/<>:"|?*]/.test(value) && !/^\./.test(value);
const pluginId = (s: string) => /^[a-z0-9][a-z0-9_.-]{0,95}$/i.test(s);
const fields = (v: Fields, keys: string) => Object.fromEntries(keys.split(' ').filter(k => Object.prototype.hasOwnProperty.call(v,k) && scalar(v[k])).map(k => [k,v[k]]));

const vaultKeys: Record<string,string> = {
	appearance: 'theme cssTheme accentColor baseFontSize baseFontSizeAction interfaceFontFamily textFontFamily monospaceFontFamily translucent translucency nativeMenus showRibbon showViewHeader showTabTitle useNativeFrame frameStyle showInlineTitle showStatusBar',
	app: 'legacyEditor livePreview alwaysUpdateLinks newFileLocation attachmentFolderPath newFileFolderPath showFrontmatter spellcheck promptDelete defaultViewMode fileSortOrder foldHeading foldIndent openBehavior readableLineLength showLineNumber showIndentGuide strictLineBreaks useTab tabSize autoPairBrackets autoPairMarkdown autoConvertHtml vimMode useMarkdownLinks newLinkFormat showUnsupportedFiles trashOption propertiesInDocument showInlineTitle showRibbon rightToLeft showCurrentLine highlightLine spellcheckLanguages readableLineLength autoFoldFrontmatter',
	graph: 'showTags showAttachments hideUnresolved showOrphans showArrow textFadeMultiplier nodeSizeMultiplier lineSizeMultiplier centerStrength repelStrength linkStrength linkDistance scale close collapse-filter collapse-color-groups collapse-display collapse-forces',
	'daily-notes': 'folder template format autorun',
	templates: 'folder dateFormat timeFormat',
	switcher: 'showExistingOnly showAttachments showAllFileTypes',
	backlink: 'backlinkInDocument',
	'file-explorer': 'sortOrder autoReveal',
	'page-preview': 'previewMode editor preview',
	'outgoing-link': 'showUnresolved',
	'word-count': 'showWordCount showCharacterCount',
	'zk-prefixer': 'folder format template',
	'footnotes': 'autoNumber'
};
const plugins: Record<string,string> = {
	calendar: 'shouldConfirmBeforeCreate weekStart wordsPerDot showWeeklyNote weeklyNoteFormat weeklyNoteTemplate weeklyNoteFolder localeOverride',
	'table-editor-obsidian': 'formatType showRibbonIcon bindEnter bindTab',
	'folder-note-plugin': 'folderNoteHide folderNoteType folderNoteName folderNoteKey folderNoteAutoRename folderDelete2Note',
	dataview: 'renderNullAs taskCompletionTracking taskCompletionText warnOnEmptyResult refreshEnabled refreshInterval defaultDateFormat defaultDateTimeFormat maxRecursiveRenderDepth tableIdColumnName tableGroupColumnName allowHtml inlineQueryPrefix inlineJsQueryPrefix inlineQueriesInCodeblocks prettyRenderInlineFields',
	'templater-obsidian': 'command_timeout templates_folder auto_jump_to_cursor enable_folder_templates syntax_highlighting enable_ribbon_icon',
	'obsidian-excalidraw-plugin': 'folder embedUseExcalidrawFolder templateFilePath compress autosave autosaveInterval drawingFilenamePrefix drawingEmbedPrefixWithFilename drawingFilnameEmbedPostfix drawingFilenameDateTime useExcalidrawExtension displaySVGInPreview displayExportedImageIfAvailable previewMatchObsidianTheme width isLeftHanded matchTheme matchThemeAlways matchThemeTrigger defaultMode defaultPenMode zoomToFitOnResize zoomToFitMaxLevel linkPrefix hoverPreviewWithoutCTRL linkOpacity openInAdjacentPane openInMainWorkspace showLinkBrackets allowCtrlClick forceWrap pageTransclusionCharLimit wordWrappingDefault pngExportScale exportWithTheme exportWithBackground exportPaddingSVG keepInSync autoexportSVG autoexportPNG autoExportLightAndDark autoexportExcalidraw embedType embedWikiLink syncExcalidraw experimentalFileType experimentalFileTag experimentalLivePreview experimentalEnableFourthFont experimantalFourthFont fieldSuggester compatibilityMode imageElementNotice mdSVGwidth mdSVGmaxHeight mdFont mdFontColor mdBorderColor defaultTrayMode showReleaseNotes showNewVersionNotification',
	'obsidian-minimal-settings': 'lightStyle darkStyle lightScheme darkScheme matchSystem accentColor fontSize normalWidth wideWidth lineHeight lineWidth focusMode colorfulHeadings colorfulActiveStates readableLineLength',
	'style-settings': '', 'obsidian-style-settings': ''
};

export function preferences(id: string, data: Fields) {
	const result = fields(data, Object.prototype.hasOwnProperty.call(plugins,id) ? plugins[id]! : Object.prototype.hasOwnProperty.call(vaultKeys,id) ? vaultKeys[id]! : '');
	if (id === 'app' && object(data.pdfExportSettings)) result.pdfExportSettings = fields(data.pdfExportSettings,'includeName pageSize landscape margin downscalePercent');
	if (id === 'app' && Array.isArray(data.spellcheckLanguages)) result.spellcheckLanguages = data.spellcheckLanguages.filter(text);
	if (id === 'appearance' && Array.isArray(data.enabledCssSnippets)) result.enabledCssSnippets = data.enabledCssSnippets.filter(filePart);
	if (id === 'graph' && Array.isArray(data.colorGroups)) {
		result.colorGroups = data.colorGroups.filter(object).flatMap(group => {
			if (!object(group.color) || typeof group.color.rgb !== 'number') return [];
			return [{color:fields(group.color,'rgb a'), ...(text(group.query) && /^(?:tag:|path:)[\w# ./-]+$/i.test(group.query) ? {query:group.query} : {})}];
		});
	}
	if (id === 'templater-obsidian' && Array.isArray(data.folder_templates)) {
		result.folder_templates = data.folder_templates.filter(object).filter(t => text(t.folder) && text(t.template)).map(t => fields(t,'folder template'));
	}
	if (id === 'templater-obsidian' && Array.isArray(data.enabled_templates_hotkeys)) result.enabled_templates_hotkeys = data.enabled_templates_hotkeys.filter(text);
	if (id === 'hotkeys') {
		for (const [key,v] of Object.entries(data)) {
			if (!text(key) || !/^[\w-]+(?::[\w ./-]+)?$/.test(key) || !Array.isArray(v)) continue;
			const bindings = v.filter(object).filter(x => text(x.key) && x.key.length < 32 && Array.isArray(x.modifiers) && x.modifiers.every((m: unknown) => typeof m === 'string' && ['Alt','Shift','Mod','Ctrl','Meta'].includes(m)));
			if (bindings.length === v.length && key !== '__proto__') result[key] = bindings.map(x => ({key:x.key, modifiers:x.modifiers}));
		}
	}
	if (id === 'style-settings' || id === 'obsidian-style-settings') {
		for (const [k,v] of Object.entries(data)) {
			if (/^[\w.-]+@@[\w.-]+$/.test(k) && !/token|secret|key|password|url|script/i.test(k) && scalar(v) &&
				(typeof v !== 'string' || /^[\w #.,%()+-]{1,90}$/.test(v))) result[k] = v;
		}
	}
	return result;
}

function panes(data: Fields) {
	const layout: Fields = {};
	for (const side of ['left','main','right']) {
		const pane = data[side];
		if (!object(pane)) continue;
		const views: string[] = [];
		function visit(node: Fields, depth: number) {
			if (depth > 12) return;
			if (object(node.state) && typeof node.state.type === 'string' && pluginId(node.state.type)) views.push(node.state.type);
			if (Array.isArray(node.children)) for (const child of node.children.filter(object)) visit(child,depth+1);
		}
		visit(pane,0);
		layout[side] = {...fields(pane,'width collapsed direction'),views:[...new Set(views)]};
	}
	return layout;
}

export async function vaultProfile(root: string, folder: string, info: ExportInfo, palette: Record<string,string>) {
	const dir = win32.join(root,folder);
	const files: Record<string, Fields | string | string[]> = {};
	const notes: string[] = [];
	const manual: string[] = [];
	async function read(rel: string) {
		try {
			const file = await sourceFile(root,folder + '/' + rel);
			if (file.toLowerCase() !== win32.join(dir,rel).toLowerCase() || (await stat(file)).size > 4194304) {
				notes.push(rel + ' skipped (linked or oversized).');
				return '';
			}
			return (await readFile(file,'utf8')).replace(/^\uFEFF/,'');
		} catch { return ''; }
	}
	async function json(rel: string) {
		const value = await read(rel);
		if (value) try {
			const parsed: unknown = JSON.parse(value);
			if (object(parsed)) return parsed;
		} catch { notes.push(rel + ' could not be parsed.'); }
		return {};
	}
	async function list(rel: string) {
		try {
			const path = win32.join(dir,rel);
			if ((await realpath(path)).toLowerCase() !== path.toLowerCase()) return [];
			return (await readdir(path)).filter(filePart).sort();
		} catch { return []; }
	}
	const record = (file: string, id: string, raw: Fields) => {
		const safe = preferences(id,raw);
		if (Object.keys(safe).length) files[file] = safe;
		if (id==='graph' && raw.search==='') safe.search = '';
		const count = Object.keys(raw).length - Object.keys(safe).length;
		if (count > 0) notes.push(file + ' omitted ' + count + ' unlisted top-level fields.');
		return safe;
	};
	for (const id of [...Object.keys(vaultKeys),'hotkeys']) {
		const file = id + '.json';
		record(file,id,await json(file));
	}
	const appearance = files['appearance.json'] as Fields | undefined ?? {};
	const theme = filePart(appearance.cssTheme) ? appearance.cssTheme : '';
	const manifest = theme ? fields(await json('themes/'+theme+'/manifest.json'),'name version minAppVersion author') : {};
	const enabled = Array.isArray(appearance.enabledCssSnippets) ? appearance.enabledCssSnippets : [];
	const snippets = (await list('snippets')).filter(name => name.endsWith('.css'));
	for (const name of snippets) {
		const file = 'snippets/'+name;
		const css = (await read(file)).replace(/\/\*[\s\S]*?\*\//g,'').trim();
		if (css && css.length < 64000 && !/(?:url\s*\(|@import|@font-face|image-set|expression\s*\(|https?:|file:|data:|\\|<|(?:token|password|secret)\s*:)/i.test(css)) files[file] = css;
		else notes.push(file+' listed only. Review its source separately.');
	}
	const community = info.community.map(p => ({...p}));
	const requirements: Record<string,Fields> = {};
	for (const id of await list('plugins')) {
		if (!pluginId(id) || community.some(p => p.id === id)) continue;
		const m = await json('plugins/'+id+'/manifest.json');
		if (m.id === id) community.push({id,name:text(m.name)?m.name:id,version:text(m.version)?m.version:'',enabled:undefined});
	}
	const enabledList = await read('community-plugins.json');
	let active: string[] = [];
	try { const parsed: unknown = JSON.parse(enabledList || '[]'); if (Array.isArray(parsed)) active = parsed.filter((s): s is string => typeof s === 'string' && pluginId(s)); } catch { notes.push('Community enablement unavailable.'); }
	for (const plugin of community) {
		const id = plugin.id;
		if (!pluginId(id)) continue;
		if (plugin.enabled === undefined && enabledList) plugin.enabled = active.includes(id);
		requirements[id] = fields(await json('plugins/'+id+'/manifest.json'),'author minAppVersion isDesktopOnly');
		if (!Object.prototype.hasOwnProperty.call(plugins,id)) continue;
		const file = 'plugins/'+id+'/data.json';
		const raw = await json(file);
		record(file,id,raw);
		const switches = id === 'templater-obsidian' ? ['enable_system_commands','trigger_on_file_creation'] : id === 'dataview' ? ['enableDataviewJs','enableInlineDataviewJs'] : [];
		for (const k of switches) if (typeof raw[k] === 'boolean') manual.push(plugin.name+' / '+k+' = '+String(raw[k]));
	}
	files['community-plugins.json'] = community.filter(p=>p.enabled && pluginId(p.id)).map(p=>p.id);
	const core = await json('core-plugins.json');
	for (const p of info.core) if (p.enabled !== undefined) core[p.name] = p.enabled;
	files['core-plugins.json'] = Object.fromEntries(Object.entries(core).filter(([k,v])=>pluginId(k)&&typeof v==='boolean'));
	const desktop = panes(await json('workspace.json'));
	const mobile = panes(await json('workspace-mobile.json'));
	return {versions:{obsidian:info.obsidian,exporter:info.exporter,version:info.version},requirements,theme,manifest,appearance,community,core:files['core-plugins.json'],palette,files,notes,manual,desktop,mobile,
		snippets:snippets.map(name=>({name,enabled:enabled.includes(name.slice(0,-4))}))};
}
export type VaultProfile = Awaited<ReturnType<typeof vaultProfile>>;
