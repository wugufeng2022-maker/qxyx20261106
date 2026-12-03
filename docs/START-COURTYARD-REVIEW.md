# 起点小院与小兔初遇验收

2026-11-05，R01。已完成实现、一次视觉修正、独立只读审查及实际操作验收。云端状态见CLOUD-PUBLISH.md。

## 范围与结果

用户确认的路线方案已保存NATURAL-WORLD-ROUTE-PLAN.md，并拆为NATURAL-WORLD-STEPS.md的R01–R14。R01是本轮完整可验收交付，其余为后续步骤，未声称整条新路线已实施。

唯一小兔由1490m移到60m；新增一栋小屋、开放庭院、矮篱、长椅、盆栽和照料点。小兔沿原有限两跳打招呼，点击后自愿停车交谈，可选前篮或后座，也能直接经过。原1490m不再生成第二只兔子或重复兔邀请；既有村口猫、画家与四季的布局留到各自步骤调整。

起点参数、占地与避让集中在src/start-courtyard.js。地图、预览、HUD及兔记忆显示名同步，ROUTE_EVENTS按里程排序。保留rabbit存档键与原有记忆。手部资产、声音偏好及骑行控制未改。

## 基线与检查

恢复副本：backups/start-courtyard-20261105/{src,tests,index.html,package.json,package-lock.json}。新增代码和材质来源、地形接触及预算见START-COURTYARD-SOURCES.md。

运行文件：src/start-courtyard.js、rabbit-event.js、scenery.js、scenic-rhythm.js、itinerary.js、dev-preview.js、journey.js、main.js。新增tests/start-courtyard.test.js并更新相关动物、预览、地图避让、倾斜和旅程组合fixture，未批量替换无关1490m地图与四季测试点。

完整152项测试通过；第一轮修正后相关7项和构建通过；独立审查再次运行完整152项及生产构建通过。只保留既有大bundle提示。逻辑覆盖从0出发发现、快速略过不拦停、前后座与暂停、旧村口不再邀请、存档记忆、平台双跳/脚接触、院门车道避让与分块释放。

实现为GPT-6.1 Sol / medium独立子任务；审查为独立上下文GPT-6.1 Sol / high，只读。主聊天与用户全局模型设置未调整。

## 第一轮修正及独立结果

主代理发现0m来路方向端墙过空、54m跟拍兔被骑手遮挡。修正为侧墙带框窗与少量盆栽，照料点横移至左3.25m，双跳终点左2.60m；补齐起点HUD名称和地图编号顺序。

独立审查未发现阻断或必须修复问题。其使用真实自行车GLB、骑手、兔和院落三角面复核，普通纵横比1.5三视角和lane±1.55/0都有可见无遮挡互动窗口。新院落对9774组0–90m、aspect .32–2.4、三视角/车道的视线与近平面扫描未发现相交，欢迎视线亦清。兔全部前后脚顶点抽查最大入地约6.9mm，平台提前下降穿透0次；盆栽底面埋地约6–14mm。

窄屏限制保留：aspect .32默认跟拍中央车道可见点击中心窗口约48–49.75m；右侧车道和部分第一人称组合的兔中心可能在画外。空间净空通过不等于所有视角、车道都可发现动物，不记录为全组合可见可点。后续R02开场体验可进一步改善发现提示/取景；本轮没有改全局镜头控制。

## 主代理实际画面与操作

- 1280×720检查起点欢迎镜头、小院侧窗/盆栽、54m兔照料点及跟拍、侧视、车把视角；实际点兔出现对话并邀请前篮，小兔在篮内朝骑手，路面仍可辨。
- 390×844竖屏在48m检查兔可见，完成打招呼后实际点按出现对话并邀请后座；侧视确认后座兔位置与骑手/自行车关系。首个1.6秒预览点按未立即见对话，按完整打招呼后的3秒停留再点并等制动收稳后成功；不将预览瞬时截图当完整实际骑行情形。
- 从0m开始自然骑行、不选兔，实际连续经过至350.68m，DOM诊断rabbit=skipped、owner=none、speed=5.47m/s，没有自动拦停或卡住。打开地图确认小兔为0.060km第一个相遇标记。
- 证据目录previews/start-courtyard：welcome-final.png、courtyard-start-final.png、rabbit-dialog-desktop.png、rabbit-front-side.png、rabbit-front-handlebar.png、rabbit-dialog-390.png、rabbit-rear-390.png、map-final.png。work-in-progress.png为实现中画面，不能当恢复基线截图。

未验证实体手机触控/传感器、长期帧率和发热，本轮未试听未修改的音频。最终验收不保证所有审美偏好一致。发布用原Sites owner-private项目，不改变访问范围。
