# AGENTS.md · 「高中复习」项目说明书（v4.0.2）

> 给**任何接手本项目的 AI / 开发者**：先读这个文件，再动手。它包含项目结构、v4 数据模型、核心机制、开发命令、验收方式、发布流程、踩过的坑和已知遗留。
> 项目不依赖任何特定 AI 或对话——仓库是唯一事实来源。换电脑、换 AI、开新会话，读完这份 + README + 相关源码即可继续开发。

---

## 1. 项目是什么

- **名称**：高中复习（v4.0.2）。仓库名 `yishu-review`、Android 包名 `com.yishu.review` 是历史遗留，**不改名**（改名会导致覆盖安装丢进度）。
- **定位**：把 B站 4 位 UP 主的高中视频整理成「知识体系 + 打勾进度本」的 App；**不是播放器**，App 内不放视频。
  - 数学：一数（mid `14229967`）24 模块 / 194 知识点 + 7 专题合集 / 323 视频
  - 物理：黄夫人（mid `23630128`）36 / 444 + 2 / 89
  - 语文：茉莉老师讲语文（mid `3632310847014973`）5 模块 / 44 知识点；叁月聚粮（mid `470040839`）11 模块 / 191 知识点 + 1 专题 / 28 视频
  - 合计 3 科目 / 4 套课程 / 76 模块 / 873 知识点 / 10 专题合集 / 440 专题视频；系统课时长：数学约 113.6 小时、物理约 111.6 小时、语文茉莉约 5.1 + 叁月约 43.5 小时（约 274 小时）
  - 数据生成时间 `generatedAt = 2026-12-11T03:10:54.300Z`（version 4）；**数学专题视频数会随 B站 合集更新变化**（当前 323），App「我的 → 关于」页显示当前数据生成日期
- **核心循环**：选科目（语文再选老师）→ 点知识点 → 深链唤起 B站 App 播放对应视频 → 看完切回 → 浮条「看完了？」→ 一键打勾 → 卡片 / 模块 / 课程 / 科目进度与学习日历联动。
- **线上**：<https://holdthe-faith.github.io/yishu-review/>（GitHub Pages，自动部署）
- **仓库**：<https://github.com/holdthe-fAIth/yishu-review>
- **形态**：PWA（可安装、可离线）+ Android APK（Capacitor 6，debug 签名，`pnpm build:apk` 打包）
- **许可**：代码 MIT（`LICENSE`）；课程数据、封面、UP 名称等第三方内容不在 MIT 范围内，见 `NOTICE`（已更新为「高中复习」并把 4 位 UP 主列入第三方说明）。

## 2. 技术栈（不要随意更换/加依赖）

- Vite 5 + React 18 + TypeScript + **原生 CSS**（CSS 变量主题）
- `vite-plugin-pwa`：PWA / 离线 / 运行时封面缓存
- Capacitor 6 + `@capacitor/app` + `@capacitor/app-launcher`：APK / 原生深链 / 前后台监听
- **零** UI 组件库、图表库、路由库、状态管理库、请求库
- 数据：`data/courses.json`（v4「科目 → 多套课程」，静态 import，**运行时不请求 B站 接口**）
- 持久化：`localStorage` 单 key（读写全部收口在 `src/store/AppStore.tsx`）

## 3. 数据模型 v4（`src/types.ts`）

```ts
SystemItem   // 一个知识点：分P `p`（可选）、自带 `bvid`（可选，缺省继承模块/系统课）、no/name/duration/pubdate…
ModuleInfo   // { id, name, count, durationMin, bvid?, items[] }
SystemCourse // { id, bvid?, title, subtitle, kpCount, durationMin, modules[] }
TopicInfo    // { id, seasonId, title, count, durationMin?, videos[] }
CourseInfo   // 一套课程 = 一位老师：{ id(全局唯一), name(显示名), up, systemCourse, topics[] }
SubjectInfo  // { id: 'math'|'physics'|'chinese', name, courses[] }   // courses 顺序即默认/切换顺序
CoursesData  // { version: 4, generatedAt, subjects[] }
```

