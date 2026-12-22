# Wiki Export for Obsidian

[![Download latest plugin ZIP](docs/download.svg)](https://github.com/octillerage/wiki-export/releases/latest/download/wiki-export.zip)

**[Download latest here](https://github.com/octillerage/wiki-export/releases/latest/download/wiki-export.zip)** · [All releases](https://github.com/octillerage/wiki-export/releases) · [Installation guide](#install)

**Turn an Obsidian vault into a searchable wiki that opens offline.** Send one ZIP. Your reader extracts it and opens **Open Wiki.html** in a browser. They can follow links, preview PDFs and explore the graph without installing Obsidian or running a server.

**Windows desktop** · **Obsidian 1.14.4+** · **[v0.3.14](https://github.com/octillerage/wiki-export/releases/tag/0.3.14)**

## What’s new in 0.3.14

- **Sticky navigation.** Quick search, Search notes and Graph stay within reach on long notes. Toolbar buttons sit together on the left. Closing Graph keeps your reading position.
- **Tables.** Headers stay on one line. Wide tables scroll horizontally, and print layouts wrap text to fit the page.
- **Scanned PDFs.** Blank previews get a second rendering pass with different image decoding settings and a higher image limit. The completion window groups blank page numbers by file and flags missing previews. The original PDFs remain available.
- **Excalidraw.** The fallback renderer can use referenced PDF pages behind annotations. It handles cropped and mirrored images, corrects rotated bounds and skips saved previews older than a resolved background PDF.
- **Files copied into the vault.** Turn on **Include unindexed media** in **Settings → Wiki Export** before using the export button there to scan for additional images, PDFs and drawings. This option is off by default and can include files ignored by Obsidian. Review the export before sharing.
- **Windows.** Standalone network paths beginning with two backslashes have a **Copy path** button. Copying does not open the share. Locked ZIP destinations now show recovery steps.

[Release notes and compatibility](https://github.com/octillerage/wiki-export/releases/tag/0.3.14) · [Install](#install) · [Export a wiki](#export-a-wiki) · [Explore the graph](#explore-the-graph) · [Supported themes](#supported-themes) · [Build from source](#build-from-source)

## Install

1. [Download wiki-export.zip](https://github.com/octillerage/wiki-export/releases/latest/download/wiki-export.zip) from the latest release. The GitHub source archives are for developers.
2. Close Obsidian. Extract the **wiki-export** folder into `.obsidian/plugins/` inside your vault.
3. Confirm that `.obsidian/plugins/wiki-export/main.js` exists. Reopen Obsidian and enable **Wiki Export** under **Settings → Community plugins**.

## Export a wiki

### 1. Choose a homepage

Open **Settings → Wiki Export**. Keep the detected homepage or type a note name to choose another. Click **Export Wiki** and save the ZIP outside your vault on a local Windows drive that supports hard links.

![Illustration of Wiki Export settings with the Homepage field and Export Wiki button](docs/settings.png)

### 2. Follow the export

The progress window shows how many files are packed, the estimated ZIP size and the time remaining. You can cancel while it packs. When it finishes, review any unresolved links and click **Show in folder** to find the ZIP.

![Example of the packing dialog showing file count, estimated size, time remaining and Cancel export](docs/packing.png)

*These setup illustrations use sample data. The layout may vary with your Obsidian theme.*

### 3. Open and share

Extract the entire ZIP into a new folder and open **Open Wiki.html**. To share the wiki, send the ZIP and ask your reader to extract it before opening the homepage.

> [!IMPORTANT]
> **Review the export before sharing.** The homepage only sets the starting page. Other notes, unlinked images, PDFs, original drawings and linked attachments can be included. **About this wiki** also lists installed plugins, versions and selected settings. For a limited audience, export from a separate vault containing only material you want to share.

## Default wiki view

Explore the same fictional Coastal Atlas vault in light and dark. Click any preview to enlarge it.

| Light | Dark |
| --- | --- |
| [![Coastal field guide with folder navigation, links and a checklist in light mode](docs/base-reader.png)](docs/base-reader.png) | [![Coastal field guide with folder navigation, links and a checklist in dark mode](docs/dark-reader.png)](docs/dark-reader.png) |

### Search notes

Use quick search in the top bar for instant matches. Open **Search notes** for longer previews and filters by folder or tag.

| Light | Dark |
| --- | --- |
| [![Search results for tide with highlighted matches and folder filters in light mode](docs/base-search.png)](docs/base-search.png) | [![Search results for tide with highlighted matches and folder filters in dark mode](docs/dark-search.png)](docs/dark-search.png) |

## Explore the graph

In the exported wiki, click **Graph** next to the vault name. It’s built in, so readers don’t need a separate plugin.

Larger dots have more connections. Select a note in the list or click a dot, then choose **Show links** to see its immediate neighbors. Click the selected dot to open the note. **Show all** restores your previous search.

| Light | Dark |
| --- | --- |
| [![Interactive graph of the 16 sample notes in light mode](docs/base-graph.png)](docs/base-graph.png) | [![Interactive graph of the 16 sample notes in dark mode](docs/dark-graph.png)](docs/dark-graph.png) |

## What travels with your wiki

- **Navigation** — Browse the folder tree, follow internal links and jump back through backlinks.
- **Search** — Find a title in the top bar or open full search for previews, folders and tags.
- **Rich notes** — Read callouts, checklists and equations alongside images, drawings and PDFs.
- **Appearance** — Keep sampled colors and typography. Theme details and dynamic plugin views can differ from Obsidian.

Open **About this wiki** to see note and attachment counts, theme and color scheme. Expand **Storage and largest files** to see how much space previews and offline downloads use.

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
