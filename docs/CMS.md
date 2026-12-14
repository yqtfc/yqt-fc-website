# 内容后台与 Markdown 协作

后台只管理训练日历、比赛赛程、财务公开、球队成员四类高频条目。页面介绍直接在 `src/content/pages/*.md` 改，训练营/费用/联系方式等低频配置在 `src/data/*.json` 改。源码定位见 [内容模型](CONTENT-MODEL.md)。

## 两种编辑方式

### 浏览器表单

打开 `/admin/`，进入编辑器，用各自 GitHub 账号登录。只需填写关键识别信息：训练/财务的年份、比赛日期与对手、队员姓名。后台新增条目自动生成固定编号，照片、时间、场地、备注和季度资料可稍后补充。

选择条目后左边填表，右边看内容预览；预览关注当前条目，不等同于整站部署预览。

- **训练**：先填年份，再补真实完成记录和核实截止日；未来安排放“已确认计划”，可按日期范围批量生成每周计划。同日同营重复计划会去重。表单下拉选择训练营；源码中的训练营编号对应 `club.json`，目前是 `xili` / `bantian`。
- **财务**：表单金额单位是元，支持两位小数；空白与零含义不同。表格自动合计，负数表示年度支出超过收入。分类与季度来源不一致时保留差异说明。
- **比赛**：选择计划、完成、取消或历史待补录；完成后填主客比分。内部对抗或特殊比分启用“仅保留原记录”，不猜测胜负。
- **队员**：照片、号码、排序、首页推荐和可见状态。退出展示可关“在网站展示”，保留历史资料。

保存草稿后可以继续修改，确认后发布。你和队长都可发布，没有强制另一人审批。GitHub 模式的草稿存独立分支/PR，不直接改公开站点；发布合并到 main 后，构建成功并部署才会更新页面。工作流已配置，但真实账号联调要等新仓库与 OAuth 就位。

### Markdown + Git

先 `git pull --rebase`，再改同一条 `.md`。顶部 `---` 内是 YAML 数据，下面是正文；日期及带前导零的编号建议加引号。源码编辑时保留文件名和固定 id/年份，新增记录时复制同类文件再改编号；后台新增会自动生成编号。无需手写 HTML。

```md
---
id: "2026-12-05-friendly"
date: "2026-12-05"
time: "20:00"
competition: 友谊赛
home: 一起踢 FC
away: 对手名称
ourSide: home
venue: 场地待确认
status: planned
recordOnly: false
score: null
videos: []
---

这里写比赛说明。可使用 **强调**、列表和链接。
```

这是格式示例，不是已确认的真实赛程。队员文件以 frontmatter 字段为主，无正文；日历、财报和比赛正文会显示在前台对应说明区域。页面文案的正文放置位置见 [内容模型](CONTENT-MODEL.md)。

```sh
npm run verify
git add src/content public/media
git commit -m "更新训练记录与比赛安排"
git push
```

若要保留未发布状态，推到自己的内容分支并开 PR；直接推 main 是正式内容变更，不会自动进入 CMS 草稿箱。CMS 的草稿分支和自建 PR 都可在 GitHub 审阅，但自建 PR 不保证出现在 CMS 草稿栏目。同一条目已有后台草稿时，先沟通后编辑，避免发布覆盖另一人的工作。

构建与后台保存共用 `cms/normalize.mjs`：财务合计、季度结余、普通比分胜负、完整训练记录计数会重新计算。手改明细不用同步维护这些派生数字。`npm run validate:content` 检查日期、字段、训练营引用及图片路径；CI 出错不会部署新版本。

## 草稿、历史与恢复

编辑器“历史”显示修改作者、时间和 GitHub 提交链接。完整变更也能在 GitHub 文件 History 中查看。当前没有自制一键回滚按钮，也不宣称 Sveltia 原生提供一键恢复。

恢复单个文件时，先保存当前工作，再从历史提交取回文件，作为一次新提交发布：