关键规则（改数据/加科目必须遵守）：

1. **course.id 全局唯一**（`yishu` / `huangfuren` / `moli` / `sanyue`），UI 用 `${subjectId}:${courseId}` 定位课程视图。
2. **存储 key 与 v3 完全兼容，旧进度不丢**：
   - 数学系统课（有分P）：`${subjectId}:s:${p}`，例如 `math:s:5`
   - 独立 BV 系统课（物理/语文）：`${subjectId}:s:${bvid}`，例如 `physics:s:BV...`、`chinese:s:BV...`
   - 专题视频：`${subjectId}:t:${seasonId}:${bvid}`
3. 语文 item **一律自带 `bvid`、不带 `p`**；模块 id 带老师前缀（`moli-01` / `sanyue-01`），模块内 `no` 从 1 连续；每个模块**不超过 30 条**（超过 30 要在 `build-chinese-subject.mjs` 里再拆；小合集可能只有 2 条，如 `sanyue-11`）。
4. 数学 `systemCourse.bvid = BV147411K7xu`（整本大合集，198 分P / 194 知识点，p 从 2 起）；物理每条是独立 BV。
5. 语文数据链路：`scripts/fetch-chinese.mjs` → `data/chinese-raw.json` → `scripts/build-chinese-subject.mjs` → `data/chinese-subject.json` →（合并）`data/courses.json` 的 chinese 科目；`scripts/verify-chinese.mjs` 自检。合并步骤见 [docs/v4-语文与跳转说明.md](docs/v4-语文与跳转说明.md)。

## 4. 目录速览

```
data/
├─ courses.json              # v4 生产数据：数学 24/194/7/323、物理 36/444/2/89、语文 16/235(44+191)/1/28
├─ chinese-raw.json          # 语文原始抓取缓存（两位老师全部合集，可复现/核对）
└─ chinese-subject.json      # 语文科目对象（build 脚本产物，已合并进 courses.json）
public/data/courses.json     # 构建时由 data 压缩复制（同源内容更新用，git 忽略）
src/
├─ data.ts                   # 科目/课程接入、派生视图、key、远程覆盖、主题色、SUBJECT_SUMMARIES
├─ types.ts                  # 所有类型（v4 科目→多课程、State/Settings/PlayTarget）
├─ config.ts                 # APP_NAME='高中复习'、APP_VERSION='4.0.2'、默认更新源
├─ store/AppStore.tsx        # useReducer + Context + localStorage（唯一状态入口 + 旧 key 迁移 + activeCourses）
├─ lib/
│  ├─ play-links.ts          # 网页 ?p=(1基) / App 深链 ?page=(0基) 换算；DEEP_PAGE_OFFSET 唯一校准点
│  ├─ bilibili.ts            # 深链 / intent / APK AppLauncher / 跳转诊断（转导出 play-links 的函数）
│  ├─ jump.tsx               # 跳转 + pending + 确认弹窗
│  ├─ updates.ts             # 检查内容更新 / 应用远程数据
│  ├─ history.ts             # 学习日历 / 每日记录 / 热力统计（带科目）
│  ├─ progress.ts            # 模块/课程进度、连续打卡、累计时长 + 已学排后（原 sort.ts 已并入）
│  ├─ search.ts              # 跨科目搜索（首次搜索时建一次小写索引，之后只做子串匹配）
│  └─ format.ts              # 时长/日期/百分比格式化
├─ components/               # Segmented(含 CourseSwitches) / Cover / ProgressRing / CheckButton / Sheet(含 ActionSheet) / Toast / TabBar / ReturnPromptBar / UpdateBanner / Icons / LevelTag
├─ pages/                    # CoursePage / KnowledgePage / MinePage / SearchPage（各自 CSS）
├─ App.tsx                   # 3 tab 壳 + Providers（按「科目:课程」key 重挂载课程/知识体系页）
├─ index.css                 # 设计 token + 全局/共享组件样式（一行一条规则的紧凑写法，暗色变量）
└─ main.tsx                  # 入口（浏览器注册 SW；APK 内跳过）
scripts/                     # 数据抓取/校验、跳转校验、e2e、截图、APK 打包、图标生成
android/                     # Capacitor Android 工程（build/ 等已 gitignore）
.github/workflows/           # deploy-pages.yml（部署）、refresh-data.yml（每周刷数学+物理）、verify.yml（CI：typecheck + verify:data + verify:chinese + verify:jump + build）
```

