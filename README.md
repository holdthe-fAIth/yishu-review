# 高中复习 · 数学 + 物理 + 语文（v4.0.2）

> B 站风格的「高中复习」进度本：把一数的数学、黄夫人的物理、茉莉老师 / 叁月聚粮的语文整理成知识体系，点知识点 → 深链跳 B站 App 播放对应视频 → 看完切回来 → 底部浮条一键打勾 → 卡片、模块、科目 / 老师进度与学习日历实时联动。
>
> **这不是播放器**：App 自己不放视频，只当「知识体系 + 打勾进度本」。没有 iframe、没有解析、没有第三方接口。

- 数据：`data/courses.json`（v4「科目 → 多套课程 / 老师」结构，静态 import，**运行时不请求 B站 接口**）
  - **数学**：一数（B站 mid `14229967`）24 个模块 / 194 个知识点 + 7 个专题合集 / 323 条视频（系统课约 113.6 小时）
  - **物理**：黄夫人（B站 mid `23630128`）36 个模块 / 444 个知识点 + 2 个专题合集 / 89 条视频（系统课约 111.6 小时）
  - **语文**：一个科目、两位老师 = 两套课程，科目内切换
    - 茉莉老师讲语文（mid `3632310847014973`）：5 个模块 / 44 个知识点 / 0 个专题（系统课约 5.1 小时）
    - 叁月聚粮（mid `470040839`）：11 个模块 / 191 个知识点 + 专题合集「高考冲刺100讲」28 条视频（系统课约 43.5 小时）
  - 合计：**3 个科目 / 4 套课程 / 76 个模块 / 873 个知识点 / 10 个专题合集 / 440 条专题视频 / 系统课约 274 小时**
  - 数据生成时间（`generatedAt`）见 App「我的 → 关于」页；**数学专题视频数会随 B站 合集更新变化**（当前 323），以 App 内置/在线更新到的数据为准
- 所有视频都带**发布时间**，卡片左下角显示，老视频（>2 年）黄色提示，方便判断是否适合当前高考趋势
- **v4 新增**：改名「高中复习」、版本 4.0.0；新增**语文**科目（科目内切换茉莉老师 / 叁月聚粮）；数据升级 v4「科目 → 多套课程」结构；修复「跳 B站 但集数不对」——B站 App 深链分P 是 **0 基**（网页 `?p=` 仍为 1 基，深链 `page = 数据 p - 1`），统一收口到 `src/lib/play-links.ts` 的 `DEEP_PAGE_OFFSET = -1`；PWA / Android 图标重新生成为「高中」
- v3.1 新增：粉蓝「数理」图标 / 课程页删除重复的总进度卡 / 平板横屏侧边栏与多列布局
- v3 新增：物理科目（黄夫人）/ 数学物理一键切换 / 旧数学进度自动迁移 / 跨科目搜索、日历与统计
- v2 新增：学习日历 / 内容更新检查（每天自动 + 手动）/ 已学内容自动排到最后 / B站跳转诊断
- 技术栈：**Vite 5 + React 18 + TypeScript + 原生 CSS（CSS 变量主题）**，零 UI 库、零图表库；PWA + Capacitor Android APK
- 🌐 **线上版（GitHub Pages）**：<https://holdthe-faith.github.io/yishu-review/> · **GitHub 仓库**：<https://github.com/holdthe-fAIth/yishu-review>

---

## 快速开始

```bash
pnpm install        # 或 npm install

pnpm dev            # 开发（局域网 IP 可手机真机联调深链）
pnpm build          # tsc + vite build（自动把 data/courses.json 拷贝到 public/data/）
pnpm preview        # 预览 dist → http://localhost:4173

pnpm typecheck      # tsc --noEmit
pnpm verify:data    # 数据完整性校验 153 项（三科目精确计数 / 模块数 / 知识点数 / 发布时间 / key 唯一）
pnpm verify:jump    # 跳转链接单元校验 7 项（网页 ?p= 1 基 / 深链 ?page= 0 基）
pnpm verify:chinese # 语文数据自检（chinese-subject.json 与 raw 交叉核对）

pnpm fetch:data     # 重新抓取一数的数学数据（B站接口，仅开发时运行；保留物理/语文）
pnpm fetch:physics  # 重新抓取黄夫人的物理数据（B站接口，仅开发时运行；保留数学/语文）
# 语文数据：抓取 → 生成科目对象 → 自检（详见 docs/v4-语文与跳转说明.md）
pnpm fetch:chinese && pnpm build:chinese && pnpm verify:chinese

pnpm check          # 一键：复制数据 + tsc + verify:data + verify:jump + verify:chinese + build（提交前跑这个）
pnpm verify:ui      # Edge headless 功能验收（需先 build + preview；v4 覆盖三科目、语文老师切换、旧进度迁移、深链、搜索、日历、平板、PWA）
pnpm screenshot     # 视觉验收截图 → screenshots/（480×900@2x 5 张 + 1024×768 平板 1 张）
pnpm build:apk      # 打包 Android APK（需要 .tools 里的 JDK/SDK，见「APK」章节）
```

> 本机没有 `pnpm` 时用 `npm run dev` / `npm run build` 等价；仓库自带 `pnpm-lock.yaml`。
>
> 受限环境（本机 proot，workbox 写 SW 会失败）用 `VITE_DISABLE_PWA=1 pnpm build`；自动化验收再配合 `SKIP_PWA=1 pnpm verify:ui` 跳过 PWA 段（`verify:ui` 需要先起 preview 且本机有 Edge）。标准 `pnpm build`（含 Service Worker）在本机 proot 无法验证，由 CI / Windows 机器负责；线上构建不要设置这些变量。
>
> `pnpm verify:jump` 直接 import `src/lib/play-links.ts`，需要 Node ≥22.18 的 TS 类型剥离才会真正执行；CI 的 Node 20 上会自动跳过并以 exit 0 结束，不影响 `pnpm check` / CI。

