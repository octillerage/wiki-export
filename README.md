# Wiki Export for Obsidian

[![Download latest plugin ZIP](docs/download.svg)](https://github.com/octillerage/wiki-export/releases/latest/download/wiki-export.zip)

**[Download latest here](https://github.com/octillerage/wiki-export/releases/latest/download/wiki-export.zip)** · [All releases](https://github.com/octillerage/wiki-export/releases) · [Installation guide](#install)

**Turn an Obsidian vault into a searchable wiki that opens offline.** Send one ZIP. Your reader extracts it and opens **Open Wiki.html** in a browser. They can follow links, preview PDFs and explore the graph without installing Obsidian or running a server.

**Windows desktop** · **Obsidian 1.14.4+** · **v0.3.11 beta**

[Install](#install) · [Export a wiki](#export-a-wiki) · [Explore the graph](#explore-the-graph) · [Supported themes](#supported-themes) · [Build from source](#build-from-source)

## Default wiki view

A sample Obsidian vault exported without a community theme.

![A sample coastal field guide in the offline reader with folders, linked notes and a checklist](docs/base-reader.png)

![Graph of the same 16 notes in the default offline reader](docs/base-graph.png)

## What travels with your wiki

- **Navigation** — Browse the folder tree, follow internal links and jump back through backlinks.
- **Search** — Find a title in the sidebar or open full search for previews, folders and tags.
- **Rich notes** — Read callouts, checklists and equations alongside images, drawings and PDFs.
- **Appearance** — Keep sampled colors and typography. Theme details and dynamic plugin views can differ from Obsidian.

## Install

1. [Download wiki-export.zip](https://github.com/octillerage/wiki-export/releases/latest/download/wiki-export.zip) from the latest release. The GitHub source archives are for developers.
2. Close Obsidian. Extract the **wiki-export** folder into `.obsidian/plugins/` inside your vault.
3. Confirm that `.obsidian/plugins/wiki-export/main.js` exists. Reopen Obsidian and enable **Wiki Export** under **Settings → Community plugins**.

## Export a wiki

1. In **Settings → Wiki Export**, choose a homepage or leave automatic detection on.
2. Select **Export Wiki**. Save the ZIP outside your vault on a local Windows drive that supports hard links.
3. Follow packing progress in the export dialog. When it finishes, review unresolved links or choose **Show in folder** to locate your ZIP.
4. Extract the entire ZIP into a new folder. Open **Open Wiki.html** and keep the extracted files together.

> [!IMPORTANT]
> **Review the export before sharing.** The homepage only sets the starting page. Other notes, unlinked images, PDFs, original drawings and linked attachments can be included. **About this wiki** also lists installed plugins, versions and selected settings. For a limited audience, export from a separate vault containing only material you want to share.

Open **About this wiki** to see note and attachment counts, theme and color scheme. Expand **Storage and largest files** to see how much space previews and offline downloads use.

## Explore the graph

Open **Graph** from any note. Larger dots have more connections. Select a note in the list or click a dot, then choose **Show links** to see its immediate neighbors. Click the selected dot to open the note. **Show all** restores your previous search.

## Build from source

Use Node.js 24 and npm on Windows. Run these commands from the repository root.

```powershell
npm ci
npm run check
```

The check runs lint, tests and a production build. Copy `main.js`, `manifest.json` and `styles.css` into your vault’s `.obsidian/plugins/wiki-export/` folder. Test in a disposable vault first.

## Feedback and support

[Bug report](https://github.com/octillerage/wiki-export/issues/new?template=01-bug.yml) · [Feature request](https://github.com/octillerage/wiki-export/issues/new?template=02-feature.yml) · [Theme support request](https://github.com/octillerage/wiki-export/issues/new?template=03-theme.yml)

[Check existing issues](https://github.com/octillerage/wiki-export/issues) before opening a new one. Reports are public. Use example notes and remove private details from screenshots.

## Supported themes

Wiki Export samples colors and typography from your vault. The following theme also has dedicated styling for the offline reader.

### 1. Retroma Dark

The same coastal field guide with color-coded folders, outlined panels and a dark background.

![Coastal field guide with Retroma Dark styling](docs/reader.png)

![The same graph with Retroma Dark styling](docs/graph.png)

**More themes to come.**

---

[License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.txt)