## 5. 开发命令

```bash
pnpm install
pnpm dev                 # 开发（局域网可手机真机调试深链）
pnpm typecheck           # tsc --noEmit（strict + noUnusedLocals/Parameters）
pnpm verify:data         # 三科目数据校验 153 项（math/physics/chinese 精确计数 + key 唯一 + 发布时间）
pnpm build               # 复制数据 + tsc + vite build（PWA 产物）
pnpm check               # copy-data + tsc + verify:data + verify:jump + verify:chinese + vite build（提交前一键）
pnpm preview             # 预览 dist

# 受限环境（本机 proot / 无可用 SW 写入环境）：构建时跳过 PWA
VITE_DISABLE_PWA=1 pnpm build        # 或 VITE_DISABLE_PWA=1 pnpm check

# 跳转链接单元校验（不依赖浏览器；网页 1 基 / 深链 0 基）
pnpm verify:jump         # 直接 import src/lib/play-links.ts，Node ≥22.18 才真正执行（低版本自动跳过 exit 0）

# 语文数据（详见 docs/v4-语文与跳转说明.md）
pnpm fetch:chinese       # 抓 B站 → data/chinese-raw.json
pnpm build:chinese       # 划分模块 → data/chinese-subject.json
pnpm verify:chinese      # 契约自检 + 与 raw 交叉核对

# UI 功能验收（需要先 build + preview，本机有 Edge）：
pnpm preview --port 4173
pnpm verify:ui           # Edge headless 功能验收（CDP 脚本 scripts/e2e-check.mjs；100+ 项，覆盖三科目/语文老师切换/旧进度迁移/深链/搜索/日历/平板/PWA）
SKIP_PWA=1 pnpm verify:ui            # 配合 VITE_DISABLE_PWA=1 构建时，跳过 5 项 PWA 段（本机 100 项全过）
pnpm screenshot          # 视觉验收截图 6 张（480×900@2x ×5 + 1024×768 平板 ×1）→ screenshots/

pnpm fetch:data          # 从 B站 刷新数学数据（仅开发/CI；保留物理/语文）
pnpm fetch:physics       # 从 B站 刷新物理数据（仅开发/CI；保留数学/语文）
pnpm enrich:data         # 补全省略的多P合集分P数（显示「N 讲」）
pnpm build:apk           # 打 Android APK（需要 .tools 便携 JDK/SDK，见 README）
```

> `pnpm check` 与 CI（`.github/workflows/verify.yml`）已串起 `verify:data` + `verify:jump` + `verify:chinese`；`verify:jump` 需要 Node ≥22.18 才会真正执行，CI 的 Node 20 上自动跳过并以 exit 0 结束（不阻塞）；本机满足 Node ≥22.18 时正常跑 7 项断言。

## 6. 核心机制（改代码前必须知道）

