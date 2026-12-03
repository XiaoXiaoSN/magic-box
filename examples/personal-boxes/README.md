# 個人 Box 範例

在 Magic Box 打開 **Boxes → 我的 Box**，選 JS、TS 或 WASM 範例，再按「執行」。三個工具都會依序保留每個非空文字行的第一筆；勾選忽略 ASCII 大小寫後，三行 `A / a / B` 會得到兩行 `A / B`。卡片顯示筆數，複製時只取去重後的文字。

試跑後按「安裝並啟用」。在首頁輸入清單，另起一行輸入 `::my-unique-ts`，再按「執行」。腳本、已安裝套件與表單設定都在此瀏覽器內。選擇 Base32 可另行試跑編碼、解碼與同時命中多個操作。「匯出套件」會一併備份程式、manifest 和目前的表單參數。

## 修改與打包

- [Base32](base32/main.ts) 示範操作別名、同時編解碼、部分錯誤，以及二進位解碼的十六進位顯示。
- [JavaScript](js/main.js) 示範 `run(request, box)`。
- [TypeScript](ts/main.ts) 從 [manifest](ts/manifest.json) 推導卡名、參數與範本資料型別。
- [Rust / WASM](wasm/src/lib.rs) 示範相同的 JSON 請求與回應。四個可直接匯入的套件放在 [public/examples/personal-boxes](../../public/examples/personal-boxes)。

從專案根目錄執行：

```sh
bun run sdk types examples/personal-boxes/ts/manifest.json examples/personal-boxes/ts/types.d.ts
bunx --no-install tsc -p examples/personal-boxes/ts/tsconfig.json
bun run sdk pack examples/personal-boxes/ts/manifest.json /tmp/unique.box.json
bun run sdk validate /tmp/unique.box.json
bun run sdk test /tmp/unique.box.json examples/personal-boxes/unique.test.json
```

將 JS 或 TS 預設匯出為包含 `run` 的物件。每個被指定的 operation 收到一次 `{input, operation, params, context}`；回傳零到多張卡，可使用同步結果或在同一個引擎內完成的 Promise。只載入套件內的單一入口以及 SDK helpers。JS 與 TS 在專用 Worker 內的 QuickJS 引擎執行，沒有瀏覽器 API。宿主會驗證回傳結果才顯示卡片。

從本機 Rust 原始碼重建 WASM 範例：

```sh
cd examples/personal-boxes/wasm
rustup target add wasm32-unknown-unknown
RUSTFLAGS="-C link-arg=--max-memory=16777216" cargo build --release --locked --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/personal_box_unique_lines.wasm main.wasm
cd ../../..
bun run sdk pack examples/personal-boxes/wasm/manifest.json /tmp/rust.box.json
```

**WASM ABI v1** 使用 UTF-8 JSON。模組匯出 `memory`、`alloc(i32) -> i32`、`run(ptr: i32, len: i32) -> i64`。回傳值的高 32 位為輸出起點，低 32 位為位元組數。宿主每次建立新的 instance，讀完結果即釋放。模組使用單一 wasm32 記憶體，宣告上限最多 256 頁，可有一個上限為 4096 的 funcref table，匯入表為空。
