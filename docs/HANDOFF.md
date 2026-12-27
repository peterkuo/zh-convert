# 專案交接（zh-convert）

## 目標與使用情境
- 打造 100% 本機離線、零上傳、零廣告的高精度「簡繁轉換」靜態 Web App，專為台灣與全球中文使用者設計：支援台灣慣用語（如軟件→軟體、視頻→影片、內存→記憶體）、一簡對多繁（如頭髮／出發、皇后／後面、乾燥／幹部）、差異高亮校對、雙向對調與 `.txt` / `.md` / `.srt` 字幕整檔轉換下載。
- 裝置優先順序：一般全裝置工具（桌機雙欄即時校對台，手機上下堆疊單頁零溢位）。
- 捷徑評估：目前為純文字貼上／拖放工具，基於隱私原則不建議將輸入文字放入 URL 參數或 Siri 捷徑；僅保留 `?lang=` 語言參數。
- 多份安裝評估：不保存使用者文字，僅保存模式與顯示偏好，無多份安裝需求。

## 使用者已確認的偏好、專案例外及原因
- 2026-12-25 使用者明確全權授權：「自己規劃。git gh 收尾」。
- 首版採 `v001 · Beta`，2026-12-26 依 `docs/REVIEW.md` 自動化校準升級至 `v002 · Beta`（`version.js` 為 `const RELEASE = 'v002';`，頁首顯示 `v002 · Beta by TaiOne`）。
- R053 分享歸類：純個人即時工具，分享按鈕置於「？」說明頁頂端（`#shareBtn`），絕不夾帶輸入文字。
- R042 署名與連結：頂列純文字不可點擊 `v001 · Beta by TaiOne`；`?` 底部保留 `feedback` 與 `moreApps`（離線單檔保留並列入白名單）。
- 歸類：`(C)` 可泛化文字工具，完整支援 18 語系與 `tools/directory-names.json`（不設 `data-region`）。

## 檔案分工、資料保存、版本與快取機制
- `index.html` / `style.css` / `app.js`：校對台紙本風格介面、即時轉換、差異高亮檢視器、拖放讀檔與匯出、Toast 復原、全域錯誤逃生橫幅。
- `opencc-data.js`：由 `tools/build-dict.mjs` 編譯自 Apache-2.0 官方 `BYVoid/OpenCC`（commit `553a89715de7a5dabcd5706b8987179e7fe82eec`，約 1.18 MB raw）。
- `converter.js`：純 JS 最長詞優先（mmseg）多階段轉換引擎（`s2twp`、`s2tw`、`tw2sp`、`tw2s`、`auto`）、精準來源跨度（provenance）差異追蹤與 SRT 結構保留。
- `locales.js`：完整 18 語系文案。
- `localStorage`：僅儲存 `zh-convert.language` 與 `zh-convert.prefs`（含 `schemaVersion: 1`：`mode`、`diff`、`tw2sp`），輸入文字不落地保存；所有存取皆直接呼叫 `getItem/setItem/removeItem` 並包在 `try/catch`（相容 `tools/history.mjs` 隔離規則）。
- `sw.js`：隔離 `browser` 與 `manual` 快取，完整預快取 `opencc-data.js`、`converter.js`、`THIRD_PARTY_NOTICES.txt` 與圖示。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產生 `offline.html`，內嵌完整 JS（含詞庫）、CSS、MIT `LICENSE` 與 Apache-2.0 `THIRD_PARTY_NOTICES.txt`。
- 詳細授權清單見 `docs/RIGHTS.md`。

## 本次更新的通用偏好與範本同步狀態
- 查核日期：2026-12-25。已完整閱讀工作區 `AGENTS.md`、`webapp-kit/AGENTS.md`、`START.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md` 與 `docs/TASTE.md`。
- 專案含 `.webapp-kit` 與 `docs/WEBAPP-RULES.md` 快照。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- **Local 測試清單**：已登記於 `webapp-kit/catalog.local`（`"zh-convert": "簡繁轉換"`）；收尾當下本機 `127.0.0.1:4417` 服務未啟動，啟動 `node tools/catalog.mjs` 或執行 `node tools/catalog.mjs --refresh` 後即可於 `webApps.html` 顯示。
- **GitHub 公開 `webApps` 目錄**：已透過 `directory-queue.mjs` 投遞佇列（`id: 57`，`version: v001`，`status: pending`），待 `webApps` 專屬窗口批次 `flush` 並完成首次收錄。

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/zh-convert`（公開、`main` 分支）
- Pages 來源：`main` 根目錄（`/`），`public: true`、`https_enforced: true`
- 正式網址：`https://peterkuo.github.io/zh-convert/`
- 已部署紀錄：部署 ID `8843131132`（`state: success`，Pages API `status: "built"`），涵蓋 `v001 · Beta`（程式碼提交 `b3e8fc4d4c1c2b1402926ff483c4abfc3399b369`）。
- 線上連通性註記：自本機執行 HTTP 檢查時，`peterkuo.github.io` DNS 解析為 `202.39.62.156`（含根站 `https://peterkuo.github.io/` 皆逾時），屬本機網路／DNS 端異常，非部署失敗；GitHub API 已直接確認 `version.js` 為 `const RELEASE = 'v001';` 且 Pages 為 `built`。請於手機行動網路或其他網路開啟正式網址與掃描 QR Code 複核實機畫面。

