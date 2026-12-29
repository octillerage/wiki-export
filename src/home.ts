import type { Snapshot } from './markdown.ts';

type PluginDetails = { name?: string; version?: string };
type PluginRegistry = {
	plugins?: {
		manifests?: Record<string, PluginDetails>;
		enabledPlugins?: Set<string>;
		plugins?: { homepage?: { settings?: { homepage?: unknown } } };
	};
	internalPlugins?: { plugins?: Record<string, { enabled?: boolean }> };
};

export function configuredHome(app: object) {
	const path = (app as PluginRegistry).plugins?.plugins?.homepage?.settings?.homepage;
	return typeof path === 'string' ? path : undefined;
}

export function exportInfo(app: object, plugin: {name: string; version: string}, obsidian: string, selected?: string, now = new Date()) {
	const { plugins, internalPlugins } = app as PluginRegistry;
	const exportedAt = now.toISOString();
	const community = Object.entries(plugins?.manifests ?? {}).map(([id, manifest]) => ({
		id, name: manifest.name || id, version: manifest.version ?? '', enabled: plugins?.enabledPlugins?.has(id),
	})).sort((a, b) => a.name.localeCompare(b.name));
	const core = Object.entries(internalPlugins?.plugins ?? {}).map(([id, item]) => ({
		name: id, version: '', enabled: item.enabled,
	})).sort((a, b) => a.name.localeCompare(b.name));
	return {
		exporter: plugin.name, version: plugin.version, obsidian, community, core,
		configured: configuredHome(app), selected, exportedAt,
		exportedLocal: now.toLocaleString('en-US', {
			year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'shortOffset',
		}),
	};
}

export type ExportInfo = ReturnType<typeof exportInfo>;

type HomeNote = Pick<Snapshot['notes'][number], 'path' | 'metadata'>;

export function isHomeCandidate(note: HomeNote) {
	return !/\.excalidraw\.md$/i.test(note.path) && !note.metadata?.frontmatter?.['excalidraw-plugin'];
}

export function findHome<T extends HomeNote>(notes: T[], vault: string, configured?: string, selected?: string) {
	const possible = notes.filter(isHomeCandidate);
	const pinned = selected && possible.find(n => n.path === selected);
	if (pinned) return pinned;
	const marked = possible.filter(n => n.metadata?.frontmatter?.['wiki-home'] === true);
	if (marked.length === 1) return marked[0];
	const key = (value: string) => value.normalize().toLowerCase().replace(/\.md$/, '');
	const byPath = new Map(possible.map(note => [key(note.path), note]));
	if (configured) {
		const chosen = byPath.get(key(configured.trim()));
		if (chosen) return chosen;
	}
	for (const name of ['Home', 'Index', 'Homepage', 'Start Here', 'Dashboard', vault, 'README', 'Welcome']) {
		const match = byPath.get(key(name));
		if (match) return match;
	}
	// A single root landing page may have a sorting prefix and a vault-specific title.
	const named = possible.filter(note => !note.path.includes('/') &&
		/(?:^|[ _-])(?:home|homepage|start here)$/i.test(key(note.path)));
	if (named.length === 1) return named[0];
	const nested = possible.filter(note => /\/(?:home|homepage|start here)\.md$/i.test(note.path));
	if (nested.length === 1) return nested[0];
	return possible.length === 1 ? possible[0] : undefined;
}