1. **B站 跳转：网页 `?p=` 1 基、App 深链 `?page=` 0 基**（v4 修复点）
   - `src/lib/play-links.ts` 是**唯一换算处**：`WEB_PAGE_BASE = 1`、`DEEP_PAGE_OFFSET = -1`；`buildPlayLinks()` 同时生成 `deep`（`bilibili://video/{bvid}?page={p-1}`）和 `web`（`https://www.bilibili.com/video/{bvid}?p={p}`）；`buildAndroidIntent()` 的 intent 数据段用深链 page（0 基），`S.browser_fallback_url` 用网页 p（1 基）。
   - `src/lib/bilibili.ts` 转导出这些函数；**不要在其他文件里再写 offset**。
   - 独立 BV（物理/语文知识点、所有专题视频）不带任何 page；数学系统课分P必须带。
   - 真机校准：`bilibili://video/BV147411K7xu?page=0` 是合集第 1 个分P、`?page=1` 是第 2 个分P → 保持 `-1`（数据里首个知识点是 `p=2`，对应 `page=1`）；若 `?page=1` 才是第 1 个分P → 改 `0`；改完跑 `pnpm verify:jump` + 3 个不同模块真机验收。诊断入口「我的 → 测试 B站 跳转」会显示「第 N 分P → page=N-1、网页 ?p=N」。
   - Android intent / APK `@capacitor/app-launcher` 细节见 `bilibili.ts` 注释：`canOpenUrl` 只接受包名；APK 里直接 `openUrl(深链)` 并按 `completed` 判断，失败降级；Android 11+ 需要 Manifest `<queries>`。
2. **科目 → 多套课程（老师）**
   - `src/data.ts`：`getSubject(subjectId?, courseId?)` 返回「科目 × 当前课程」视图 `SubjectView`（聚合口径都是当前课程）；课程 id 缺失/失效回退该科目第一套课。
   - `SUBJECT_VIEWS` = 所有「科目 × 课程」拍平（搜索/统计用）；`COURSE_VIEW_BY_KEY`（`${subjectId}:${courseId}` → 视图）；`SUBJECT_SUMMARIES`（科目跨课程聚合，我的页「关于」用）。
   - `settings.activeCourses: Record<subjectId, courseId>` 记住每个科目选中的老师；旧 state 没有该字段时 normalize 补 `{}`，失效 id 读取时回退第一套。
   - `CourseSwitches`（`components/Segmented.tsx`，复用 `Segmented`，老师切换 `size='sm'`）在科目有 >1 套课时才渲染老师行；课程页 / 知识体系页 / 我的页（模块完成率）三处共用，选中状态直接写回 `settings`。
   - `App.tsx` 给课程页/知识体系页的 `key` 是 `${subject.info.id}:${course.id}`：切老师会整体重挂载（展开状态、专题合集选择等全部重建）。
3. **进度口径**
   - 课程页「继续复习」、知识体系页总进度环/模块列表 = **当前科目 + 当前课程**（`getSubject` 视图的 `totalKp` 等）。
   - 我的页三张统计卡、学习日历、累计时长 = **全部科目合计**（`done` 条数 / `watchedSeconds` / `streakDays`）；模块完成率条形图跟随科目+老师切换。
   - 所有进度都是派生态，不落库；只存 `done` 的 key + 打勾时间。
   - 视图里已预计算好索引（`itemsByModuleId` / `videosByTopicId` / `videosBySeasonId`），渲染时直接取，**不要再对 `systemItems` / `topicVideos` 做全量 filter**。
