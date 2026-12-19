# 官网内容同步

在[精简版仓库](https://github.com/yqtfc/yqtfc.github.io)先同步 main，再正常编辑 Markdown、提交并推送。发布由 GitHub Actions 完成，无定时检查。此前的 lite.patch 已合入精简版，无需再应用。

1. [精简版 deploy](https://github.com/yqtfc/yqtfc.github.io/actions/workflows/deploy.yml) 构建、验证导航并仅上传到 OSS 的 lite/ 目录。只有本仓库 main 推送且发布成功才运行 notify-main。PR 只验证。
2. 独立任务将该次提交的完整 SHA 发给[新版 deploy-oss](https://github.com/yqtfc/yqt-fc-website/actions/workflows/deploy-oss.yml)。通知成功只表示 GitHub 已接收请求，发布结果看新版记录。
3. 新版读取精简版公开 main 历史，检查通知是否仍为分支最新提交。与 scripts/lite-source.txt 记录的来源比较，保留新版独立字段。没有映射变更时不提交、不上传。
4. 有变化时先执行 npm run verify，打包后用新版自己的 GITHUB_TOKEN 将已验证的内容与来源提交一起写入 main。发布任务上传同一份构建产物到 OSS 根目录，检查产物不含 lite/。不删除 OSS 对象，不操作 CDN。

## 同步范围

| 精简版资料 | 新版处理 |
| --- | --- |
| docs/schedule.md | 比赛按日期、时间和全部参赛队匹配，补录结果时保留编号和独立视频。德比只记录比分。新版赛程更新日期使用该文件最后一次提交的北京时间。同步首个积分榜和队内射手榜。 |
| docs/members.md | 按姓名匹配，沿用独立 ID 和首页推荐。更新英文名、号码、照片、个人主页和名单顺序。 |
| docs/manage-team.md | 教练、管理团队、理事和历任教练。保留新版已有的介绍措辞，支持增补履历。 |
| 以上资料引用的人物照片 | 读取 docs/images/members 和 docs/images/coachs 下的 JPG、PNG、WebP，最大 10 MiB。 |

新版独立文案、训练计划、财务等未映射内容仍单独维护。财务文件变化会提示核对。多人复用编号、人员消失、已完赛或有独立资料的比赛被移除或改期、换季、同字段冲突及表格无法识别时先人工确认。处理冲突可在本地干净副本执行以下命令复现，脚本会写入当前工作目录。

```sh
node scripts/sync-lite.mjs ../yqtfc.github.io "$(git -C ../yqtfc.github.io rev-parse HEAD)"
git status --short
npm run verify
```

## 赛程编辑

- 可保留原来的表格，也可调整列序或将时间单列。日期可以写成 `12-26 (周六) 20:30` 或 `2026年12月26日 20:30`。请保留年份、赛季和更新时间。精简版手填日期仍用于判断旧的“未开始”是否待补录。
- 可用“待定”“未开始”“延期”“取消 ❎”“已取消”等状态。正常比分可用 `3:1`、`3 - 1` 或 `３：１`，比分后可保留说明和视频链接。
- 多队计划用 `A vs B vs C`，至少有一支一起踢球队。多队完赛后请按实际对阵拆成多行再写比分。同日不同对阵可以分别记录，月历会列出当天所有比赛。
- 改期、更换对手或撤下计划时，只归档新版未改动、没有赛果、视频或独立说明的原记录。原文保存在 `archive/lite-matches/<精简版提交号>/`。有比赛资料的记录受到保护。
- 无法确认的赛程行会在 Actions 报错中标明行号。核对表头和该行内容后再提交。重复通知相同提交不会创建重复比赛。

## 重试

- 通知未送达时检查精简版仓库的 YQT_SYNC_TOKEN。令牌仅授权新版仓库 Actions 读写，到期前在精简版 Actions Secrets 中更新。仅重跑最新发布失败的通知任务即可。
- 新版同步未提交时，修正精简版格式后重新推送，或在新版 main 手动运行 deploy-oss，lite_sha 填最近一次已发布且仍在精简版 main 顶端的完整 SHA。旧通知不回滚资料。
- 确需手动解决的变更，应比对来源提交到精简版最新提交的全部差异，核对新版内容，通过验证后同时提交调整和 scripts/lite-source.txt。不要只移动来源指针。
- 新版已提交但上传失败时，重新运行失败的发布任务，或在新版 main 运行 deploy-oss 并留空 lite_sha 以重新构建发布当前新版。来源提交表示内容已经写入 Git，不代表 OSS 上传成功。