---

## 接手开发：换 AI / 换电脑 / 新会话

这个项目**不依赖某个对话或某个 AI**——仓库就是唯一事实来源，代码、数据、脚本、验收、发布流程都在仓库里。

- **新 AI / 新会话**：先让它读 [AGENTS.md](AGENTS.md)（项目说明书：v4 数据模型、结构、核心机制、命令、约定、常见坑），再把需求按 [docs/需求模板.md](docs/需求模板.md) 写清楚，粘贴 [docs/AI-改功能提示词模板.md](docs/AI-改功能提示词模板.md) 里的模板即可。
- **专项文档**：语文数据结构 / 模块划分 / B站 分P 0 基校准细节见 [docs/v4-语文与跳转说明.md](docs/v4-语文与跳转说明.md)。
- **每个功能开一个新会话/新分支**，不要把功能都堆在同一个长对话里；上下文不够换会话完全不影响项目。
- **一键自检**：`pnpm check`（tsc + 三科目数据校验 + 跳转校验 + 语文自检 + 构建）；UI 改动再 `pnpm preview` + `pnpm verify:ui`。
- **提交发布**：`git add -A && git commit -m "feat: ..." && git push` → GitHub Actions 自动部署线上；影响 App 功能就重新 `pnpm build:apk`。
- **CI**：`.github/workflows/verify.yml` 在 push/PR 时自动跑类型检查 + 数据校验（含 `verify:chinese`）+ 跳转校验 + 构建（`verify:jump` 在 Node 20 上自动跳过），改坏了会直接标红。

> 一句话：以后加功能不用回到这个对话框——把仓库交给任意一个会写代码的 AI，按上面三个文件走即可。

---

## 一、装到手机

### 1）PWA（推荐日常用，打开即更新）

关键前提：**PWA 安装 / 离线缓存必须 HTTPS**（`localhost` 除外）。

**方式 A：临时 HTTPS 隧道（最快、无账号）**

```bash
# 终端 1
pnpm build && pnpm preview --host
# 终端 2（需要 ssh）
ssh -tt -o StrictHostKeyChecking=no -R 80:localhost:4173 serveo.net
# 输出形如：Forwarding HTTP traffic from https://xxxx.serveousercontent.com
```

手机浏览器打开该 https 地址 →（Serveo 免费隧道首次会显示安全提示，点 **Continue to Site**）→ 菜单「安装应用 / 添加到主屏幕」。隧道是临时的（约 10 分钟寿命），长期使用请用方式 B。

**方式 B：正式部署（推荐长期，见「二、GitHub 上传与部署」）**

部署后手机打开 `https://holdthe-faith.github.io/yishu-review/` → 安装 PWA。之后每次 push 自动更新，App 内「检查内容更新」可拉取最新课程数据。

**方式 C：同一 WiFi 局域网**：`pnpm dev --host` / `pnpm preview --host`，手机开 `http://<电脑IP>:5173`。非 HTTPS 只能当网页用（不能安装/离线），需放行 Windows 防火墙。

### 2）APK（完全离线，不依赖电脑）

APK 不进仓库（`.gitignore` 忽略 `*.apk`），需要时自己打包：

```bash
pnpm build:apk   # = scripts/build-apk.ps1：vite build → cap sync → 剔除 PWA 专用文件 → gradlew assembleRelease（R8 + 资源裁剪）→ 复制到根目录
```

打包产物：**`yishu-review-4.0.2.apk`**（项目根目录，约 1.0 MB；旧版 4.0.1 debug 包约 4.1 MB）。改动 App 功能或版本号后需重新执行 `pnpm build:apk`，并在手机上覆盖安装、真机验证跳转分P。

| 项 | 值 |
| --- | --- |
| 包名 / 版本 | `com.yishu.review` / versionCode **10**, versionName **4.0.2** |
| 兼容 | Android 5.1+（minSdk 22，targetSdk 34） |
| 签名 | Android Debug 证书（release 构建也用同一 debug keystore 签名，v1+v2，可覆盖安装，不可上架应用商店） |
| 体积优化 | release 构建开启 R8 压缩 + `shrinkResources`；只保留 zh/en 资源；splash 由 11 张 PNG 换成 XML layer-list；APK 内剔除 PWA 专用的 data/、sw.js、workbox、图标、manifest；`public/data/courses.json` 输出为紧凑 JSON |
| 能力 | Web 资源全部内置、断网可用；**点知识点直接唤起 B站 App**（`@capacitor/app-launcher`）；从 B站 切回来弹打勾浮条；支持数学 / 物理 / 语文三科目、语文内切换老师、平板横屏与全部 v4 功能 |

**安装**：电脑微信「文件传输助手」发送 APK → 手机微信打开 → 用其他应用打开 → 安装；首次允许「安装未知来源应用」，小米/华为等可能需临时关闭「纯净模式」。

> 和旧版使用同一台机器生成的 debug 签名，**可直接覆盖安装，原有 localStorage 进度保留**；旧 `s:` / `t:` key 会自动迁移为 `math:` 前缀，v3 的在线更新数据（`yishu-review:courses:v3`）会被清掉并回退内置 v4 数据。换版本后进「我的 → 检查内容更新」重新拉一次 v4 数据即可。