4. **pending + 返回浮条**：跳转前写 `pending{key,name,at}`；`ReturnPromptBar` 监听 `visibilitychange/focus/pageshow`（APK 加 `appStateChange`），离开 ≥30s 弹浮条；打勾/忽略都会清 pending。
5. **本地状态**：`yishu-review:state:v1`（唯一 key）。`done` 的 key 规则见第 3 节；`settings` 含 `activeSubject` + `activeCourses`。旧 `s:` / `t:` 在 `normalizeState` 里迁移为 `math:`，导入旧 JSON 也兼容；`activeCourses` 在 `sanitizeActiveCourses` 里只保留 string 值。
6. **内容更新 / 数据覆盖**：`src/lib/updates.ts` + `src/data.ts`。PWA 默认拉同源 `data/courses.json`；APK 默认拉 `src/config.ts` 的 Pages 地址（`raw.githubusercontent.com` 国内不可用）。远程数据校验通过后写 `localStorage` 的 **`yishu-review:courses:v4`** 并刷新；旧 `:v3` / `:v2` 覆盖数据不兼容 v4，`loadDataOverride` 会清掉并回退内置；「恢复内置数据」清除覆盖。`isValidCoursesData` 只接受 `version >= 4` 的科目/课程结构。
7. **已学排后**：`src/lib/progress.ts`（`orderItems` / `orderModuleStats` / `orderTopics`，稳定的「未完成在前、已完成在后」分区），由设置 `sortCompletedLast` 控制；学完的模块排到列表末尾后由 `CoursePage` 自动收起（只处理「未完成 → 完成」瞬间，手动展开不误关）。
8. **搜索**：`src/lib/search.ts` 的 `searchAll()` 搜全部课程的 `ALL_SYSTEM_ITEMS` + `ALL_TOPIC_VIDEOS`（首次搜索建一次小写索引），难度筛选与 60 条上限在 `SearchPage`；结果标签「科目 · 老师 · 模块」。
9. **响应式布局**：手机 480px 单列底部 tab；≥720px 框架放宽、卡片 3 列；≥900×600 横屏底部 tab 变左侧导航栏、内容 1120px、卡片最多 4 列。规则在 `src/index.css` 和各页 CSS 的 media query。
10. **发布**：`git push origin main` → GitHub Actions 自动部署 Pages（工作流里 `VITE_BASE=/仓库名/`）；APK 用 `pnpm build:apk`。

## 7. 代码约定

- TypeScript strict + `noUnusedLocals`/`noUnusedParameters` 必须通过；不要新增 `any` 滥用。
- 样式只用 `src/index.css` 里的 CSS 变量（`--card/--text/--text-2/--line/--pink/--bg/--radius/--shadow` 等），保证暗色自动适配；页面样式放各自 `pages/*.css`。
- 纯逻辑放 `src/lib`，纯 UI 放 `src/components`，页面只做组合与交互。
- **不要新增依赖**（尤其 UI/图表/路由/请求库）；确需新增先在需求里说明理由。
- 课程数据只来自 `data/courses.json`，**绝不硬编码**知识点/模块/视频/科目名；一律通过 `getSubject()` / `SUBJECT_VIEWS` / `SUBJECT_SUMMARIES` / `ALL_*` 读取，支持科目/老师切换的页面要用 `settings.activeCourses[subjectId]`。
- 运行时**不请求任何 B站 接口**；抓数据只允许在 `scripts/fetch-*.mjs`。
- B站 分P换算只允许走 `play-links.ts`，不要在新代码里手写 `p - 1` 或 `?page=`。
- 中文文案保持简洁口语；不写「提分/保过/官方/最强」等承诺。
- 现有 3 个 tab 的交互约定（卡片主体跳转 / 右上角圆圈打勾 / 长按菜单）不要破坏；科目切换是一级切换、老师切换是二级切换。

## 8. 数据相关流程

**加一位老师（同一科目多一套课程）**
1. 在 `data/courses.json` 对应科目 `courses[]` 追加 `CourseInfo`（id 全局唯一，`up` 填写，`systemCourse.modules` 完整，`topics` 可为空）。
2. 跑 `pnpm verify:data`；需要精确计数时在 `scripts/verify-data.mjs` 的期望表里补该课程。
3. UI 无需改代码：该科目 `courses.length > 1` 时 `CourseSwitches` 自动出现老师切换，`activeCourses` 自动记住选择。

**加一个新科目**
1. `data/courses.json` `subjects[]` 追加科目（至少 1 套课程，`version: 4` 不变）；`CourseSwitches` 读取 `SUBJECTS` 自动渲染。
2. `scripts/verify-data.mjs` 的 `SUBJECT_EXPECTATIONS` / `CHINESE_EXPECTATION` 补校验。
3. 存储 key 用 `${subjectId}:…` 前缀；如果该科目是独立 BV，用 `${subjectId}:s:${bvid}`，不要复用 `math:s:{p}`。
4. 数据由抓取脚本产出时，遵循「只写入自己的科目，保留其他科目原样」（参考 `fetch-data.mjs` / `fetch-physics.mjs` 的 `extras` 处理）。

