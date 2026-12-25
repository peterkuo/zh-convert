# Chinese Converter (`zh-convert`)

Live site (GitHub Pages): <https://peterkuo.github.io/zh-convert/>

Directory: <https://peterkuo.github.io/webApps/>

A 100% local, offline Simplified ↔ Traditional Chinese converter built with official Apache-2.0 OpenCC dictionaries (`BYVoid/OpenCC`), Taiwan phrasing, one-to-many character disambiguation, editorial diff highlighting, and `.txt` / `.md` / `.srt` batch file conversion.

> Status: `v001 · Beta` — core conversion, offline packaging, and automated checks are complete; awaiting real-device mobile QA before removing the `Beta` label.

## Features

- **Taiwan-first OpenCC conversion**: Default `S → T (Taiwan)` mode (`s2twp`) handles regional phrasing (`软件 → 軟體`, `视频 → 影片`, `内存 → 記憶體`, `默认 → 預設`, `数据库 → 資料庫`) and context-aware one-to-many characters (`头发 / 出发`, `皇后 / 后⾯`, `干燥 / 干净 / 干部`).
- **Four focused modes**:
  - `S → T (Taiwan)` (`s2twp`, default)
  - `T → S` (`tw2sp`, with optional preference toggle for char-only `tw2s`)
  - `S → T (chars)` (`s2tw`, character conversion without regional phrase replacement)
  - `Auto` (detects Simplified vs Traditional input automatically)
- **Proofreading diff highlight**: Optional inline highlight marking character conversions and regional phrase substitutions; click or press Enter on any mark to inspect `source → target`.
- **Local file & SRT subtitle conversion**: Drag and drop `.txt`, `.md`, or `.srt` files (up to 5 MB) to convert entirely in browser memory and export cleanly. SRT cue numbers, timestamps, CRLF/LF endings, optional UTF-8 BOM, and inline formatting tags (`<i>`, `<b>`, etc.) are preserved intact.
- **Everyday quality-of-life**: Instant conversion, swap & flip direction, one-click paste/copy, clear with Undo toast, live character/Han/line counts, and 18 UI languages.

## Privacy & Analytics

- **Zero uploads**: All text and files are converted strictly in your browser. Input text is never saved to storage, URLs, or any server.
- **Local preferences only**: Only UI language, conversion mode, diff toggle, and the `T → S` phrasing option are stored in `localStorage`.
- **Minimal visit counting**: On the official GitHub Pages origin only (when online and not embedded), a single anonymous page-view ping is sent to `https://taione.goatcounter.com/count` using fixed path `/zh-convert/`. Local previews, `offline.html`, and downloaded files never send analytics.

## Offline & Add to Home Screen

- **Browser**: Automatically checks for updates when online; cached for offline use once loaded.
- **Standalone / Home Screen**:
  - **iPhone / iPad (Safari)**: Tap Share → Add to Home Screen → Add.
  - **Android (Chrome)**: Open the `⋮` menu → Install / Add to Home screen.
  - Installed windows stay manually updated (`?` → **Check for updates and install**), isolated from browser caches.
- **Portable single file**: Press `Ctrl+S` / `⌘S` or click **Download offline HTML** inside `?` to save `zh-convert.html`. It works directly via `file://` with zero network dependencies and embeds the full MIT and Apache-2.0 notices.

## Licenses & Attribution

- App code and original icons: [MIT License](./LICENSE) (`© 2026 TaiOne`).
- Dictionary data (`opencc-data.js`): derived and reformatted from [Open Chinese Convert (BYVoid/OpenCC)](https://github.com/BYVoid/OpenCC) commit `553a89715de7a5dabcd5706b8987179e7fe82eec` under the [Apache License 2.0](./THIRD_PARTY_NOTICES.txt).

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

## Development

```sh
node tools/build-dict.mjs <path-to-opencc-dict-dir>   # Rebuild opencc-data.js
node tools/icons.mjs                                   # Regenerate PNG icons
node tools/offline.mjs                                 # Build offline.html
node tools/preview.mjs                                 # Local preview server
node --test tools/verify.mjs                           # Automated verification suite
```

Requirements: Node.js 22.15+ (tested on Node 24).