**APK 内更新内容**：APK 内置的是打包时快照。**默认更新源已内置**为 GitHub Pages 的数据地址（带 `CORS: *`），App 每天自动检查一次，也可以在「我的 → 检查内容更新」手动拉取——不用重装 APK 就能更新课程数据；只有功能更新才需要重新打包。默认地址：

```text
https://holdthe-faith.github.io/yishu-review/data/courses.json
# 备用镜像（Pages 打不开时）：https://cdn.jsdelivr.net/gh/holdthe-fAIth/yishu-review@main/data/courses.json
```

> 注：`raw.githubusercontent.com` 在国内经常无法访问，所以不用它做更新源。

**首次打包**需要 JDK 17 + Android SDK（本项目用便携版放在 `.tools/`，已被 gitignore）：
- JDK：<https://aka.ms/download-jdk/microsoft-jdk-17.0.13-windows-x64.zip> 解压到 `.tools/jdk/`
- Android cmdline-tools：<https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip> 解压到 `.tools/android-sdk/cmdline-tools/latest/`
- 然后 `sdkmanager "platform-tools" "platforms;android-34" "build-tools;34.0.0"`

---

## 二、GitHub 上传与部署（PWA 永久在线）

> 前提：有 GitHub 账号；仓库建议设为 **Public**（私有仓库的 Pages 需要付费）。

```bash
# 0. 在 GitHub 网页上新建一个空仓库，例如 yishu-review
#    （不要勾选 Add README / .gitignore，直接 Create repository）

cd D:\learn coding\yishu-review
git branch -M main                      # 统一用 main 分支
git remote add origin https://github.com/holdthe-fAIth/yishu-review.git
git push -u origin main
```

推送后：

1. 打开仓库 **Settings → Pages → Build and deployment**；
2. **Source** 选择 **GitHub Actions**；
3. 仓库自带的 [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) 会在每次 push main 时自动构建并部署（约 1–2 分钟）；
4. 部署完成后地址是：`https://holdthe-faith.github.io/yishu-review/`（Actions 页面 / Pages 设置页会显示）。

手机打开该地址 → 安装 PWA。**每次 `git push` 后线上自动更新**；App 打开时 Service Worker 自动更新版本。

### 定时更新课程数据（可选）

仓库自带 [.github/workflows/refresh-data.yml](.github/workflows/refresh-data.yml)：

- 每周一 10:00（北京时间）自动运行 `pnpm fetch:data` + `pnpm fetch:physics`，把 B站 最新视频写回 `data/courses.json` 并提交；
- 也可以在 GitHub → Actions → Refresh course data → Run workflow 手动触发；
- 若 GitHub 服务器访问 B站 接口被风控，可只在本地运行抓取脚本后手动提交（效果相同）；
- **语文数据暂未接入定时工作流**：需要本地跑 `pnpm fetch:chinese` + `pnpm build:chinese`，再把生成的 chinese 科目对象合并进 `data/courses.json`（步骤见 [docs/v4-语文与跳转说明.md](docs/v4-语文与跳转说明.md)）；
- 提交后 Pages 会自动重新部署，App 内「检查内容更新」即可拿到新数据。

### 用 SSH 推送（可选）

```bash
git remote set-url origin git@github.com:holdthe-fAIth/yishu-review.git
git push -u origin main
```

### 只想让别人也能安装（不部署 PWA）

也可以只把 `data/courses.json` 放到 GitHub，作为 APK 的「内容更新源」；或把 `dist/` 上传到任意 HTTPS 静态托管（Cloudflare Pages / Vercel / Netlify）。

---

## 三、功能清单（v4）

### 页面 1 · 课程
- **科目切换：数学 / 物理 / 语文**，选择记忆在本机。
- **老师切换（v4 新增）**：一个科目有 2 套及以上课程时，科目切换下面多一行老师切换（目前只有语文：茉莉老师 / 叁月聚粮）。每套课程独立进度，切老师后展开状态、专题合集选择、标题与总进度全部按当前课程重建；选择记忆在本机（`settings.activeCourses`）。
- **标题与副标题**：页面标题从 `src/config.ts` 的 `APP_NAME` 读取（「高中复习」）；副标题显示「当前老师 · 高中{科目} · N 个知识点 · 内容更新时间」。
- **课程页不显示总进度卡**：只保留紧凑的「继续复习」按钮 + 下一项提示；总进度统一放在知识体系页，避免重复。
- 二级 Segmented：系统课 / 专题课（没有专题的课程会自动隐藏，例如茉莉老师）。
- 系统课模块数：数学 24 / 物理 36 / 语文 茉莉 5、叁月 11。模块行 = 模块名 + `3/6` + 4px 粉色进度条；展开 2 列卡片。
  - 卡片：模块渐变自绘封面 + 时长 + **发布时间角标（左下角，老视频黄色）** + 标题 2 行 + 难度标签（暂无难度数据的科目自动隐藏）。
  - **已学内容自动排到最后**：完全学完的模块移到列表末尾并自动收起；模块内已打勾的知识点移到本模块末尾（设置可关）。
- 专题课：数学 7 个合集 / 323 条视频；物理 2 / 89；语文（叁月聚粮）1 个合集「高考冲刺100讲」/ 28 条视频。合集内已看视频自动排后，全部刷完的合集 tab 排到最后。（数学专题视频数随 B站 合集更新变化，见「关于」页数据生成日期）
  - 教辅类「一本书 / 100 讲」是单个多P视频，封面角标显示「**N 讲**」而不是几百小时的总时长。
  - **点卡片主体** → 记录 pending + 深链跳 B站 App；**点右上角圆圈** → 就地打勾不跳转；**长按/右键** → 菜单（标记完成、复制 BV、浏览器打开）。
  - 已完成：粉色圆 + 白勾、标题变灰、底部满格粉线。
