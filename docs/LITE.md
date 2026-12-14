# 新版与精简版的发布

| 地址 | 源码 | 发布范围 |
| --- | --- | --- |
| [新版](https://yqtfc.com/) | [yqtfc/yqt-fc-website](https://github.com/yqtfc/yqt-fc-website) | main 通过验证后上传到 OSS 根目录，构建产物不得包含 lite 目录 |
| [精简版](https://yqtfc.com/lite/) | [yqtfc/yqtfc.github.io](https://github.com/yqtfc/yqtfc.github.io) | VuePress 的 base 和 OSS 的目标目录都须为 /lite/ |

## 王队首次更新前

精简版仓库在 `20516f1` 时仍把文件上传到 OSS 根目录。**下一次推送前请先把补丁与工作流修改一起提交**，避免覆盖新版首页。精简版仓库的维护者可在本地仓库根目录应用[补丁](lite.patch)。先保存本地修改，再执行以下命令。

```sh
git apply --check /path/to/lite.patch
git apply /path/to/lite.patch
npm ci --ignore-scripts
npm run docs:build
git add .github/workflows/deploy.yml docs/.vuepress/config.js docs/.vuepress/styles/palette.styl docs/.vuepress/theme docs/README.md docs/en/README.md
git diff --cached
```

检查补丁后按正常流程提交到精简版 main。补丁保留默认 VuePress 导航和本地 Markdown 工作方式，修复子目录链接，添加返回新版的按钮，限制推送目标为 `oss://yiqiti-website/lite/`，取消 PR 发布。

过渡期间，球队 fork 的 [deploy-oss](https://github.com/yqtfc/yqt-fc-website/actions/workflows/deploy-oss.yml) 可在 main 手动选择 lite，用已核对的精简版提交和同一份补丁单独发布。精简版源码变化后会停止。精简版仓库自行发布后可移除该临时入口。两个发布任务都使用非删除式上传。

## 建议的内容同步流程（尚未启用）

1. 王队仍在精简版仓库修改 Markdown 并推送。精简版发布成功后，通知新版仓库检查该提交。若不希望配置跨仓库凭据，可由新版定时读取公开仓库的最新成功发布记录。
2. 新版只读取指定提交中允许同步的 Markdown 和图片。按上次成功同步的提交比较，生成结构化内容并保留本站独立编辑的字段。[字段映射](../README.md#同步精简版的内容)列出具体约定。
3. 第一阶段自动更新同一个待审核 PR，附上原始差异、场次、人数和冲突项。比赛按日期、时间和对阵匹配，内部德比不计球队胜负。遇到重名、编号复用、成员消失、财务变化或无法解析的表格时，列出冲突并等待确认。
4. 在 PR 内跑内容校验、测试和构建。合并时一并更新来源提交，随后由 main 发布新版。重复通知同一提交不再产生变更，失败保留上次成功记录。

同步任务只需读取精简版、写入新版分支并创建 PR。OSS 密钥只交给发布任务，不把密钥放入 Markdown、同步脚本或 PR。上线验证要检查两边首页、精简版赛程直达、手机菜单和返回新版按钮。
