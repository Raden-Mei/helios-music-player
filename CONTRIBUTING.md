# 参与 Helios

感谢愿意改进这个本地音乐播放器。Helios 是个人开源项目，优先保证**本地、离线、克制、审美完整**，而不是功能数量。

## 开始之前

- Bug / 使用问题：用 Issue 表单，附合成样本或脱敏截图。不要上传个人配置目录、真实曲库路径、版权歌词或完整用户数据库。
- 安全漏洞：按 [SECURITY.md](SECURITY.md) 私下报告。
- 大功能或视觉改动请先开 Feature Request/Discussion 对齐目标，避免做完后因方向不同无法合并。

## 设计与交互原则

改动 PR 时请遵守：

1. **审美一体性优先**：晨雾/石墨中性色、玻璃监测卡、细线、橙色单点状态色与现有字体节奏是一套系统。不要另起颜色、圆角、阴影或按钮语言。
2. **所有交互都要有匹配动效**：进入/退出、首次引导、开关、批量选中、封面替换、菜单、拖放反馈都沿用现有 easing 与时间尺度；同时尊重 `prefers-reduced-motion`。
3. **三视图不是可破坏的草稿**：监测、纯字幕、声像分栏及其共享元素转场是核心；修改后需同时检查浅/深、紧凑宽度、减少动态与键盘操作。
4. **声学表达严谨**：区分文件采样率与设备分析时钟；声像/RMS/相关/去相关是启发式双声道统计，不宣称声源分离、DOA、HRTF、三维空间或标准认证。相关研究见 [docs/SOUND_IMAGE_RESEARCH.md](docs/SOUND_IMAGE_RESEARCH.md)。
5. **隐私优先**：不增加遥测、在线账号、自动更新、在线歌词/封面请求。公开版不含 `.ncm/.qrc` 等平台加密容器解密；不要重新引入私有模块依赖。
6. **不破坏用户数据**：新存储键应有版本/容错，损坏的旧歌单先备份再降级；不要静默覆盖。

## 本地开发

要求 Windows x64、.NET Framework 4.8（系统自带 csc）、PowerShell；Node.js 仅用于数据层测试与生成夹具。

```powershell
git clone <your-fork-url>
cd Helios
.\src\build.ps1
.\src\build\Helios.exe --portable
```

`--portable` 使用程序旁 `Helios-profile/`，不会碰你的日常配置。构建产物 `src/build/` 与 `dist/` 已在 `.gitignore` 中，不要提交。

```powershell
node .\src\test.cjs
node .\src\acoustics.cjs
powershell -ExecutionPolicy Bypass -File .\scripts\package-release.ps1 -Version 1.0.4
```

完整 GUI 回归（隔离档案）说明见 [src/README.md](src/README.md) 与 [QA.md](QA.md)。如果修改了解析器，请用非版权合成样本并说明覆盖与未覆盖的边界。

涉及引导、蒙层或弹层时，请另跑首次引导专项回归；把 `src/build/QA-Tour.exe` 放进独立空目录启动，日志 `qa.log` 与 `tour-*.png` 会写到该目录。自动引导以「首次展示」为已展示，手动重播不应写入首次标记。不要在真实日常配置中重播或修改标记来测试。

## 代码地图

| 路径 | 职责 |
| --- | --- |
| `src/Main.cs` `Audio.cs` | WinForms/WebView2 宿主、虚拟资源、WASAPI 回环、单实例、便携配置 |
| `src/Library.cs` `TagReader.cs` | 本地目录扫描、仅标签读取、封面/图片、播放与字幕端点 |
| `src/engine.js` `mix.js` `imaging.js` `plots.js` | 声学分析、声像场、仪表绘制 |
| `src/player.js` `release.js` `session.js` | 播放队列、随机/历史、媒体键、歌单、恢复与界面外壳 |
| `src/library.js` `batch.js` `captions.js` `tide.js` | 曲库搜索/多选、封面查看、字幕解析、歌词舞台 |
| `src/tour.js` `tour.css` | 首次打开功能引导、临时场景快照与恢复、设置重播 |
| `src/*verify.js` `test-player.ps1` | 隔离 QA 脚本（仅测试构建注入） |
| `scripts/package-release.ps1` `.github/workflows/` | 打包与 CI/发布 |

## PR 清单

- [ ] 改动聚焦，不改与目标无关的 UI/命名/格式
- [ ] 已运行 `node src/test.cjs`、`node src/acoustics.cjs`
- [ ] 涉及 UI 时附前后对比截图（浅/深、完整/紧凑），并实测键盘与减少动态
- [ ] 涉及存储/队列/恢复时说明迁移、旧数据兼容与回滚
- [ ] 没有提交 `src/build/`、`dist/`、`Helios-profile/`、`.lnk`、个人路径、真实曲库截图或版权内容
- [ ] 新第三方代码/素材有明确许可并更新 `THIRD-PARTY-NOTICES.md`

提交 PR 即表示你同意以项目 MIT License 授权你的贡献，并确认贡献中不含你无权提交的代码或素材。