**刷新语文数据（目前需手动合并）**
1. `pnpm fetch:chinese`（写 `data/chinese-raw.json`，失败会记录 errors 并非 0 退出，重跑即可）
2. `pnpm build:chinese`（条数与规则不符会直接报错并列出标题，**不会悄悄丢数据**）
3. `pnpm verify:chinese` 全过（会提示「叁月·记叙文故事写法」只有 2 条，这是 B站 原合集如此，不是丢数据）
4. 把 `data/chinese-subject.json` 合并进 `data/courses.json` 的 chinese 科目（替换整个 chinese 对象），更新 `generatedAt`
5. `pnpm verify:data` + `pnpm build`，提交后 Pages 自动部署

**刷新数学 / 物理**：`pnpm fetch:data` / `pnpm fetch:physics`，脚本会保留其他科目原样并同时写 `public/data/`；跑 `pnpm verify:data`。

## 9. 加一个新功能的标准流程（7 步）

1. **写需求**：复制 `docs/需求模板.md`，把「想要什么 / 为什么 / 具体交互 / 验收标准」写清楚。
2. **拉最新代码**：`git pull origin main`；新环境先 `git clone`。
3. **让 AI 先出方案**：新会话把 `docs/AI-改功能提示词模板.md` + 需求发给它，要求「先读 AGENTS.md / README / 相关源码，先给改动方案，不要直接写代码」。
4. **小步实现**：只改必要文件；保持现有接口与行为；涉及数据结构先改 `types.ts` 并保持向后兼容（尤其 localStorage key / 旧覆盖数据）。
5. **本地验证**：`pnpm check`；跳转改动加 `pnpm verify:jump`；UI 改动再 `pnpm preview` + `pnpm verify:ui`；必要时 `pnpm screenshot` 检查 480px 布局/暗色。
6. **验收**：对照需求逐条自查；确认无 console 报错、无横向滚动、tabbar 不被安全区遮挡。
7. **发布**：`git add -A && git commit -m "feat: ..." && git push`（线上自动部署）；**只要影响 App 功能，重新 `pnpm build:apk`** 并安装验证；数据改动用对应脚本并跑 `pnpm verify:data`。

> 建议：**一个功能 = 一个新会话/一个新分支**，不要把所有功能堆在同一个长对话里。

## 10. 常见坑（都踩过）