- **旧版进度无损迁移**：`s:` / `t:` key 自动变成 `math:` 前缀；物理 / 语文使用 `physics:` / `chinese:` 前缀，各课程之间互不干扰。

### 页面 2 · 知识体系
- 顶部大进度环 +「已完成 X / N 个知识点 · 约 Y 小时」，N = **当前科目 + 当前老师**这套课的知识点数（数学 194、物理 444、语文 茉莉 44 / 叁月 191）。
- 当前课程模块列表（数学 24 / 物理 36 / 语文 茉莉 5、叁月 11）；24px 小环 + 名称 + 已看/总数 + 展开箭头；展开显示知识点 chip（已点亮粉底白字 ✓）。
- **已学模块 / 知识点自动排到最后**；点 chip 直接跳 B站对应分P/视频。
- ~~最弱模块~~（v2 已按需求移除）。

### 页面 3 · 我的
- 统计：已看视频数 / 累计时长 / 连续打卡天数（**全部科目合计**）。
- **学习日历**：月历形式（可切换月份），有学习的日期会点亮（颜色越深完成越多，今天有描边）；**点某一天**即可在下方查看当天学习内容（时间、知识点/视频、所属模块、科目/老师标签、时长、系统/专题标签）；下方「全部记录」可展开全部历史记录。
- 模块完成率横向条形图（纯 CSS）：跟课程页一样带**科目 + 老师**切换。
- 数据管理：**检查内容更新 / 内容更新源 / 恢复内置数据**、导出 JSON、导入 JSON、重置（二次确认）。
- 设置：跳转前确认、返回打勾提醒、**已学内容自动排到最后**、**启动时自动检查内容更新**、主题（浅/深/跟随系统）、**测试 B站 跳转**（按当前科目/老师的第一条视频诊断环境与深链，直接显示「第 N 分P → App 深链 page=N-1 / 网页 ?p=N」）。
- 关于：数据来源（4 位 UP 主）、每科目模块与知识点数、总专题合集/视频数、版本号、数据生成日期。

### 搜索（首页右上角）
- 跨 **873 个知识点 + 440 条专题视频**搜索，结果显示「科目 · 老师 · 模块」标签；难度筛选（全部/基础/中档/拔高），结果行内可直接打勾。

### 平板 / 横屏
- 手机 480px：保持原来的底部 3 tab 布局。
- ≥720px：内容框架放宽到 760px，系统课/专题课卡片 3 列。
- ≥900×600 横屏：底部 tabbar 自动变成**左侧竖向导航栏**，内容区最宽 1120px，卡片最多 4 列；搜索/弹层同步加宽。
- 学习日历、模块完成率在宽屏下限制最大宽度；模块进度条两列排列。

---

## 四、内容更新机制

```text
B站 接口（仅开发/CI 时）
   ↓ scripts/fetch-data.mjs（数学，保留物理/语文）
   ↓ scripts/fetch-physics.mjs（物理，保留数学/语文）
   ↓ scripts/fetch-chinese.mjs + build-chinese-subject.mjs（语文，需合并进 courses.json）
data/courses.json（v4：科目 → 多套课程，含发布时间）
   ↓ 构建时复制（scripts/copy-data.mjs）
public/data/courses.json → dist/data/courses.json（同源，PWA 可直接 fetch）
   ↓
App：设置里「内容更新源」（留空 = PWA 同源 / APK 默认 Pages 数据地址；也可自定义 jsDelivr 镜像）
   ↓
启动自动检查（每天最多一次）+ 我的页「检查内容更新」
   ↓ 发现 generatedAt 更新 → 写 localStorage 覆盖数据 → 刷新
```

