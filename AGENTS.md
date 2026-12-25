# zh-convert 專案規範

- 本專案為 `webapp-kit` 共用體系下的獨立靜態 Web App「簡繁轉換」（英文顯示名 `Chinese Converter`，slug／資料夾／repo／Pages 路徑皆為 `zh-convert`）。
- 適用繁體中文（台灣）進行內部協作與交接，對外網頁預設語言為英文（`en`），並完整支援 18 語系（歸類為 `(C)` 可泛化文字工具，不設 `data-region` 硬地區限制）。
- **核心護城河與邊界**：
  - 100% 本機離線運算、零上傳、零廣告、零外部 CDN 執行期依賴。
  - 轉換詞庫採 Apache-2.0 官方 `BYVoid/OpenCC`（commit `553a89715de7a5dabcd5706b8987179e7fe82eec`），以 `tools/build-dict.mjs` 編譯為 `opencc-data.js`，並於 `THIRD_PARTY_NOTICES.txt`、`offline.html` 完整保留 Apache-2.0 授權全文與修改說明。
  - **R053 分享按鈕歸類**：純個人即時文字工具，分享按鈕置於「？」說明頁頂端（`#shareBtn`），且絕不將使用者輸入文字放入分享連結。
  - **R042 署名與回饋連結**：頂列版號維持 `v001 · Beta by TaiOne` 純文字不可點擊；`?` 底部保留 `feedback` 與 `moreApps` 兩個精確白名單連結（離線單檔保留）。
- **儲存隔離要求（相容 `tools/history.mjs`）**：`app.js` 僅直接使用 `localStorage.getItem(` / `setItem(` / `removeItem(` 並以 `try/catch` 包覆，禁止別名或 `localStorage.clear()`。使用者輸入文字不寫入 `localStorage`。
- **常用指令**：
  - `node tools/offline.mjs`（重建單檔 `offline.html`）
  - `node --test tools/verify.mjs`（全套靜態與轉換正確性測試）
  - `node ../webapp-kit/tools/stability-lint.mjs zh-convert`
  - `node ../webapp-kit/tools/stability-smoke.mjs zh-convert`
