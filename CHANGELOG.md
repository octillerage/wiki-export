# Changelog

## 0.4.38

### What's new

- **Wide view** gives large tables and diagrams the space between the sidebars. Choose **Reading view** to return to a narrower column. The reader remembers the width as you browse.
- **Graph** opens with the full vault visible, even for large graphs that previously required a filter. Browse folders, select a note, and choose **Show links** to search its immediate neighbors. **Show all** restores your previous search.
- In Graph, **Home** and the vault name focus the homepage without leaving the graph. **Close graph view** returns to the original page.

### Fixes

- Homepage detection recognizes a single root landing page with a name like “00 Benchmark Home”. The sidebar highlights it whether you open the wiki directly or use Home.
- About and Graph now count each connected pair of notes once, including when both notes link to each other.
- HTML comments are hidden in rendered prose. Code examples stay visible.
- Long nested names wrap in the graph sidebar. In the normal sidebar, a divider separates the last expanded folder from root notes.

Re-export your vault to use these changes in an existing wiki.

## 0.4.31

- Compare the expected final ZIP size with File Explorer in KB or Properties in exact bytes.
- Removed the manual ZIP check. Avoid editing while packing. You can close the dialog after packing and keep Obsidian running until saving finishes.
- Closing the dialog no longer starts a 60-second cleanup timer. Temporary copies may remain until Obsidian restarts.

## 0.4.29

- Removed the CSS :has() selector flagged by Obsidian while keeping the two-column export statistics layout.

## 0.4.28

- Timestamped ZIP filenames help prevent collisions. **Check saved ZIP** compares the selected file size and up to 64 KiB at the end with the current export. This checks download completion without reading every file.
- Large videos have a local read fallback and play inside notes with download links above the player.
- Originals pack before PDF previews. The dialog shows PDF page numbers, elapsed time, remaining estimates and final packing time.

## 0.4.24

- Large attachments show live byte counts, progress and updated time estimates during packing. ZIP checksums now process four bytes per iteration.

## 0.4.23

- Replaced fetch with local app:// file reads for large attachments. Supports byte ranges and full browser-backed files, with cancellation and size checks. No attachment picker or internet connection required.

## 0.4.22

- Large attachments now stream automatically through the local Obsidian app:// resource handler. No attachment picker or internet connection is needed. If streaming is unavailable for a file of 1 GiB or larger, export stops and identifies the file.

## 0.4.21

- ZIP64 support removes the previous 4 GiB archive and 65,535-entry limits. Available disk space, browser storage and memory still matter.
- Large exports can use temporary browser storage when a direct save is unavailable. Keep the dialog open until the download finishes.
- For attachments of 1 GiB or more, select the original file when prompted so it can be read in chunks.
- Photos reuse a single read for the wiki and offline download copy.

## 0.4.20

- Scroll notes from either margin between the sidebars.
- Restore the settings preview and sample CSS.

## 0.4.19

- Build the offline reader from bundled HTML and SVG templates. Graph, search, navigation, PDF controls and image viewing work without Obsidian or a network connection.

## 0.4.18

- Use Obsidian vault APIs for reads and browser APIs for ZIP output. The plugin no longer imports Node.js filesystem modules or Electron.
- Save through the system picker where supported. Otherwise download automatically with a manual retry link. **Show in folder** is no longer available.
- Archives must be smaller than 4 GiB and contain fewer than 65,535 ZIP entries. Large attachments need more memory. Keep 0.4.17 for ZIP64 exports.

## 0.4.17

- Export without requesting online covers or embedded media. A nonblocking notice appears during export. About this wiki lists omitted media and the notes that reference it.
- Use local drawing fallbacks for detected external resources. Preserve external links for readers to open manually.
- Make homepage, export and appearance controls searchable in Obsidian. Improve PDF navigation across windows.

## 0.4.16

- Update KaTeX and markdown-it to patched releases. Respect custom configuration folders and improve window compatibility.
- Show a taskbar hint after Show in folder if Explorer is behind another window.

- Replace the offline reader's dynamic script loader with sandboxed download pages. Attachment bytes are stored as data and saved by the reader. Existing original files remain in the ZIP.
- Use native Show in folder without launching PowerShell. Explorer may reuse an existing window.
- Move fflate to development dependencies and update it to 0.7.5 for CVE-2026-45820. Correct package version labels in the lockfile to match the resolved archives.
- Add offline download checks and document file access, online covers and optional integrations.

## 0.4.15