- 数据校验：`src/data.ts` 的 `isValidCoursesData()` 会拒绝结构不对的远程数据（要求 **version ≥ 4** 的「科目 → 多套课程」结构）；
- 覆盖数据存 `localStorage` 的 `yishu-review:courses:v4`，优先于内置 JSON；旧 v2 / v3 覆盖数据不兼容 v4，读到会被自动清掉并回退内置 v4；
- 我的页可「恢复内置数据」一键清掉覆盖；
- 抓取脚本保留人工整理的模块顺序，用 B站 接口刷新标题/时长/**发布时间**；数学专题按最新发布时间排序，物理系统课按「上篇 → 下篇 → 选修」章节顺序，语文模块规则见 [scripts/build-chinese-subject.mjs](scripts/build-chinese-subject.mjs)。

---

## 五、核心机制

### 1）B站深链：网页 `?p=` 1 基，App 深链 `?page=` 0 基（v4 修复）

```text
数据里的 p（1 基，数学数据从 p=2 开始收录）
   ├─ 网页版兜底：https://www.bilibili.com/video/{bvid}?p={p}      // p 是网页第几个分P
   └─ B站 App 深链：bilibili://video/{bvid}?page={p - 1}           // page=0 是合集第 1 个分P
独立 BV（物理 / 语文 / 专题视频）：不带任何 page 参数
```

- **唯一校准点**：[src/lib/play-links.ts](src/lib/play-links.ts) 里的 `WEB_PAGE_BASE = 1` 与 `DEEP_PAGE_OFFSET = -1`；`buildPlayLinks()` 生成深链和网页兜底，`buildAndroidIntent()` 生成 Android intent。`src/lib/bilibili.ts` 转导出这些函数。
- **为什么不能共用同一个 page 值**：网页版 `?p=` 和 App 深链 `?page=` 的起算点不同（差 1）。如果两处共用数据里的 `p`，则网页对、App 永远晚一集；反过来则 App 对、网页错一集。所以链接生成必须分开：`intent://…video/{bvid}?page={深链值}` 的数据段用 0 基，`S.browser_fallback_url` 用 1 基网页地址。
- **真机校准**（换 B站 版本 / 换机型可重测）：
  1. 手机上打开 `bilibili://video/BV147411K7xu?page=0`，应是合集**第 1 个分P**；
  2. 再打开 `?page=1`，应是**第 2 个分P** → 保持 `DEEP_PAGE_OFFSET = -1`（数据里首个知识点是 `p=2`，所以它对应 `page=1`）；
  3. 若 `?page=1` 才是第 1 个分P，改成 `0`；
  4. 改完跑 `pnpm verify:jump`（7 项断言），并挑 3 个不同模块真机验收。
- **APK（Capacitor）**：`@capacitor/app-launcher` 直接 `openUrl(深链)`，按返回的 `completed` 判断；失败依次尝试简化深链 → 网页版。
  > 注意：该插件 v6 的 `canOpenUrl()` 内部是 `getPackageInfo(url)`，**只接受包名**，传 URL 永远 false——已修复为直接 `openUrl`。Android 11+ 包可见性在 `AndroidManifest.xml` 的 `<queries>` 声明（B站手机版/HD/国际版 + bilibili scheme）。
- **Android 浏览器 / PWA**：`intent://…#Intent;scheme=bilibili;package=tv.danmaku.bili;S.browser_fallback_url=…`（未装 App 自动回退网页版）。
- **iOS**：先 `bilibili://`，1.2s 未切走则回退网页版。
- **桌面**：新标签页打开网页版（方便验收 `?p=`）。
- 排查入口：**我的 → 测试 B站 跳转**，会按当前科目/老师显示环境、B站 App 是否安装、深链 URL 和「第 N 分P → page=N-1」说明。
- 详细原理、校准记录模板见 [docs/v4-语文与跳转说明.md](docs/v4-语文与跳转说明.md)。

### 2）跳转 → 回来打勾

1. 跳转前把 `{ key, name, at }` 写入 `localStorage` 的 `pending`（只保留一条）；
2. 切回 App / 网页（`visibilitychange`、`focus`、`pageshow`；APK 额外监听 `@capacitor/app` 的 `appStateChange`），`pending` 存在且离开 ≥30 秒 → 底部浮条「看完了《…》？ [✓ 打勾] [× 忽略]」；
3. 打勾立即生效并清 pending；忽略只清 pending；设置里可关闭提醒。

### 3）本地状态（`yishu-review:state:v1`）

```ts
{
  v: 1,
  done: {
    'math:s:5': { at },                  // 数学系统课（分P）：${subjectId}:s:{p}
    'physics:s:BV1Y64y1B7QC': { at },    // 物理/语文系统课（独立 BV）：${subjectId}:s:{bvid}
    'math:t:8397438:BV...': { at },      // 专题：${subjectId}:t:{seasonId}:{bvid}
    'chinese:t:8079367:BV...': { at }    // 语文专题同理
  },
  pending?: { key, name, at },
  settings: {
    confirmBeforeJump, returnPrompt, theme,
    sortCompletedLast,            // 已学内容排到最后
    autoCheckUpdate, updateUrl,   // 自动检查更新 / 内容更新源
    activeSubject,                // 当前科目：math / physics / chinese
    activeCourses: {              // 每个科目当前选中的课程（老师）
      chinese: 'moli' | 'sanyue'
    }
  }
}
```

> 旧版 `s:{p}` / `t:{seasonId}:{bvid}` 会在启动或导入时自动补 `math:` 前缀，完成时间和日历记录都不丢；旧 localStorage 没有 `activeCourses` 时自动补默认 `{}`，失效的课程 id 在读取时回退该科目第一套课。

---

## 六、项目结构

```
yishu-review/
├─ data/
│  ├─ courses.json             # v4 生产数据（3 科目 / 4 套课程，含发布时间）
│  ├─ chinese-raw.json         # 语文原始抓取缓存（两位老师全部合集，供复现/核对）
│  └─ chinese-subject.json     # 语文科目对象（由 build-chinese-subject.mjs 生成，已合并进 courses.json）
├─ public/data/courses.json    # 构建时由 data 拷贝（同源内容更新用，git 忽略）
├─ scripts/
│  ├─ fetch-data.mjs           # 刷新数学数据，保留物理/语文（pnpm fetch:data）
│  ├─ fetch-physics.mjs        # 刷新黄夫人物理数据，保留数学/语文（pnpm fetch:physics）
│  ├─ fetch-chinese.mjs        # 抓语文两位老师全部合集 → data/chinese-raw.json（pnpm fetch:chinese）
│  ├─ build-chinese-subject.mjs # 语文模块划分/命名/汇总 → data/chinese-subject.json（pnpm build:chinese）
│  ├─ verify-chinese.mjs       # 语文数据自检：结构 / bvid 唯一 / 汇总 / 与 raw 交叉核对（pnpm verify:chinese）
│  ├─ enrich-part-counts.mjs   # 补全省略的多P合集分P数（显示「N 讲」，pnpm enrich:data）
│  ├─ verify-data.mjs          # 三科目数据校验 153 项（pnpm verify:data）
│  ├─ verify-jump.mjs          # 跳转链接单元校验 7 项（pnpm verify:jump；Node ≥22.18 才真正执行，低版本自动跳过）
│  ├─ e2e-check.mjs            # Edge headless 功能验收（pnpm verify:ui，支持 SKIP_PWA=1）
│  ├─ screenshot.mjs           # 视觉验收截图 6 张（pnpm screenshot）
│  ├─ cdp.mjs                  # 零依赖 CDP 客户端
│  ├─ copy-data.mjs            # data/courses.json 压缩后写到 public/data/（供 PWA 同源检查更新）
│  ├─ build-apk.ps1            # 一键打包 APK（pnpm build:apk）
│  ├─ generate-icons.py        # PWA / Android 图标生成（当前字形「高中」）
│  └─ generate-android-icons.py # Android 图标生成
├─ src/
│  ├─ data.ts                  # 科目/课程数据接入 / 派生结构 / key / 远程覆盖 / 主题色
│  ├─ types.ts                 # v4 类型（SubjectInfo → CourseInfo → SystemCourse）
│  ├─ config.ts                # APP_NAME('高中复习') / APP_VERSION / 默认更新源 / 阈值
│  ├─ store/AppStore.tsx       # useReducer + Context + localStorage 单 key + 旧 key 迁移
│  ├─ lib/
│  │  ├─ play-links.ts         # 网页 ?p= / App 深链 ?page= 换算（DEEP_PAGE_OFFSET，唯一校准点）
│  │  ├─ bilibili.ts           # 深链 / intent / APK AppLauncher / 跳转诊断
│  │  ├─ jump.tsx              # 跳转 + pending 确认
│  │  ├─ updates.ts            # 检查内容更新 / 应用覆盖数据
│  │  ├─ history.ts            # 学习日历 / 每日记录 / 热力统计（带科目）
│  │  ├─ progress.ts           # 模块/课程进度、连续打卡、累计时长 + 已学排后（原 sort.ts 已并入）
│  │  ├─ search.ts             # 跨科目搜索（首次搜索建小写索引）
│  │  └─ format.ts             # 时长 / 日期 / 百分比格式化
│  ├─ components/              # Segmented(含 CourseSwitches 科目+老师切换) / Cover / ProgressRing / CheckButton / Sheet(含 ActionSheet) / Toast / TabBar / ReturnPromptBar / UpdateBanner / Icons / LevelTag
│  └─ pages/                   # CoursePage / KnowledgePage / MinePage / SearchPage（各自 CSS）
├─ docs/                       # 需求模板 / AI 提示词模板 / A 版设计提示词 / v4 语文与跳转说明
├─ android/                    # Capacitor Android 工程（APK）
├─ .github/workflows/          # deploy-pages.yml（Pages 部署）/ refresh-data.yml（每周刷数学+物理）/ verify.yml（CI：含 verify:chinese、verify:jump）
├─ capacitor.config.ts
├─ vite.config.ts              # PWA / 离线缓存 / VITE_BASE 子路径部署
└─ README.md
```

---

## 七、版本历史与验收

| 版本 | 内容 |
| --- | --- |
| v1.0.0 | A 版目录型 PWA + APK：课程/知识体系/我的、打勾进度、B站深链 + 返回浮条、搜索、暗色、离线 |
| **v2.0.0** | 内容更新检查（手动 + 每日自动）、学习时间表 + 打卡热力图、卡片发布时间、已学内容自动排后（可关）、移除最弱模块、修复 APK 跳转 B站 App、重新抓取一数主页（7 合集/320 视频/发布时间/教辅多P 显示「N 讲」）、GitHub Pages 部署 + 每周数据刷新工作流 |
| **v2.1.0** | 把「打卡热力图 + 学习时间表」合并为**学习日历**：月历标出有学习的日期，点日期查看当天学习内容，可切换月份 / 回到今天，全部记录可展开 |
| **v2.1.1** | 上线 GitHub（仓库 + Pages）：线上 PWA 可安装；APK 默认内容更新源改为 Pages 数据地址（国内可访问）；修复 GitHub Actions 构建（PWA SW 改为手动注册） |
| **v2.1.2** | 课程页系统课模块学完后自动排到列表末尾并收起；手动展开不误关；全部完成时默认全部收起 |
| **v3.0.0** | 新增**物理科目（黄夫人）**：36 模块 / 444 知识点 + 2 专题合集 / 89 视频；数学/物理一级切换；旧数学进度自动迁移；跨科目搜索、学习日历、统计与模块完成率；数据升级 v3 多科目结构；黄夫人物理抓取脚本 |
| **v3.1.0** | 改名「数理复习」+ 粉蓝「数理」图标（PWA / Android / favicon）；课程页删除重复的总进度卡，只保留紧凑「继续复习」；平板 ≥720px 三列、≥900×600 横屏左侧导航栏 + 最宽 1120px 内容 + 最多 4 列卡片 |
| **v4.0.0** | 改名「高中复习」、版本 4.0.0（APK versionCode 8）；新增**语文科目**：茉莉老师 5 模块 / 44 知识点 + 叁月聚粮 11 模块 / 191 知识点 + 1 专题 28 视频；数据升级 v4「科目 → 多套课程」结构，科目内可切换老师（`activeCourses`，旧进度不丢）；**修复 B站 App 深链分P 0 基导致的集数错位**（网页 `?p=` 保持 1 基、深链 `page = p - 1`，校准点 `play-links.ts` 的 `DEEP_PAGE_OFFSET = -1`）；远程覆盖数据升级 `yishu-review:courses:v4`（清掉旧 v3/v2）；新增 `verify:jump`（7 项）/ `verify:chinese` 并接入 `pnpm check` 与 CI；PWA / Android 图标重新生成为「高中」；数学专题数据刷新为 7 合集 / 323 视频 |
| **v4.0.1** | 纯性能优化，行为不变（APK versionCode 9）。课程视图预计算模块 / 合集索引（`itemsByModuleId` / `videosByTopicId` / `videosBySeasonId`），进度统计与渲染不再全量 `filter`；模块排序改稳定分区；课程页模块分组改 `React.memo` + 逐项比对 `done`，打勾只重渲染被改的模块；新增 `src/lib/search.ts` 小写索引，搜索每次按键只做子串匹配；知识体系页只为已展开模块准备 chip；学习记录预存 `dateKey`；我的页统计 `useMemo`；清理无引用导出（净减约 30 行） |
| **v4.0.2** | 重构瘦身版，功能不变（APK versionCode 10，**APK 4.14 MB → 1.02 MB**）。`src/` 源码 7863 → 3691 行（有效代码 6610 → 3207 行，约 -51%）；CSS 2621 → 450 行（一行一条规则，删 4 个未用类）；合并 `sort.ts` → `progress.ts`、`SubjectSwitch`+`TeacherSwitch` → `CourseSwitches`，卡片/弹层/列表行抽共用组件，图标压缩为 19 个；`public/data/courses.json` 输出为紧凑 JSON（426 → 262 KB）；APK 改 release 构建（R8 + shrinkResources + zh/en 资源裁剪 + splash 改 XML layer-list + 剔除 PWA 专用资源），仍用 debug 证书签名可覆盖安装 |

### 验收结果

**v3.1（历史实测）**：`pnpm typecheck` / `pnpm build` 通过；`pnpm verify:data` 数学 194 / 物理 444 / 9 合集 409 视频等 60+ 项通过；`pnpm verify:ui` 100 项 Edge headless 验收通过；`pnpm screenshot` 视觉验收图；APK v3.1.0 打包验证通过；线上 PWA 可用。

**v4.0.0（2026-12-11 实测）**：
- `pnpm typecheck` 通过
- `VITE_DISABLE_PWA=1 pnpm build` 通过（本机 proot 的替代构建；含 Service Worker 的标准 `pnpm build` 在 CI / Windows 上跑，本机无法验证）
- `pnpm verify:data` 通过（**153 项**：数学 24/194/7/323、物理 36/444/2/89、语文 moli 5/44/0/0 + sanyue 11/191/1/28，seasonId 8079367）
- `pnpm verify:chinese` 通过（1 条提示：叁月「记叙文故事写法」合集只有 2 条，B站 原合集如此）
- `pnpm verify:jump` 通过（**7 项**：网页 `?p=` 1 基 / 深链 `page` 0 基 / intent 兜底 / 独立 BV 不带 page）
- `pnpm verify:ui`：本机 `SKIP_PWA=1` 构建 **100 项全过**（跳过 5 项 PWA 检查；完整构建预计 105 项）
- `pnpm screenshot`：6 张验收图（480 宽：数学 / 语文 / 知识体系 / 我的 / 搜索 + 1024 平板）
- 数据：`generatedAt = 2026-12-11T03:10:54.300Z`（version 4）
- **真机跳转验收（2026-12-11，小米 Xiaomi 2410CRP4CC / Android 17，哔哩哔哩 App）**：直接打开深链实测 `page=0` → 第 1 个分P「一数指南」、`page=3` → 第 4 个分P「一本通介绍」、`page=5` → 第 6 个分P「子集的概念」→ **B站 App 分P 确认为 0 基**，`DEEP_PAGE_OFFSET = -1` 正确；用修好的构建在手机上点击「集合 → 子集的概念（p=6）」网页打开 `?p=6` 且标题为「集合】2子集的概念（易）」、点击「函数 → 引导课（p=18）」打开 `?p=18` 且标题为「函数】1引导课：高中为什么用f(x)」；语文独立 BV 点「材料啥都看不懂，作文次次满分」打开对应 BV 页面。旧 APK v3.1.0 复现了差一集现象（点「不等式解法梳理」p=3 实际打开第 4 个分P）。详细记录：[docs/v4-语文与跳转说明.md](docs/v4-语文与跳转说明.md)
- 待办：**APK 未打包**（`pnpm build:apk` 产出 `yishu-review-4.0.0-debug.apk` 后覆盖安装验证）；**线上 Pages 仍是 v3.1 版**，需 push 后等 Actions 部署才生效

**v4.0.1（2026-12-12 实测）**：
- `pnpm check` 通过（copy-data + tsc + `verify:data` 153 项 + `verify:jump` 7 项 + `verify:chinese` + 含 Service Worker 的标准 PWA 构建）
- `pnpm verify:ui`：**105 项全过**（完整构建，含 manifest / Service Worker / 离线打开），无 console 报错
- 性能（Edge headless 480×900@2x，生产构建）：数学打勾（194 张卡片全展开）7.38 → 1.13 ms；物理打勾（444 张卡片全展开）32.94 → 16.63 ms；知识体系「收起全部」10.55 → 3.11 ms；我的页切科目 2.26 → 0.80 ms；纯计算路径 2–49x（模块排序 0.2649 → 0.0054 ms、搜索匹配 ~0.32 → 0.03 ms）
- 剩余开销在浏览器合成 / 绘制（CPU profile 中 JS 仅约 3%），未改动任何样式与交互
- APK：`pnpm build:apk` 产出 `yishu-review-4.0.1-debug.apk`（versionCode 9，4.0 MB），与 3.1.0 / 4.0.0 同一 debug 证书，可覆盖安装；已附到 GitHub Release `v4.0.1`
- 数据：`generatedAt` 未变（2026-12-11T03:10:54.300Z，version 4）

**v4.0.2（2026-12-21 实测）**：
- `pnpm check` 通过（copy-data + tsc + `verify:data` 153 项 + `verify:jump` 7 项 + `verify:chinese` + 含 Service Worker 的标准 PWA 构建）
- `pnpm verify:ui`：**105 项全过**（完整构建，含 manifest / Service Worker / 离线打开），无 console 报错
- 剔除 PWA 专用文件后的 APK Web 资源单独用 `SKIP_PWA=1` 跑验收：**100 项全过**，无 console 报错
- `pnpm screenshot` 13 张（手机 480 / 平板 1024 / 暗色 / 搜索 / 专题）视觉正常
- 源码：`src/` 7863 → 3691 行（TS/TSX 5242 → 3241、CSS 2621 → 450；有效代码 6610 → 3207 行，-51.5%）；dist 主 JS 466.8 → 458.1 KB（含 262 KB 内联数据；压缩后 gzip 145.5 KB）、CSS 32.2 → 31.6 KB；PWA 预缓存 952 → 783 KiB（`data/courses.json` 压紧 426 → 262 KB）
- APK：`pnpm build:apk` 产出 `yishu-review-4.0.2.apk`（versionCode 10，**1.02 MB** / 1,073,170 字节，较 4.0.1 的 4.14 MB **-74%**，SHA256 `9a143294af4ae3a5d5ca437e667ad50cd04a822330fa663909e3aacb0bc6c802`），与旧版同一 debug 证书（`2141cba4…feb6`），可覆盖安装
- 说明：本地 `targetSdk 34` 下 release 构建的 R8 规则已保留 `com.getcapacitor.**` / `com.capacitorjs.plugins.**`；**真机安装与 B站 跳转仍需在手机上确认**
- 发布（2026-12-21）：已 push `main` 并打 tag `v4.0.2`、发布 GitHub Release（APK + `.sha256` + LICENSE + NOTICE）；`Verify` / `Deploy PWA` 工作流均成功，线上 <https://holdthe-faith.github.io/yishu-review/> 为 v4.0.2 构建（`assets/index-DgA63lRg.js`）且 `data/courses.json` 已更新到 2026-12-21

---

## 八、常见问题

| 现象 | 排查 |
| --- | --- |
| 点知识点没打开 B站 App，跳了浏览器 | 我的 → **测试 B站 跳转**：看「B站 App 是否检测到」。若显示未检测到，确认装了哔哩哔哩/HD/国际版；v2 已改为直接 `openUrl` 深链，若仍异常请把诊断页截图发来 |
| 跳到 B站 但集数不对 | v4 已按 **0 基**修正（网页 `?p=` 1 基、App 深链 `?page=` 0 基，即 **深链 page = 数据 p - 1**）。若换 B站 版本/机型后仍不对：按「五、核心机制」的步骤重新校准 `DEEP_PAGE_OFFSET`（只改 [src/lib/play-links.ts](src/lib/play-links.ts) 一处），跑 `pnpm verify:jump`，再用 3 个不同模块真机验收 |
| 语文只能看到一个老师 / 没有老师切换 | 确认 `data/courses.json` 的 chinese 科目 `courses` 有 2 套，且当前数据版本 ≥ v4；旧 v3 在线更新数据会被自动清掉，到「我的 → 检查内容更新」重新拉 v4 |
| 切回 App 没弹浮条 | 需离开 ≥30 秒且设置里「返回打勾提醒」开启 |
| 检查内容更新失败 | APK 默认用 GitHub Pages 数据地址（`https://holdthe-faith.github.io/yishu-review/data/courses.json`），确认手机能打开该地址；打不开可在「内容更新源」换 jsDelivr 镜像；PWA 需同源部署 `data/courses.json` |
| 更新后进度/数据异常 | v3 的在线更新数据与 v4 结构不兼容，已自动清除；重新检查更新即可。进度仍在 `yishu-review:state:v1`，不受数据版本影响 |
| 封面不显示 | 首次需要网络；B站图床不可达时自动退化为渐变封面（会重试） |
| 数据丢了 | 检查是否清站点数据；「我的 → 导出 JSON」定期备份 |
| 页面空白/安装失败 | PWA 必须 HTTPS；GitHub Pages 子路径部署要用 `VITE_BASE`（工作流已处理） |
| 本机构建报 workbox/SW 错误 | 本机 proot 没有可用 SW 写入环境，用 `VITE_DISABLE_PWA=1 pnpm build`；线上构建不要这个变量 |

---

## 九、依赖说明（刻意保持极简）

- 运行时：`react`、`react-dom`、`@capacitor/core`、`@capacitor/app`、`@capacitor/app-launcher`
- 开发/构建：`vite`、`@vitejs/plugin-react`、`typescript`、`vite-plugin-pwa`、`@capacitor/cli`、`@capacitor/android`
- 无 UI 组件库、无路由库、无状态管理库、无图表库、无请求库。

---

## 十、License / 第三方内容

本项目**代码**以 [MIT License](LICENSE) 开源。

课程数据、视频标题与封面、UP 主名称、B站相关商标等第三方内容**不在 MIT 授权范围内**，相关权利归原权利人所有。详细说明见 [NOTICE](NOTICE)。

本项目是非官方个人复习工具，与哔哩哔哩、一数、黄夫人、茉莉老师、叁月聚粮均无隶属关系，也未获得其官方授权或背书。用于商业用途或上架应用商店前，请自行取得必要授权并遵守平台规则。
