# Wiki Export for Obsidian

[![Download latest plugin ZIP](docs/download.svg)](https://github.com/octillerage/wiki-export/releases/latest/download/wiki-export.zip)

**[Download latest here](https://github.com/octillerage/wiki-export/releases/latest/download/wiki-export.zip)** · [All releases](https://github.com/octillerage/wiki-export/releases) · [Installation guide](#install)

**Turn an Obsidian vault into a searchable wiki that opens offline.** Send one ZIP. Your reader extracts it and opens **Open Wiki.html** in a browser. They can follow links, preview PDFs and explore the graph without installing Obsidian or running a server.

**Windows desktop** · **Obsidian 1.14.4+** · **[v0.4.16](https://github.com/octillerage/wiki-export/releases/tag/0.4.16)**

## Install

1. [Download wiki-export.zip](https://github.com/octillerage/wiki-export/releases/latest/download/wiki-export.zip) from the latest release. The GitHub source archives are for developers.
2. Close Obsidian. Extract the **wiki-export** folder into `.obsidian/plugins/` inside your vault.
3. Confirm that `.obsidian/plugins/wiki-export/main.js` exists. Reopen Obsidian and enable **Wiki Export** under **Settings → Community plugins**.

## Export a wiki

### 1. Choose a homepage and appearance

Open **Settings → Wiki Export**. Keep the detected homepage or type a note name to choose another. The plugin remembers your homepage for this vault.

Keep **Current vault** to follow your theme, or choose **Wiki Light** or **Wiki Dark** for a consistent appearance. **Preview** shows a sample without exporting. Presets reset when you reload the plugin.

Click **Export Wiki** and save the ZIP outside your vault on a local Windows drive that supports hard links.

![Illustration of Wiki Export settings with the Homepage field and Export Wiki button](docs/settings.png)

### 2. Follow the export

The progress window shows how many files are packed, the estimated ZIP size and the time remaining. Large exports start automatically. Click **Cancel export** or **×** to stop packing. Clicking outside leaves the window open. When it finishes, review any unresolved links and click **Show in folder** to find the ZIP.

![Example of the packing dialog showing file count, estimated size, time remaining and Cancel export](docs/packing.png)

*These setup illustrations use sample data. The layout may vary with your Obsidian theme.*

### 3. Open and share

Extract the entire ZIP into a new folder and open **Open Wiki.html**. To share the wiki, send the ZIP and ask your reader to extract it before opening the homepage.

> [!IMPORTANT]
> **Review the export before sharing.** The homepage only sets the starting page. Other notes and standalone files, including documents ignored by Obsidian, can be included. **About this wiki** also lists installed plugins, versions and selected settings. For a limited audience, export from a separate vault containing only material you want to share.

## See what’s new in 0.4.16

Offline downloads now use isolated save pages. **Show in folder** uses Windows directly. If Explorer opens in the background, check the taskbar. This release also updates the math and Markdown libraries.

[Full release notes](https://github.com/octillerage/wiki-export/releases/tag/0.4.16) · [Search](#advanced-search) · [Graph](#explore-the-graph) · [Supported themes](#supported-themes)

### Wiki Light and Wiki Dark

Explore the same fictional Coastal Atlas vault in light and dark. Click any preview to enlarge it.

| Light | Dark |
| --- | --- |
| [![Coastal field guide with folder navigation, links and a checklist in light mode](docs/base-reader.png)](docs/base-reader.png) | [![Coastal field guide with folder navigation, links and a checklist in dark mode](docs/dark-reader.png)](docs/dark-reader.png) |

### Contents and links

Use **Contents** to jump to a heading. Switch to **Links** to follow a reference or spot a note mentioned by name without a link. **Search this page** filters the selected list. On desktop, the note scrolls independently of both sidebars.

[![Coastal Atlas in Wiki Dark with the Links panel showing six links and two unlinked mentions](docs/dark-links.png)](docs/dark-links.png)

### Files without a note

Open a PDF, picture, or video straight from the sidebar. File badges identify the format. PDFs scroll inside their preview, images support zoom and pan, and media playback depends on the browser and codec. Open **Files** at the bottom to see which files notes reference and which stand alone.

### Advanced search

Use quick search in the top bar for instant matches. Open **Advanced search** for longer previews and filters by folder or tag.

| Light | Dark |
| --- | --- |
| [![Search results for tide with highlighted matches and folder filters in light mode](docs/base-search.png)](docs/base-search.png) | [![Search results for tide with highlighted matches and folder filters in dark mode](docs/dark-search.png)](docs/dark-search.png) |

## Explore the graph

In the exported wiki, click **Graph** next to Home. It’s built in, so readers don’t need a separate plugin.

Larger dots have more connections. Select a note in the list or click a dot, then choose **Show links** to see its immediate neighbors. Click the selected dot to open the note. **Show all** restores your previous search.

| Light | Dark |
| --- | --- |
| [![Interactive graph of the 16 sample notes in light mode](docs/base-graph.png)](docs/base-graph.png) | [![Interactive graph of the 16 sample notes in dark mode](docs/dark-graph.png)](docs/dark-graph.png) |

## What travels with your wiki

- **Navigation** — Browse the folder tree, follow internal links and jump back through backlinks.
- **Search** — Find a title in the top bar or open full search for previews, folders and tags.
- **Rich notes** — Read callouts, checklists and equations alongside images, drawings and PDFs.
- **Appearance** — Keep sampled colors and typography. Theme details and dynamic plugin views can differ from Obsidian.

Wiki Export automatically requests supported Templater cover photos from images.unsplash.com during export. If offline, the export continues. **Skipped online images** lists unavailable covers and their original links when needed.

Open **About this wiki** to see note and attachment counts, theme and color scheme. Expand **Storage and largest files** to see how much space previews and offline downloads use.

## File access and privacy

Export runs on Windows desktop. The plugin reads notes, attachments and selected vault and plugin settings, including standalone files discovered in vault folders. It uses direct filesystem access to stream large files, check paths and write a temporary archive beside the ZIP destination you choose. It can replace the destination after confirmation. **Show in folder** asks Windows to select the saved ZIP. Windows may reuse an existing Explorer window.

Supported Templater cover images are requested from images.unsplash.com during export. These requests send the photo identifier and image options to Unsplash. No upload of the vault or ZIP is needed. Without a connection, unavailable covers are skipped. The extracted wiki works locally. Following external links requires a connection.

**Current vault** samples the active theme. Homepage detection, plugin information and native Excalidraw previews can use optional plugin integrations and depend on what the installed versions expose. Review **Files** and **About this wiki** before sharing.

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

Use **Current vault** with Retroma Dark enabled in Obsidian. The exported reader keeps the color-coded folders and outlined panels. On the right, **Contents** jumps to headings and **Links** shows references and unlinked mentions.

![Retroma Dark with the Contents sidebar and Search this page](docs/retroma-reader-0415.png)

[View the same page with Links selected](docs/retroma-links-0415.png)

![The same graph with Retroma Dark styling](docs/retroma-graph-0415.png)

**More themes to come.**

---

[License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.txt)
