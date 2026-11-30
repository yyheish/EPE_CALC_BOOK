# 上傳到 GitHub

> AI 的執行環境沒有對外網路、沒有 git、也沒有 GitHub 憑證，因此無法代為上傳。
> 以下步驟在你自己的電腦上執行，约 5 分鐘。

## 一、安裝 Git

<https://git-scm.com/download/win>

安裝後開一個新的 PowerShell 視窗，確認：

```powershell
git --version
```

## 二、在 GitHub 建立空 repo

1. 登入 GitHub → New repository
2. 名稱例如 `ee-calc-book`
3. **不要**勾選 Add README / .gitignore / license（本地已有）
4. 建立後記下網址：`https://github.com/<帳號>/ee-calc-book.git`

## 三、初始化並推送

在專案資料夾執行：

```powershell
cd "C:\Users\宇\Desktop\app"

git init
git add .
git commit -m "initial commit: 電機技師計算書系統"
git branch -M main
git remote add origin https://github.com/<帳號>/ee-calc-book.git
git push -u origin main
```

第一次 push 會要求登入。建議用 **Personal Access Token**：

1. GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic)
2. Generate new token，勾選 `repo`
3. 複製 token，push 時貼在密碼欄位

或改用 SSH：

```powershell
ssh-keygen -t ed25519 -C "your@email"
# 把 ~/.ssh/id_ed25519.pub 貼到 GitHub → Settings → SSH keys
git remote set-url origin git@github.com:<帳號>/ee-calc-book.git
```

## 四、確認沒有把垃圾推上去

`.gitignore` 已排除：

- `node_modules/`
- `dist/`
- `src-tauri/target/`（Rust 編譯產物，數 GB）
- `*.tsbuildinfo`
- `.env`

推送前可以先檢查：

```powershell
git status --short
git count-objects -vH
```

正常情況下，這個專案的原始碼約 **250 KB**。

## 五、CI 會自動跑

`.github/workflows/build-windows.yml` 會在 push 後：

1. 安裝 Node 24 與 Rust
2. `npm ci`
3. `npm run build`（含 `tsc -b` 型別檢查）
4. `tauri build --no-bundle`
5. 上傳免安裝 exe 為 artifact

### 第一次 push 可能變紅

因為已把「型別檢查」加進 CI，第一次很可能會因為既有的型別錯誤而失敗。
那是預期行為——錯誤訊息會直接指出檔案與行號，貼給我就能修。

## 六、如果不想裝 Git

GitHub 網頁支援拖曳上傳資料夾，但：

- 無法排除 `node_modules`、`target`（要先自己清）
- 不會觸發 commit 流程之外的東西
- 之後每次改動都要重傳

**建議還是裝 Git。**
