# 《慢慢》四阶段工程优化计划与阶段1验收

当前基于`feature/dual-mode-pc2`的`0.2.0`，整理前版本为`7429ecc06c8371741c1bc4efac2a481124d7ab4c`。每阶段汇报后等待用户确认，再进入下一阶段。

## 对原建议的修订

整体顺序合理，按以下补充边界执行：

1. 保留现有70项测试和0—10公里基线。后续确有需要时可增加回归，测试总数允许超过70，不为固定数量删除用例，也不重新生成基线掩盖差异。
2. 格式、目录移动和功能/性能修复分开提交。阶段1不运行ESLint自动修复，不删除未使用变量或初始化调用，不改规则来伪装“零警告”。既有未使用绑定以警告列出。
3. 阶段2停止追踪`dist/`时同步更新`AGENTS.md`和交付说明，CI继续构建并保留可下载构建产物。除安装、测试、构建外，CI应使用阶段1的格式检查和静态检查命令。运行环境与本轮验证的Node.js 24对齐。
4. 阶段3先整理模块职责与依赖，再逐组移动。除了`import`，必须检查`new URL(..., import.meta.url)`、CSS引用、GLB/音频/纹理路径及HTML入口，使用浏览器确认真实资源加载。目录调整不夹带控制器、场景或相机逻辑重写。
5. 阶段4区分区块拥有的资源和跨区块共享的植物/材质/纹理。前者退出时释放，后者按资源所有权或引用生命周期释放，不能对每个区块盲目调用全部`dispose()`。监测几何、纹理和帧时间在长程及重复切圈后是否趋稳；浏览器统计不是实体手机显存测量。
6. 实体iPhone方向权限与连续骑行必须记录真实设备、浏览器和执行过程。浏览器390×844预览、自动化模拟或地图跳转不能替代实体设备或连续20公里验收；依赖真实设备的项目如未执行，应明确标为待验收。

## 阶段1：已完成的修改

- 固定开发工具版本：Prettier 3.10.2、ESLint 10.16.0、`@eslint/js` 10.0.1、globals 17.15.0。运行依赖与已有依赖版本保持不变。
- 新增`.prettierrc`、`.prettierignore`、`eslint.config.js`，并增加`format`、`format:check`、`lint`脚本。使用`.gitattributes`固定这些文本文件的LF行尾，避免Windows自动换行使格式检查在另一台电脑上失败。
- 对`src/`和`tests/`的86个文件统一排版，包括81个JavaScript文件、4个CSS文件及1个基线JSON文件。大量连写语句恢复缩进和换行。
- 使用ESLint推荐规则，区分浏览器源码与Node.js测试的全局变量。允许原有降级处理的空`catch`，未使用绑定以警告保留，不进行ESLint自动修复。
- 禁用Prettier的嵌入语言重排，保留GLSL与HTML模板的原始内容。基线JSON仅有排版变化，未更改或重新生成任何采样值。
- 本阶段仍保留并重新构建被追踪的`dist/`。移除`dist/`、新增CI、移动目录和性能修复均未开始。

## 验证结果

| 检查 | 结果 |
| --- | --- |
| `npm run format:check` | 通过 |
| `npm run lint` | 通过；0错误、12个已有的未使用绑定警告 |
| `npm test` | 原70项全部通过 |
| `npm run build` | 成功；仍有原有包体积提示 |
| JavaScript语法树比较 | 81个文件与整理前一致，保留模板raw/cooked字符串、正则表达式、操作符和语句顺序 |
| 基线数据比较 | `tests/fixtures/v22-route.json`解析后的全部值与整理前一致 |
| 生产脚本比较 | 主脚本内容与整理前逐字节一致 |
| 生产样式比较 | 仅一处`var(--route-accent, #a69777)`的逗号后空格变化，不改变回退颜色 |

生成文件名随构建关联的CSS哈希变化，不表示增加了游戏行为。原0—10公里地形/控制器与双模式仍由原回归覆盖。

### 保留的12个静态警告

| 文件 | 原有未使用绑定 |
| --- | --- |
| `src/companions.js` | `elapsed` |
| `src/main.js` | `STORY_SISTER`、`createRabbit`、`canInviteCat`、`ROUTE_LENGTH` |
| `src/regional-scenery.js` | `index` |
| `src/river-chapter-scenery.js` | `heightAt` |
| `src/sister-rider.js` | `bell`，其初始化仍创建实际铃铛，不能当作无副作用代码直接删除 |
| `src/story-scenery.js` | `_`、`i` |
| `tests/road-vista.test.js` | `ROAD_VISTA` |
| `tests/wetland-natural.test.js` | `THREE` |

## 后续阶段状态

- 阶段2：待用户确认。处理`dist/`追踪与GitHub Actions，分别验证干净安装、静态检查、原测试与构建。
- 阶段3：未开始。先提交目录映射与资源路径核对结果，再作纯移动与引用调整。
- 阶段4：未开始。按资源所有权排查卸载，进行连续路线与循环测量，再独立提交有证据的修复，并保留实体设备待验收项。

工具配置参考：[ESLint配置文件](https://eslint.org/docs/latest/use/configure/configuration-files)、[Prettier选项](https://prettier.io/docs/options.html)。
