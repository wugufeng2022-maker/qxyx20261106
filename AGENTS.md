# 慢慢 · 二号电脑开发约定

## 当前来源与工作区
- 本仓库来自已运行的 Sites 第22版，基线提交 `5ffa89306dc16253fac95bb0800616e42ef73fa1`。
- 当前本地增量版本 `0.2.0`，分支 `feature/dual-mode-pc2`。线上仍是原第22版。
- 实际源码目录：`G:\2号111111\2026-12-01\agents-md-10\outputs\manman-site\.sites-checkout`。
- 本机为二号电脑。改代码、安装依赖、测试、预览都在本机执行，使用本机网络。

## 修改前必读
1. `docs/DUAL_MODE.md`：当前架构、验收情况、仍需美术打磨的地方。
2. `src/main.js`、`src/route.js`、`src/rider.js` 和准备修改的模块。
3. 保留0–10公里画面、手感与交互，不从空白项目重建。

## 边界
- `updateRide` 是原控制器；新增模式通过配置接入，不重写控制器。
- 0–10公里地形与物理基线在 `tests/fixtures/v22-route.json`，不得为了让测试通过重新生成基线。
- 普通骑手、麦田同行、植物风动和原有动物交互应保留。散心模式不触发剧情。
- 模式相关逻辑优先放在独立模块，避免继续把叙事细节堆入主循环。
- 本次只开发本地版；发布网站需有用户明确发布请求。
- 不展示、复制或提交凭据。

## 常用命令
- `npm ci --no-audit --no-fund`
- `npm test`
- `npm run format:check` / `npm run format`：检查/统一源码与测试排版，不手工整理GLSL或HTML模板字符串内容。
- `npm run lint`：静态检查。阶段1保留12个原有未使用绑定的警告，不在纯格式化提交里删除变量或其初始化调用。
- `npm run build`
- `npm run dev -- --port 5188 --strictPort`

`dist/` 是本地生成且被Git忽略的构建产物，不再追踪或提交，也不要使用`git add -f dist`恢复追踪。更新源码后仍需执行`npm run build`验证；原始模型、音频和纹理继续保存在受追踪的`assets/`中。

每次push和PR由`.github/workflows/ci.yml`在Node.js 24下执行干净安装、格式检查、静态检查、测试和构建。成功后保存`manman-dist-<commit>`构建包14天，可从对应Actions运行页下载；这不是自动发布网站。依赖版本更新需同步维护`package-lock.json`。

返回主菜单会重载页面，彻底清理本次GPU场景、音频上下文及事件状态；本机旅途记录和声音偏好继续保留。