- **B站 App 深链分P是 0 基**：网页 `?p=` 1 基、深链 `?page=` 0 基，两者不能共用同一个 page 值；v4 之前就是因为直接传 `p` 导致「跳到 B站 但集数多一集」。换算只在 `play-links.ts` 一处，改完必须 `pnpm verify:jump` + 真机验收。
- **本机构建 PWA 会失败**：proot 环境 workbox 写 SW 报错，用 `VITE_DISABLE_PWA=1 pnpm build`（仅本地；线上/CI 不要设）。此时 `verify:ui` 用 `SKIP_PWA=1` 跳过 5 项 PWA 检查（本机 100 项全过）。含 SW 的标准 `pnpm build` 只能靠 CI / Windows 机器验证。
- **`pnpm verify:jump` 直接 import `.ts`**：只有 Node ≥22.18 才会真正执行 7 项断言；CI 的 Node 20 上会自动跳过并以 exit 0 结束（`pnpm check` / CI 不会因此失败），本机满足 Node ≥22.18 时正常跑。
- **旧 v3 在线更新数据会被清掉**：`yishu-review:courses:v3` 与 v4 结构不兼容，App 会自动删除并回退内置 v4；升级后要重新「检查内容更新」。
- **语文数据刷新没有接入定时工作流**：`refresh-data.yml` 目前只刷数学+物理；语文本地抓取后要手动合并进 `courses.json`。
- **数学/物理/语文 key 不要混**：数学是 `${subjectId}:s:${p}`，物理/语文是 `${subjectId}:s:${bvid}`；改 key 规则必须继续兼容旧 `s:` / `t:`（迁移在 `normalizeState`）。
- **独立 BV 不要加 page**：物理知识点、语文知识点、所有专题视频都不带分P。
- PowerShell 5.1 读无 BOM 的 `.ps1` 中文会乱码/解析失败 → 脚本内容用 ASCII，或存 UTF-8 with BOM。
- `pnpm` 与 `npm` 不要混用；仓库带 `pnpm-lock.yaml`，CI 用 pnpm 9。某些环境 `npm.ps1` 被执行策略拦截 → 用 `npm.cmd`。
- GitHub Pages 部署是**子路径**：必须 `VITE_BASE=/仓库名/`（`deploy-pages.yml` 已处理）；本地构建默认根路径。
- `raw.githubusercontent.com` 在国内常不可达 → 默认内容更新源用 GitHub Pages 地址。
- APK 深链：`canOpenUrl` 只能传包名；Android 11+ 需要 `AndroidManifest.xml` 的 `<queries>`（已配 tv.danmaku.bili / HD / 国际版 + bilibili scheme）。
- PWA 的 SW 注册改成手写（不 import `virtual:pwa-register`），避免 CI 缺 `workbox-window` 时构建失败。
- 版本号要同步 4 处：`package.json`、`src/config.ts`（`APP_VERSION`）、`android/app/build.gradle`（versionCode/versionName）；App 显示名改 `APP_NAME` 后还要同步 `index.html`、`capacitor.config.ts`（appName）、`android/.../values/strings.xml`、`vite.config.ts` 的 PWA manifest。
- `public/data/`、`android/build/`、`screenshots/`、`.tools/`、`*.apk` 都是生成物，已 gitignore，不要提交。
- 图标由 `scripts/generate-icons.py` 生成（`GLYPHS = 高中`，含 Windows / Linux / Android 字体候选），产出 PWA 图标 + Android mipmaps；改字形后要重新生成两处图标，不要手改 png。

## 11. 验收清单（提交/交付前自查）

- [ ] `pnpm check` 通过（copy-data + tsc + verify:data + verify:jump + verify:chinese + build；受限环境 `VITE_DISABLE_PWA=1 pnpm check`）
- [ ] `pnpm verify:data` 153 项全过：数学 24 模块 / 194 知识点 / 7 专题 / 323 视频；物理 36 / 444 / 2 / 89；语文 moli 5/44/0/0 + sanyue 11/191/1/28（seasonId 8079367）
- [ ] `pnpm verify:chinese` 全过（唯一的提示是「叁月·记叙文故事写法」合集只有 2 条，B站 原合集如此）
- [ ] `pnpm verify:jump` 7 项全过（网页 `?p=` 1 基、深链 `?page=` 0 基、intent 兜底 1 基、无分P不带 page；Node ≥22.18 才真正执行）
- [ ] 数学卡片深链 page = p-1；物理/语文/专题卡片不带 page
- [ ] 旧 `s:` / `t:` 进度迁移为 `math:` 后不丢；`activeCourses` 缺省回退第一套课
- [ ] 数学 / 物理 / 语文三科目切换正常，互不污染；切到语文出现老师切换（茉莉 / 叁月），切老师后标题、模块数、总进度、专题 tab 全部正确，刷新后选择仍记住
- [ ] 课程页不显示总进度卡；知识体系页总进度按当前科目+老师
- [ ] 从 B站 切回弹「看完了？」浮条，打勾后卡片/模块/科目/日历四处同步
- [ ] 刷新/重开数据不丢；导出/导入/重置正常；旧 v3 覆盖数据被清并回退内置
- [ ] 480px 无横向滚动、tabbar 安全区正常、暗色正常
- [ ] 平板 1024×768：左侧导航栏、课程卡片 3 列；1280×800：4 列
- [ ] UI 改动：`pnpm verify:ui` 全过（100+ 项，本机 `SKIP_PWA=1` 时 100 项全过、跳过 5 项 PWA；完整构建预计 105 项）
- [ ] 真机 DEEP_PAGE_OFFSET 校准记录写入 `docs/v4-语文与跳转说明.md`
- [ ] APK：`pnpm build:apk` 产出 `yishu-review-4.0.2.apk`（versionCode 10，release + R8 + 资源裁剪，debug 签名）并覆盖安装验证
- [ ] README / 版本号 / 验收记录同步更新

