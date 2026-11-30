# ee-calc-book（AppV5 介面版）

電機技師計算書：短路電流、電壓降、功因改善、接地電阻、空間照度，可匯出 Word。

## 執行

需求：Node.js 20 以上。

```bash
npm install
npm run dev
```

打開終端機顯示的網址（預設 http://localhost:3000）。

## 存檔與載入

右上角：

- **存檔**：下載 JSON，檔名自動取「工程名稱」
  ```
  <案件名稱>_存檔_YYYYMMDD-HHmm.json
  ```
- **載入**：選擇先前存出的 JSON，確認後覆蓋目前資料

存檔包含全部輸入（專案、短路群組、壓降、功因、接地、照度）。
檔名會過濾 Windows 不允許的字元；空白名稱以「未命名工程」代替。

載入時會檢查：

- 是否為本程式的存檔（`format: ee-calc-book`）
- 版本是否高於程式支援的版本
- 是否具備 `state` 與工程資料

缺少的陣列欄位會以預設值補齊，不會讓舊存檔把畫面弄壞。

## 目前入口

`src/main.tsx` 已指向 **AppV5**（新介面）：

```tsx
import App from './AppV5.tsx'
```

要切回舊介面，改成 `'./App.tsx'` 即可，兩個版本並存（存檔／載入兩版都有）。

## 建置

```bash
npm run build
```

輸出在 `dist/`。

## 桌面版（可選）

需要 Rust 與 Tauri CLI：

```bash
npm run tauri build
```

## 目錄

```
src/
  App.tsx          舊介面（保留）
  AppV5.tsx        新介面（目前入口）
  v5.css           AppV5 樣式（只作用在 .v5 範圍）
  sections/        六個計算模組
  calc/            計算邏輯
  data/            導體、變壓器、匯流排等資料
  report/
    buildDocx.ts   Word 匯出
    saveFile.ts    存檔／載入（JSON）
  state/           全域狀態（localStorage）
src-tauri/         桌面版外殼
```

## 注意

- `npm install` 會依 `package-lock.json` 安裝；`.npmrc` 已設為 `registry.npmjs.org`。
- 計算資料也會存在瀏覽器 localStorage；換電腦或清理瀏覽器前請先「存檔」。
