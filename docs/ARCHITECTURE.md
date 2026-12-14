# 一起踢网站：开发导读

这份文档面向第一次阅读项目的开发者。先读数据流，再沿页面映射找到源码。具体字段和历史资料口径见 [CONTENT-MODEL.md](./CONTENT-MODEL.md)，后台登录与发布接入见 `docs/CMS.md`。

本文对应 2026-11-03 的最终范围：**后台只维护训练日历、比赛、财务和球员四类高频内容；页面文案直接编辑 Markdown，低频配置直接编辑 JSON。** GitHub 仓库为 [yqtfc/yqt-fc-website](https://github.com/yqtfc/yqt-fc-website)，官网通过 [OSS 工作流](LITE.md) 发布，后台登录与双人协作另行联调。

## 1. 项目边界

当前 `site/` 是新站独立项目根目录，新仓库应把这里的内容作为仓库根目录。上一级 `docs/` 是旧站资料，新站运行不依赖它；当前 `site/docs/` 才是新站开发文档。

前台负责球队介绍、训练与比赛、费用说明、财务公开和联系引导。报名由队长微信沟通，没有在线付款或球员账号系统。

主要技术选型可从 [package.json](../package.json) 和锁文件核对：

- Astro 按文件路由组织页面，在构建时输出静态 HTML。
- React 负责日历、报表筛选、赛程和队员搜索等浏览器交互。
- TypeScript 用于组件与业务逻辑，继承 Astro strict 配置。
- 内容以 Markdown frontmatter 加正文保存；共享配置和历史档案保留 JSON。
- 前台为 `output: 'static'`，生产访问不需要常驻 Node 进程。
- Sveltia CMS 固定为 0.257.0，独立于 Astro/React 前台；网站展示不依赖 CMS 登录服务。

## 2. 建议阅读顺序

1. [astro.config.mjs](../astro.config.mjs)：静态输出、React 集成、末尾斜杠和图片设置。
2. [Layout.astro](../src/layouts/Layout.astro)：共享外壳、导航、页脚、元信息、样式与基础交互。
3. [content.ts](../src/lib/content.ts)：在构建端读取四类 Markdown 条目、规范化、排序并形成页面模型。
4. [page-types.ts](../src/lib/page-types.ts) 与 [index.astro](../src/pages/index.astro)：页面 frontmatter 类型，以及正文如何进入固定版式。
5. [ActivityCalendar.tsx](../src/components/ActivityCalendar.tsx) 与 [training.ts](../src/lib/training.ts)：展示状态与日期业务的分工。
6. [FinanceExplorer.tsx](../src/components/FinanceExplorer.tsx)：整数金额、未知值与原始统计口径。
7. [cms/config.mjs](../cms/config.mjs)、[normalize.mjs](../cms/normalize.mjs)：四类表单和源码编辑共用的数据规则。
8. [cms/editor.js](../cms/editor.js)、[widgets.js](../cms/widgets.js)、[previews.js](../cms/previews.js)：编辑器启动、自定义控件和预览。
9. [verify-content.mjs](../scripts/verify-content.mjs)：内容提交前的完整性检查。

## 3. 两种编辑方式，共用一份内容

```mermaid
flowchart LR
  cms[后台四类表单] --> draft[GitHub 草稿分支]
  draft --> publish[发布到主分支]
  code[直接修改 Markdown / JSON] --> push[Git 提交与推送]
  publish --> source[仓库内容文件]
  push --> source
  source --> normalize[构建端规范化与计算]
  normalize --> astro[Astro 页面与 Markdown 正文]
  astro --> html[静态 HTML / CSS / 图片]
  astro --> props[React 岛的纯数据 props]
  props --> browser[浏览器交互]
  html --> browser
```

后台和源码编辑读取同一批 `.md` 文件，没有另一个 CMS 数据库。队长可以在编辑器中修改 Markdown、提交并推送；也可以在后台录入高频内容。两种方式最终都触发相同的校验与构建。

`src/lib/content.ts` 只在 Astro 构建端执行：

1. 用 `import.meta.glob` 加载四类 Markdown。
2. 读取 frontmatter 和 `rawContent()`，调用 `normalizeDocument` 校验并计算派生值。
3. 编译说明正文，生成兼容展示的 `note` 与 `noteHtml`。
4. 按日期、年份或排序号形成稳定列表，过滤隐藏球员。

这一步不会自动重写源文件。即使手写 Markdown 中的合计字段过时，前台也使用规范化后的派生结果；真实明细及说明才是要维护的来源。

Astro 页面将列表通过 props 传给 React 岛，如 `<FinanceExplorer reports={reports} client:load />`。React 组件可以 `import type` 引用模型，但不能把 `content.ts` 当作运行时数据模块导入，否则会把构建端 Markdown 读取与编译带进浏览器。

`src/content/pages/*.md` 则由页面直接导入 `frontmatter` 和 Astro 原生 `Content`。页面模板控制区块位置，frontmatter 保存标题、图片、列表等结构化信息，正文用于较长的说明段落。页面文案没有逐句后台表单。

## 4. 后台如何启动

`/admin/` 是工作台说明入口，`/admin/editor/` 是正式编辑器，`/admin/demo/` 是独立体验入口。对应路由位于 `src/pages/admin/`，使用 `cms/` 模板，不使用前台布局，避免脚本和样式互相影响。独立体验路径也避免了 CMS 路由更新时丢失查询参数的问题。

`npm run dev` 与 `npm run build` 的前置脚本运行 `scripts/prepare-cms.mjs`，生成连接配置，复制固定版本 CMS 浏览器包、自定义控件、预览与规范化模块，并准备公开内容的体验副本。`public/admin/` 已忽略提交，修改应落在 `cms/` 源文件，再重新生成。

| 模式 | 内容存储 | 能验证什么 |
| --- | --- | --- |
| 体验 `/admin/demo/` | 浏览器 OPFS 中的独立副本 | 表单、上传、校验、预览；不改源码，不支持远程草稿或提交历史 |
| 本地仓库 | 用户明确选择的本地 Git 项目目录 | 修改所选目录里的源码；仍需提交与部署 |
| GitHub | 配置的仓库与草稿分支 | 共享草稿、History 提交记录、发布；需仓库、OAuth 和双账号联调 |

OPFS 是浏览器按站点隔离的文件存储。换浏览器或清理站点数据后，体验修改不能作为可靠工作草稿恢复。体验模式采用简单保存，不模拟远程 editorial workflow。

正式 GitHub 工作流保留 `draft`、`pending_publish`，并允许直接发布。两个拥有仓库 Write 权限的账号均可发布，无必须由另一人审核的规则。保存草稿不会更新公开网站；发布后仍需 Actions 构建和部署成功。

History 面板用于查看提交。恢复旧内容通过 Git revert 或复制旧内容作为新修改，保留恢复记录；没有承诺原生一键恢复按钮。

自定义预览只渲染当前条目，使用 `cms/previews.js` 和 `preview.css`，不是整站 Astro 在浏览器中重新构建。最后的版式、导航和 Markdown 渲染仍应检查实际构建产物。

`cms/iframe-compat.js` 处理部分内嵌浏览器无法加载同源 blob 预览文档的情况，仅对仍停在空白页的 iframe 使用等价 `srcdoc`，不改第三方 bundle。日期控件同时监听原生 `input`，保证日期选择器显示值与批量生成使用的值一致。

## 5. 目录与责任

| 目录 / 文件 | 责任 | 修改提示 |
| --- | --- | --- |
| `src/pages/` | 路由与固定版式 | 新增页面同时定义内容位置 |
| `src/layouts/Layout.astro` | 导航、页脚、元信息、复制和进入动效 | 修改后检查全部页面和手机导航 |
| `src/components/` | 展示组件、React 岛 | 岛只接收纯数据，避免导入构建端内容读取器 |
| `src/lib/content.ts` | 构建端条目读取、规范化、排序与类型 | 不依赖文件顺序决定最近比赛 |
| `src/lib/page-types.ts` | 六个页面的 frontmatter 类型 | 新增字段需同步类型与模板消费者 |
| `src/lib/training.ts` | 日期、活动状态和逐年度常规计划 | 不推算实际出勤 |
| `src/content/{seasons,matches,finance,players}/` | 高频条目 Markdown | 后台与源码编辑共用 |
| `src/content/pages/` | 六页 Markdown 文案 | 直接编辑，未纳入后台 |
| `src/data/` | 低频 JSON 配置、2025 档案及生成的 Logo 路径 | 手工修改；`logo.json` 由母版生成 |
| `src/assets/` | 原有合影的 Astro 优化输入 | 构建生成多尺寸图片 |
| `public/media/` | 人物照片、原始财报和活动图 | 按原路径复制，后台上传也写这里 |
| `src/styles/` | 前台布局与品牌样式 | 注意分层 CSS 与后续覆盖规则 |
| `cms/config.mjs` | 四类 frontmatter 表单与发布配置 | 不重新加入低频逐句文案表单 |
| `cms/widgets.js` | 金额表格、训练记录和批量计划控件 | 输入的元转换为整数分 |
| `cms/normalize.mjs` | 保存、构建与检查共用的规则 | `normalizeDocument` 衔接 Markdown 正文 |
| `cms/previews.js`、`preview.css` | 当前条目的预览 | 与前台业务含义及完整构图一致 |
| `cms/editor.js` | 模式、控件注册、保存/发布钩子 | 不放 OAuth 私密凭据 |
| `scripts/prepare-cms.mjs` | 生成后台与体验种子 | dev/build 前自动执行 |
| `scripts/content-files.mjs` | 检查脚本的 Markdown 读取 | 不进入前台浏览器代码 |
| `public/admin/` | 自动生成的后台资源 | 不提交，不手工修改 |
| `brand/master/`、`brand/print/` | Logo 母版与印刷资源 | 不是日常内容输入 |
| `review/`、`release/` | 检查证据与构建快照 | 不是线上内容来源 |
| `dist/` | 构建产物 | 重新生成，部署其内部文件 |

## 6. 页面与内容位置

| 路由 | 页面文案 | 主要数据 / 组件 | Markdown 正文显示位置 |
| --- | --- | --- | --- |
| `/` | `pages/home.md` | 球员、比赛、训练统计；`ContentImage` | “球技有高低，热爱不分级”介绍区 |
| `/join/` | `pages/join.md` | 训练年度、`club`；`ActivityCalendar`、`Contact` | “从热身，到最后一脚”训练介绍 |
| `/schedule/` | `pages/schedule.md` | 比赛、`competition`、`links`；`ScheduleExplorer` | 底部训练点后的到场说明 |
| `/team/` | `pages/team.md` | 球员、教练、管理团队；`Roster` | 页首标题下的介绍 |
| `/finance/` | `pages/finance.md` | 财报、训练统计；`FinanceExplorer` | “数字背后，是一起的时间”年度回顾 |
| `/about/` | `pages/about.md` | 组织故事、招聘、`site`、`club` | 口号下、合影前的球队故事 |

上表的 `pages/` 均指 `src/content/pages/`。页首标题、照片、FAQ、招聘条目等保留在各文件 frontmatter，模板负责其具体呈现。`/404.html` 使用独立错误页；后台三个入口独立于前台导航。

`Arrow.astro`、`Pitch.astro` 是装饰矢量组件。`Logo.astro` 渲染 `src/data/logo.json` 的分层路径。`ContentImage.astro` 将三张既有合影映射到 Astro 优化资源，其他公开图片使用自然比例展示。

## 7. 不应在重构中改变的约定

- **计划与实际记录分开。** `recorded` 是已核实，`confirmed` 是已确认计划，`regular` 是按星期推导的候选日程；日期过去不等于实际举行。
- **未知与零分开。** `recordsComplete` 为真才按明细计数；否则保留已核实总数或未知。财报 `null` 代表未填写，`0` 才是明确为零。
- **日期按深圳日历理解。** 日期使用 `YYYY-MM-DD`，展示“今天”按 `Asia/Shanghai`；星期计算不依赖执行机器时区。
- **2025 档案单独保留。** 原图有 70 个训练日期，汇总为 71 场训练，不能互相覆盖。
- **财务两种口径独立。** 2025 季度收入/支出各比分项多 680 元，结余一致；保留原图与差异正文，不修造一致数字。
- **比赛有明确状态。** 历史缺失结果不等于 `0:0`；特殊内部对抗记录不自动判断胜负。榜单有独立来源范围，不能用部分比赛重算覆盖。
- **人物照片完整。** 前台与后台预览都采用自然比例或 `object-fit: contain`；姓名和说明放在照片外，不裁人以统一卡片高度。
- **交互可访问。** 保留真实按钮、键盘焦点、跳转正文入口与减少动效设置；复制微信失败时仍展示可手工复制的文字。

`ActivityCalendar` 的初始日期来自构建结果，挂载后更新上海日期，避免水合不一致并让旧构建正确排除过去的常规计划。跨年度、跨训练营切换时重置不适用的筛选条件。

`noteHtml` 是构建端由仓库 Markdown 编译的 HTML，React 只负责显示。不要把它改成未经处理的外部接口 HTML 输入；它与原始正文 `note` 的用途不同。

## 8. CSS 与品牌资产

`Layout.astro` 依次引入 `global.css`、`brand.css`、`experience.css`。`global.css` 使用 `@layer reset, base, components`，`experience.css` 有未分层的后续修正；普通优先级下，未分层规则高于已分层规则。排查图片尺寸时需要同时看最终覆盖样式。

Logo 的共享来源是 `brand/master/geometry.json`。`scripts/build-brand-master.py` 输出网页分层路径、`public/brand/*.svg` 与印刷 SVG；`scripts/export-brand-pdf.py` 输出印刷 PDF。V1 的 `trace-logo.py` 输出已隔离，不覆盖 V2。普通网站构建不需要这些 Python 工具。

前台导航、页脚、后台和 favicon 均使用完整队徽。`public/favicon.svg` 与完整彩色 SVG 一致，页面图标 URL 带版本号以更新旧缓存；生成脚本也遵守此规则。星星局部版本仅保留在品牌资源中，不作为网站队徽展示。

## 9. 本地开发与提交

从新仓库根目录执行；仍在旧目录外层时先进入 `site/`：

```sh
npm ci
npm run dev
```

使用 Node 24 或符合 `package.json` 的版本。完整检查为：

```sh
npm run verify
npm run preview
```

`verify` 依次检查内容、业务测试、Astro/TypeScript 和静态构建。它验证源码直改与后台编辑使用的同一份内容；不替代真实手机、微信浏览器或公网 HTTPS 检查。只需重新生成后台时执行 `npm run cms:prepare`。

静态部署上传 `dist/` 内部文件，根目录直接出现 `index.html`。GitHub Actions 按新仓库根目录组织；仓库和 OAuth 配置见 CMS 文档。公开的 `PUBLIC_CMS_*` 设置不能保存 OAuth client secret。

站内链接目前按域名根路径 `/` 组织。若使用 `账号.github.io/仓库名/` 子路径，需要同时处理 Astro `base`、手写链接、媒体和后台路径；自定义域名或账号根站点更直接。

## 10. 扩展时的改动范围

| 改动 | 同时检查 |
| --- | --- |
| 新增高频字段 | frontmatter、CMS 表单、规范化、类型、前台 props 消费与预览 |
| 修改页面正文 | 对应 `.md` 正文及实际模板位置 |
| 修改页面结构化字段 | frontmatter、`page-types.ts` 和 `.astro` 模板 |
| 新增年度 / 训练营 | 年度记录、训练营引用、筛选、常规计划与统计口径 |
| 新增比赛 | 稳定 ID、状态、主客身份、同日多场与排序 |
| 新增财报 | 原图路径、收支明细、季度口径、差异正文 |
| 更换照片 | 引用路径、说明、完整构图与手机显示 |

后台保持四个高频栏目。新的低频介绍内容优先用 Markdown 或已有 JSON 配置表达；不要为每一句文案增建表单和维护链路。
