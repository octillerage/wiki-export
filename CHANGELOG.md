# Changelog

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

[Earlier releases](https://github.com/octillerage/wiki-export/releases)
