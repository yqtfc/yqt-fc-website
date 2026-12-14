# 一起踢 FC 官网

Astro + TypeScript + React 重构的球队官网。前台静态构建，后台采用 Sveltia CMS；报名只提供费用说明与联系入口。内容维护有两条等价路径：浏览器表单，或修改 Markdown 后提交 GitHub。

源码仓库：[yqtfc/yqt-fc-website](https://github.com/yqtfc/yqt-fc-website)。

新版在 [yqtfc.com](https://yqtfc.com/)，精简版在 [yqtfc.com/lite/](https://yqtfc.com/lite/)。新版日常维护直接提交到球队仓库。精简版的 Markdown 仍由[精简版仓库](https://github.com/yqtfc/yqtfc.github.io)维护。参见[两版发布与同步方案](docs/LITE.md)。

## 开始运行

使用 Node.js 24。

```sh
npm ci
npm run dev
```

默认前台 `http://127.0.0.1:4321/`，后台 `/admin/`，独立体验 `/admin/demo/`。终端显示的实际端口为准。

```sh
npm run verify    # 内容校验、业务测试、类型检查、静态构建
npm run preview   # 预览 dist/ 的完整网站
```

## 编辑哪些内容

| 内容 | 主要维护方式 | 源文件 |
| --- | --- | --- |
| 已完成训练、每周计划、取消/改期 | 后台表单或 Markdown | `src/content/seasons/*.md` |
| 比赛时间、赛果、视频与说明 | 后台表单或 Markdown | `src/content/matches/*.md` |
| 年度收支、分类明细与季度记录 | 后台表格或 Markdown | `src/content/finance/*.md` |
| 队员、号码、照片、展示顺序 | 后台表单或 Markdown | `src/content/players/*.md` |
| 页面介绍、正文、标题与合影 | 直接编辑 Markdown | `src/content/pages/*.md` |
| 训练营、费用、教练、榜单、全局设置 | 直接编辑配置 | `src/data/*.json` |

Markdown 顶部的 YAML frontmatter 存结构化字段，正文存叙述性说明。两种编辑方式共用一份源文件；没有另一套后台数据库。财报源金额单位为整数“分”，表单显示“元”；合计、年度收支与常规比赛胜负在保存及构建时计算。

2025 活动日历沿用历史 JSON 档案，71 场训练总数与 70 个可辨识训练日期分开保留。2026 实际次数暂未提供，继续标为待补充；每周计划不会自动变成已完成记录。

## 同步精简版的内容

精简版 main 成功发布后会通知新版 [deploy-oss](https://github.com/yqtfc/yqt-fc-website/actions/workflows/deploy-oss.yml)。新版按[来源提交](scripts/lite-source.txt)比对赛程、会员、团队资料和人物照片。只有映射内容变更才会校验、提交并发布新版。冲突处理和重试见[维护说明](docs/LITE.md)。

原站编号会复用。例如原站 221 现为李鑫明，本站使用 `221-lxm`，保留张振昌原档案 `221`。欧阳正和钟创伟在原站改为 218 和 223，本站沿用 217 和 222 及对应照片。

## 给维护者和队长

1. [后台使用、GitHub 登录与部署接入](docs/CMS.md)
2. [代码架构与阅读顺序](docs/ARCHITECTURE.md)
3. [内容字段、Markdown 与统计规则](docs/CONTENT-MODEL.md)
4. [本轮验证记录](docs/QA.md)

重点代码已有意图注释，页面和组件已格式化。优先读内容模型，再读页面及 React 交互组件；CMS 的配置、控件、预览与校验分开维护。

## 发布与当前边界

- `deploy.yml` 负责检查与打包。球队仓库的 `deploy-oss.yml` 在 main 站点文件推送后验证并发布新版到阿里云 OSS 根目录，PR 只跑检查。
- 精简版由自己的仓库发布到 /lite/。新版工作流不会向该目录上传。
- 在线后台使用各自的 GitHub 账号。仓库已建立，OAuth 授权入口仍待配置；维护账号需该仓库 Write 权限。真实登录、共享草稿、历史和发布仍需接入联调。
- `/admin/demo/` 只修改浏览器中的独立副本，用于体验表单与预览；不产生真实 GitHub 草稿或提交历史。

复制 `.env.example` 为 `.env` 可填公开配置，详见 CMS 文档。所有 `PUBLIC_` 变量都会进入静态产物，不能放 Client Secret 或访问令牌。

## 资源与维护约定

人物照片始终完整显示，不裁掉队员；缺图显示文字占位。既有大图由 Astro 优化，新上传照片保留原始比例，建议上传前适当压缩。Logo 网站版在 `public/brand/`；精修母版在 `brand/master/`，印刷说明在 `brand/print/README.txt`。标志生成 Python 工具不是网站运行依赖。

`public/admin/` 是构建自动生成的 CMS、配置及体验数据，勿手改或提交。`node_modules/`、`dist/`、`tmp/`、`review/`、`release/` 和 `.env` 也不提交。提交 `package-lock.json`，确保两位维护者与 CI 使用同一依赖版本。
