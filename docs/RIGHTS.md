# 權利與第三方素材紀錄（zh-convert）

| 項目 | 來源 / 權利人 | 授權 | 修改與散佈說明 | 查核日期 |
| --- | --- | --- | --- | --- |
| App 程式碼、UI、樣式、18 語系文案、轉換引擎 `converter.js` | 自製（TaiOne） | MIT License（見 `LICENSE`） | 保留 `© 2026 TaiOne` 與 MIT 全文 | 2026-12-25 |
| 應用程式圖示 `icons/app-180.png`, `app-192.png`, `app-512.png` | `tools/icons.mjs` 程式自製幾何圖形 | MIT License | 零第三方素材 | 2026-12-25 |
| 轉換詞庫 `opencc-data.js` | [BYVoid/OpenCC](https://github.com/BYVoid/OpenCC)（commit `553a89715de7a5dabcd5706b8987179e7fe82eec`） | Apache License 2.0（見 `THIRD_PARTY_NOTICES.txt`） | 取用 `STCharacters`、`STPhrases`、`TSCharacters`、`TSPhrases`、`TWPhrases`、`TWPhrasesRev`、`TWVariants`、`TWVariantsPhrases`、`TWVariantsRevPhrases`；每鍵取首選值、恆等詞條僅存鍵以保留最長匹配分詞、依 `t2s` 產生 836 筆台灣詞彙簡體分詞鍵、反轉 `TWVariants` 得 `TWVariantsRev`、計算自動偵測字集。`opencc-data.js` 檔頭與 `THIRD_PARTY_NOTICES.txt` 皆標示變更，且 `offline.html` 內嵌完整 MIT 與 Apache-2.0 全文。 | 2026-12-25 |
| 匿名瀏覽統計 | GoatCounter（`taione.goatcounter.com`） | 使用者已確認之共用服務 | 僅於正式 HTTPS 站點且非 iframe、非離線時送出固定路徑 `/zh-convert/`，不含任何輸入文字或參數 | 2026-12-25 |
| 意見與許願箱連結 | `https://peterkuo.github.io/webApps/feedback/` | 同作者公開入口 | 僅在使用者主動點擊 `?` 底部連結時開啟，僅帶 `app`/`v`/`lang` | 2026-12-25 |
| 筆名 `TaiOne` | 創作者個人筆名 | 沿用既有商標查核紀錄 | 純文字署名，不作為品牌標誌或冠名 | 2026-12-25 |
| 產品名稱 `Chinese Converter` / `簡繁轉換` | 通用工具描述名稱 | 無特定商標宣稱 | 描述性通用詞彙 | 2026-12-25 |

- 無第三方 CDN、無外部字型、無外部套件執行期依賴。
- 上游 `BYVoid/OpenCC` 經查無額外 `NOTICE` 檔，已於 `THIRD_PARTY_NOTICES.txt` 與 `README.md` 完整署名並附上 Apache-2.0 全文。