## 12. 发布与版本

- 版本号：**4.0.2**（`package.json`、`src/config.ts` 的 `APP_VERSION`、`android/app/build.gradle` 的 `versionCode 10` / `versionName "4.0.2"` 保持一致）。
- 线上：push `main` 自动部署 Pages（约 1–2 分钟）。注意 `refresh-data.yml` 用 `GITHUB_TOKEN` 自动提交的数据不会触发 `deploy-pages.yml`，下次人工 push 才会把最新数据带上线。
- APK：`pnpm build:apk` → 根目录 `yishu-review-4.0.2.apk`（release 构建：R8 + shrinkResources + 仅 zh/en 资源 + 剔除 PWA 专用资源；仍用 debug 证书签名，可与旧版覆盖安装、进度保留；脚本会打印 SHA256）。**改过 App 功能或版本号就要重新打包**，并把 APK + `.sha256` 附到对应 tag 的 GitHub Release。
- 数据：`pnpm fetch:data` 更新数学、`pnpm fetch:physics` 更新物理（都会写 `data/courses.json` 和 `public/data/`）；语文按第 8 节手动流程；`refresh-data.yml` 每周自动刷数学+物理。
- 自检：`pnpm check` 已含 `verify:data` + `verify:jump` + `verify:chinese`；UI 改动另跑 `pnpm verify:ui`（本机配合 `SKIP_PWA=1`，100 项全过）。
- 提交信息用 `feat/fix/docs/chore/refactor` 前缀，一条 commit 一件事。

## 13. 已知遗留（v4 发布前确认）

1. **真机 DEEP_PAGE_OFFSET 已校准（2026-12-11）**：小米 Xiaomi 2410CRP4CC / Android 17 上实测 B站 App 分P 为 **0 基**（`page=0`=第 1 个分P、`page=3`=第 4 个、`page=5`=第 6 个），`DEEP_PAGE_OFFSET = -1` 正确；修好的构建点集合/函数/语文三处均对准。记录见 `docs/v4-语文与跳转说明.md`。换 B站 版本/机型后仍可能变，重测方法见该文档。
2. **APK 4.0.2 已打包**（`yishu-review-4.0.2.apk`，约 1.0 MB，versionCode 10，debug 签名可覆盖安装）；真机覆盖安装、启动与 B站 跳转仍需在手机上确认（R8 已保留 `com.getcapacitor.**` / `com.capacitorjs.plugins.**`）。
3. **自动刷数据不会触发 Pages 部署**：`refresh-data.yml` 用 `GITHUB_TOKEN` 提交的数据更新不会触发 `deploy-pages.yml`（GitHub 限制），线上数据要等下一次人工 push；v4.0.2 已 push 并部署，线上为 12-21 数据。以后可在 refresh 工作流里显式触发部署或改用 PAT。
4. **语文数据刷新未接入 `refresh-data.yml`**：目前手动 fetch + build + 合并进 `courses.json`。
5. **数字需随数据刷新同步**：数学专题视频数会随 B站 合集更新（当前 323），`fetch:data` 后要同步 `scripts/verify-data.mjs` 的期望值（否则 verify 会报错）以及 README / 本文件的数字。
6. **含 Service Worker 的标准 PWA 构建本机无法验证**：proot 环境只能用 `VITE_DISABLE_PWA=1` 构建 + `SKIP_PWA=1` 跑 100 项验收；标准 `pnpm build` 与完整 105 项由 CI / Windows 机器负责。