## 如何查核線上版本與本機待發布內容
- 正式站：`https://peterkuo.github.io/zh-convert/version.js`
- 比對：`git rev-parse HEAD` 與 `git ls-remote origin refs/heads/main`。

## 統計、搜尋驗證及索引狀態
- GoatCounter 端點：`https://taione.goatcounter.com/count`，固定路徑 `/zh-convert/`，僅正式 HTTPS 站且非 iframe／非離線時觸發。
- Google Search Console：未設定（需另行逐案確認）。

## 已測項目與結果、實機待測項目
- **2026-12-26 `v002` 審查修繕（依 `docs/REVIEW.md`）**：
  - 修復 `converter.js` (`runTwoPassesWithDiff`) 實質漏洞：同步檢查第一階段 `p1Spans[sIdx].tag === 'phrase'`，修正 `tw2sp`（T→S）模式詞彙高亮失效與 `phraseCount` 恆為 0 的問題，並於 `tools/verify.mjs` 補上專項回歸測試。
  - 修復靜默降級與復原狀態：超過 `MAX_DIFF_MARKS`（12,000）時於 `#diffSummary` 顯示明確提示（18 語系）；`#undoBtn` 復原時同步還原 `state.fileName` 與 `#fileNameTag`；`#toast` 升級為 `popover="manual"` Top Layer（R098）。
  - 單一視覺焦點與手機拇指熱區（R100）：`.mode-btn[aria-pressed="true"]` 改為紙本高反差邊框，將 `#2f5545` 實心主強調色獨留給複製鍵；`#clearBtn` 在輸入框為空時隱藏；手機版縮減頂部 `--top-gap` 並新增底部固定操作列（`#mobileActionBar`：貼上／對調／複製）。
  - Diff 檢視器與首屏定位：點選 `<mark>` 加上 `.is-active` 框線，`#diffInspect` 補上索引、`↑ / ↓` 上下處跳轉與 `×` 關閉鍵；頁首補上一句極簡定位副標（18 語系）；讀檔新增 Big5 / GB18030 亂碼自動救援。
- `node tools/offline.mjs`：PASS，已重建 `v002` 單檔 `offline.html`。
- `node --test tools/verify.mjs`：**20/20 PASS**（0 fail / 0 skip，含新增 `tw2sp` 詞彙 diff 回歸測試與 18 語系完整檢查）。
- `node ../webapp-kit/tools/stability-lint.mjs zh-convert`：**PASS（0 error, 0 warn）**。
- `node ../webapp-kit/tools/stability-smoke.mjs zh-convert`：**PASS（5/5 gates）**（clean-load、corrupt-storage、1280×800 / 390×844 / 844×390 零溢位、offline-mode、rapid-clicks）。
- 實機待測（轉正版前補齊）：iOS Safari 主畫面加入與頂部安全區、Android Chrome 安裝與觸控鍵盤捲動、SRT 實檔下載與跨裝置開啟、5 角色黑盒假人驗貨（Persona QA）。

## 已知限制與下一步
- `.github/workflows/verify.yml` 未納入本次遠端推送（本機 `gh` OAuth token 範圍僅含 `gist`、`read:org`、`repo`，無 `workflow` scope；若日後執行 `gh auth refresh -s workflow` 可補回 GitHub Actions）。本機與無頭瀏覽器驗收皆已完整通過。
- `opencc-data.js` 約 1.18 MB raw（gzip 約 480 KB），`offline.html` 約 1.35 MB；本機離線開啟與轉換速度極快（初始化約 35 ms）。
- 若需將 `Beta` 轉為正式版，須完成實機驗收並通過 Persona QA。
- 連續輸入且無分隔之罕見專有名詞組合（如「台湾台风」）依 OpenCC 官方最長匹配會先切到「台湾台」廣播名詞，屬上游詞庫原生行為。

- 2026-12-27 (v003): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。
