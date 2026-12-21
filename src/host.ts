import type { TFile as ObsidianFile, Vault as ObsidianVault, MetadataCache, CachedMetadata } from 'obsidian';

export type TFile = {
	readonly path: string;
};

export type Vault = {
	getFiles(): readonly TFile[];
};

export type DiscoveryResult = {
	notes: string[];
	attachments: string[];
};

export function discoverFiles(vault: Vault): DiscoveryResult {
	const files = vault.getFiles();
	const notes: string[] = [];
	const attachments: string[] = [];

	for (const file of files) {
		if (file.path.toLowerCase().endsWith('.md')) {
			notes.push(file.path);
		} else {
			attachments.push(file.path);
		}
	}

	return { notes, attachments };
}

export type ObsidianApp = {
	vault: Pick<ObsidianVault, 'cachedRead'>;
	metadataCache: Pick<MetadataCache, 'getFileCache'>;
};

export async function readNote(app: ObsidianApp, file: ObsidianFile): Promise<{ path: string; markdown: string; metadata: CachedMetadata | null }> {
	const markdown = await app.vault.cachedRead(file);
	const metadata = app.metadataCache.getFileCache(file);
	return {
		path: file.path,
		markdown,
		metadata: metadata ? structuredClone(metadata) : null,
	};
}

export function resolveTarget(cache: Pick<MetadataCache, 'getFirstLinkpathDest'>, sourcePath: string, link: string): string | null {
	if (!link) {
		return null;
	}

	const [linkpath] = link.split('#');

	if (!linkpath) {
		return sourcePath;
	}

	const file = cache.getFirstLinkpathDest(linkpath, sourcePath);
	return file ? file.path : null;
}

export function collectReferences(
	cache: Pick<MetadataCache, 'getFirstLinkpathDest'>,
	sourcePath: string,
	metadata: CachedMetadata | null,
) {
	const references: { link: string; embedded: boolean; target: string | null }[] = [];
	const warnings: { sourcePath: string; link: string }[] = [];

	for (const kind of ['links', 'embeds'] as const) {
		for (const { link } of metadata?.[kind] ?? []) {
			if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(link.trimStart())) continue;
			const target = resolveTarget(cache, sourcePath, link);
			references.push({ link, embedded: kind === 'embeds', target });
			if (target === null) warnings.push({ sourcePath, link });
		}
	}
	return { references, warnings };
}