**[Download wiki-export.zip](https://github.com/octillerage/wiki-export/releases/download/0.4.15/wiki-export.zip)** · [Install and export](https://github.com/octillerage/wiki-export#install)

### What changed since 0.3.14

- Choose **Current vault**, **Wiki Light**, or **Wiki Dark**. Preview a sample before exporting. Presets leave your Obsidian theme unchanged.
- Jump to headings with **Contents** and explore outgoing links and unlinked mentions with **Links**. Filter either list with **Search this page**.
- Browse standalone files alongside notes. Search filenames, open scrollable PDFs, zoom into pictures and play compatible audio or video offline. **Files** separates referenced and standalone items.
- Scroll the note and sidebars independently on desktop. Opening a note preserves its position in the list. Tables, lists, headings, callouts and colored text more closely follow Obsidian.
- Export starts without an extra large-file prompt. Follow progress, cancel with **Cancel export** or **×**, and review unresolved links and skipped covers when it finishes. Outside clicks leave the dialog open.
- Supported Templater covers are downloaded from images.unsplash.com during export. Unavailable covers are skipped and listed in **About this wiki**.

**Review before sharing.** The ZIP can include unlinked files and selected vault and plugin settings. Re-export to update an existing wiki. Readers should extract the entire ZIP and open **Open Wiki.html**.

## 0.3.14

### What changed

- **Sticky navigation.** Quick search, Search notes and Graph stay within reach on long notes. Toolbar buttons sit together on the left. Closing Graph keeps your reading position.
- **Tables.** Headers stay on one line. Wide tables scroll horizontally, and print layouts wrap text to fit the page.
- **Scanned PDFs.** Blank previews get a second rendering pass with different image decoding settings and a higher image limit. The completion window groups blank page numbers by file and flags missing previews. The original PDFs remain available.
- **Excalidraw.** The fallback renderer can use referenced PDF pages behind annotations. It handles cropped and mirrored images, corrects rotated bounds and skips saved previews older than a resolved background PDF.
- **Files copied into the vault.** Turn on **Include unindexed media** in **Settings → Wiki Export** before using the export button there to scan for additional images, PDFs and drawings. This option is off by default and can include files ignored by Obsidian. Review the export before sharing.
- **Windows.** Standalone network paths beginning with two backslashes have a **Copy path** button. Copying does not open the share. Locked ZIP destinations now show recovery steps.

### Compatibility

Keep Excalidraw enabled when exporting complex drawings. Some embedded backgrounds may still need the original file. PDFs larger than 128 MiB are included without generated page previews. For shared vaults, save the ZIP on a local drive.

## 0.3.13 · Test build

- Support shared Windows vaults with local ZIP destinations and honor confirmed ZIP replacement while checking for destination changes.
- Handle attachment-only vaults and add full-screen image zoom and pan.
- Render drawings with Excalidraw when available and flag fallback previews.

## 0.3.11 · Windows beta

- Track export progress and estimates, cancel packing, review unresolved links and locate the saved ZIP.
- Explore the updated About page with file sizes, storage categories, reader shortcuts and the active color scheme.

## 0.3.3 · Private test build

Show the plugin version in export settings. Scale graph dots by connection count, isolate direct links and align counts to the right. Keep the footer at the bottom of short notes and after long content. Display unique sampled swatches with hex values.

## 0.3.2 · Private test build

Select notes from the graph sidebar and open them from the canvas. Clear removes the highlight. Selected dots keep their size and titles stay in front. Grouped controls, compact search and stronger dashed links.

## 0.3.1 · Private test build

Open the whole graph from any page with a persistent left note list, top Fit control, thinner dashed links and more top padding. Search filters both notes and nodes. Hovered and focused titles appear above the graph.

## 0.3.0 · Private test build

Open Graph on a note to explore incoming and outgoing links, or open it from the homepage for the whole vault. Use the sidebar for quick matches and the full search page for previews and folder or tag filters. About includes selected settings and plugin details. Review it before sharing an export. Dark Retroma has dedicated styling. Other themes use the general appearance capture.

## 0.2.1 · Private tester preview

- Prefill the homepage and remember optional overrides per vault. Enlarge the vault title and move attribution to About with the export timestamp.

## 0.2.0 · Private build

- Show the vault name as the home link, resolve home automatically and move files and export details to footer links.
- Load sidebar notes in batches, preserve useful read-only properties and hide recognizable editor clutter.
- Render supported linked-note Dataview date tables from the offline snapshot.

## 0.1.0 · Private build

### Added

- ZIP64 streaming, multipart download data and reproducible release tests. Private Windows build verified on Obsidian 1.14.4 with Edge and Firefox.

- Wave 6 adds read-only tasks, callouts, tags, highlighted code, note embeds, equations, diagrams, themed textures, Excalidraw previews, scrollable PDFs and original media downloads.

- Wave 5 verified native Save As from settings and the command palette. Added regression coverage for cancellation, abrupt interruption and retry.

- ZIP preview with a single settings action, native Save As integration, shared offline navigation, ranked search, keyboard suggestions and computed reading styles.

- Windows desktop export command with source containment checks, staged re-export, inventory validation and recovery on publication failure.

- Desktop plugin skeleton with a locked TypeScript toolchain, production bundling and automated checks.
- Synthetic vault covering nested notes, duplicate names, links, attachments and rich content.
- Offline development workflow with a single assignment, worker report and manual review per task.
- Acceptance criteria for portable exports, clean re-export and a 5,000-note benchmark.
- Added validated note and attachment paths, indexed collision detection and relative URLs with per-segment encoding. Wave 1 covers paths only. Export is still in development.
- Added read-only vault file discovery with separate lists for Markdown notes and attachment candidates.
- Added read-only Markdown retrieval and independent snapshots of Obsidian metadata, including nested links.
- Resolve individual internal links and attachments using the source note path, including same-note fragments.
- Collect internal references and missing targets while excluding external links and embeds. Verified the integrated read-only snapshot, referenced attachments and deduplicated backlinks in Obsidian 1.14.4.
- Render offline index and article documents with local styles, collapsible folders, backlinks, Markdown tables, code, heading links and referenced media. Raw HTML is escaped and unplanned destinations remain inert.
- Reject non-absolute Windows export paths, destination drive roots and lexical overlap with the vault in either direction.