```sh
git restore --source=<提交编号> -- src/content/matches/<记录编号>.md
npm run verify
git add src/content/matches/<记录编号>.md
git commit -m "恢复某次比赛记录"
git push
```

恢复整次变更可用 `git revert <提交编号>`。照片需要同时恢复相关媒体文件。不要使用强制推送抹掉共享历史。

## 三种模式

| 入口/方式 | 写入位置 | 草稿与历史 |
| --- | --- | --- |
| `/admin/demo/` | 当前浏览器独立 OPFS 副本 | 仅表单体验；无远程草稿/提交历史 |
| `/admin/editor/` 选择本地仓库 | 本机已初始化 Git 的项目目录 | 修改实际文件；用 Git 手动提交和发布 |
| `/admin/editor/` GitHub 登录 | 配置的 GitHub 仓库 | 共享草稿、Git 历史和发布流程 |

本地文件访问建议用 Chrome/Edge。体验模式不会改变源码或线上内容；刷新后保留浏览器副本。若以后源数据有大迁移，可在体验模式的设置中重置其测试数据。手机可查看，录入财务和批量计划建议使用电脑。

## 接入新 GitHub 仓库

1. 新仓库根目录放本项目内容，包含隐藏目录 `.github/`。先提交源码，不提交 `dist/` 和 `public/admin/`。
2. 将你和队长加入该仓库，赋予 Write。用户身份和权限都由 GitHub 管理。
3. 为“使用 GitHub 登录”准备 OAuth 回调服务；静态 Pages 自己不能保管 OAuth 密钥。推荐部署官方 [Sveltia CMS Authenticator](https://github.com/sveltia/sveltia-cms-auth)，不维护自制密码系统。
4. 按该项目说明创建 GitHub OAuth App，回调地址为授权服务的 `/callback`；在授权服务端填写 `GITHUB_CLIENT_ID` 和加密的 `GITHUB_CLIENT_SECRET`，`ALLOWED_DOMAINS` 限定实际后台域名。密钥不放本仓库或浏览器。
5. 在 Actions 的 **Variables** 中填写 `PUBLIC_CMS_AUTH_URL`（授权服务根 URL）和 `PUBLIC_SITE_URL`（网站根 URL）。工作流会从 `github.repository` 自动填仓库，分支默认 main。本地部署使用 `.env` 的 `PUBLIC_CMS_REPO=所有者/仓库名` 等同名变量。
6. 重新构建和部署后，两人分别登录，依次核对：保存草稿→另一人可见→发布→Actions 成功→前台更新→历史可查。此验收尚未执行，需新仓库和实际账号。

网站域名与授权服务域名可以不同。可将前台放宝塔，也可放 GitHub Pages；GitHub 身份登录不绑定前台托管服务。不要把 OAuth Client Secret 当作 `PUBLIC_CMS_AUTH_URL` 填入。

## 官网部署

生产站使用 [yqtfc/yqt-fc-website](https://github.com/yqtfc/yqt-fc-website) 的 `deploy-oss.yml` 发布。直接推送到 main 或合并 PR 后会更新线上新版。精简版单独发布到 `/lite/`，详见[两版发布与同步方案](LITE.md)。

### 其他部署选项

默认 `.github/workflows/deploy.yml` 只检查并上传 `website-dist` 产物；可下载产物覆盖宝塔站点目录。没有配置自动 SSH 上传，不会自动触碰现有服务器。

启用 GitHub Pages 时，在仓库 Settings → Pages 选 GitHub Actions，配置自定义域名或使用根站点，再将 Actions Variable `DEPLOY_PAGES` 设为 `true`。此版导航与后台资源使用 `/` 根路径，普通 `https://用户名.github.io/仓库名/` 子路径需另外适配，不能仅改 site URL。主分支名称若更换，需同步工作流触发分支、条件与 CMS 分支。

草稿 PR 只跑检查，不发布正式站；默认尚无每个 PR 的整站在线预览域名。右侧内容预览已实现。确认最终托管平台后再配置整站草稿预览。
