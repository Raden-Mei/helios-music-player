本项目制作，验证与发布由ChatGPT与Deepseek接续完成

# Helios · 本地音乐播放器

[![Version](https://img.shields.io/badge/version-1.0.4-f26b2c)](RELEASE_NOTES.md)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-3c4146)](#系统要求)
[![License](https://img.shields.io/badge/license-MIT-3c4146)](LICENSE)
[![Privacy](https://img.shields.io/badge/cloud-not%20required-3c4146)](PRIVACY.md)

**Helios 1.0.4** 是一台安静、离线优先的 Windows 本地音乐播放器：真实专辑封面、同步歌词、本地曲库、播放队列与声学可视化在同一张桌面里。三视图、晨雾/石墨主题与键盘快捷键共同组成一套克制、连贯的听歌界面。

![Helios 主界面：晨雾与石墨之间的安静工作台](screenshots/player-night.png)

## 下载

从右侧 **Releases** 下载最新版本，或使用页面顶部的 `Releases / v1.0.4`：

- `Helios-1.0.4-win-x64.zip` — Windows x64 便携版，解压即用
- `Helios-1.0.4-source.zip` — 完整源码、构建脚本、测试素材与截图
- `Helios.ico` — 多尺寸应用图标，可用于桌面快捷方式
- `SHA256SUMS.txt` — 发布文件校验值

> Helios 是未购买商业代码签名的本地构建，Windows SmartScreen 可能提示未知发布者。请核对校验值；需要严格离线时可在断网环境运行，首次构建/下载仍需网络获取依赖。

## 功能亮点

- **首次打开，跟着界面认识 Helios**：全新配置首次启动时自动开始十步功能引导。用橙色描边与柔光在真实界面上逐步定位，由主按钮带着打开监测卡、展开九宫格换入「分频声像」、回到导入入口，再浏览曲库、播放队列、歌单与三视图快捷键。可随时跳过或按 `Esc` 结束，之后可在「设置 → 首次使用引导」重播；演示中的临时换卡不会留在你的布局里。引导首次自动出现时即记录为已展示，即使没点跳过或完成就直接关窗，下次启动也不会再自动弹出。
- **安静的真实界面**：纯文字 Helios 字标与字母 H 图标，界面只呈现真实播放状态和本地内容；默认无声音时显示空态与曲库/打开入口，检测到系统回环后才显示实时数据。应用图标内置 16–256 像素多尺寸资源，窗口与任务栏按钮使用对应的原生小图标。
- **真实封面贯穿始终**：支持 FLAC/MP3/M4A/OGG/WAV 的内嵌图片、同名图片与目录 `cover / folder / front / album / artwork` 图片；曲库只加载可见行缩略图，手动打开的文件同样显示标签与封面，点击底栏封面可查看大图。缺图时用标题首字。
- **为真实曲库而做的交互**：曲名/歌手/专辑同一搜索框，支持 `track:`、`disc:`、`year:`、风格等组合；跨结果多选、全选当前结果、批量喜欢、批量移除确认；队列支持「下一首播放」与「追加到队尾」，批量操作不误删文件、不重复收藏。
- **关窗与重开接着听**：保存队列、当前曲、播放秒数、主视图、曲库搜索与勾选、离线项与窗口位置；下次启动保持暂停。文件暂时移走时保留队列位置，原路径恢复并重新扫描后可自动接回，只有「清空队列」才移除上次播放记录。
- **便携模式**：`Helios.exe --portable` 只使用程序旁的 `Helios-profile/`；常规启动使用 `%LOCALAPPDATA%\Helios\Profile`。

完整行为说明见 [RELEASE_NOTES.md](RELEASE_NOTES.md)；构建、回归与首次引导验证见 [QA.md](QA.md)。

### 首次打开：十步认识 Helios

引导只在全新配置第一次启动时自动出现一次，等待会话恢复完成，避免和真实曲库恢复抢焦点。自动出现即记为已展示，所以中途关窗再开不会重复弹出；「设置 → 首次使用引导」始终可以手动重播。它不是一段静态说明：高亮框后是真正可用的控件，主按钮会实际展开卡片、操作九宫格、打开曲库与抽屉，每一步点确认后才继续。顶部的 10 个进度点记录所在位置，界面沿用晨雾/石墨的玻璃材质、等宽标签、橙色单点与同一套缓动。

1. **欢迎**：Helios 标志、本机离线定位与「开始认识 Helios」。
2. **监测卡片**：右侧工具提示指向倾斜的实时仪表卡，主按钮将它真正展开。
3. **读数展开**：在放大的仪表里看清曲线、坐标与项目名称，接着打开项目菜单。
4. **九种监测项目**：界面中央展开真实九宫格，主按钮选择一个当前布局里没有的项目，例如「分频声像」。
5. **换入演示位**：原本的卡片位置立即换成新项目并继续展开；说明它只是借这个窗口演示，结束后恢复原排列。
6. **从这里开始听歌**：回到安静的播放入口，介绍浏览曲库、打开音频与歌词、拖入文件及底栏入口。
7. **我的曲库**：高亮工具条，说明统一搜索、`track:` / `disc:` / `year:` 检索与多选批量操作，随后亲自打开曲库。
8. **播放队列**：在右侧抽屉里认识「下一首播放」、队尾加入、上下移动、多选移除与清空只移除队列。
9. **我的歌单与喜欢**：切换到歌单页，介绍心形收藏、新建/重命名/排序、一键播放，以及本机引用不复制、不上传。
10. **三种视图与快捷键**：回到顶部视图切换，回顾 `1/2/3`、`V`、`T`、`Space`，并提示可在设置里重播；点「开始使用 Helios」结束。

跳过、按 `Esc` 或完成会还原进入前的视图、展开状态、抽屉与面板排列；若进程中途退出，下次启动会从临时快照恢复，不留演示布局，也不会再次自动弹出引导。检测到「减少动态效果」时停用脉冲和位移动画。以下均为隔离测试夹具截图，队列与歌单内容仅用于展示真实组件，不随发行版预置：

| 欢迎 | 真实卡片高亮 |
| --- | --- |
| ![首次引导欢迎页](screenshots/tour-welcome.png) | ![监测卡片高亮](screenshots/tour-card.png) |

| 选择监测项目 | 实际换入后的面板 |
| --- | --- |
| ![九种监测项目](screenshots/tour-picker.png) | ![分频声像就位](screenshots/tour-selected.png) |

| 开始听歌 | 曲库工具条 |
| --- | --- |
| ![导入与播放入口](screenshots/tour-import.png) | ![我的曲库](screenshots/tour-library.png) |

| 播放队列 | 歌单与喜欢 |
| --- | --- |
| ![播放队列](screenshots/tour-queue.png) | ![歌单与喜欢](screenshots/tour-playlists.png) |

![三视图快捷键与开始使用](screenshots/tour-finish.png)

## 功能与实践

### 听歌、整理、找得到

- 打开底栏曲库或按 `Ctrl + K` / `Ctrl + F`：自动扫描「音乐」「下载」「桌面」、OneDrive 音乐、常见音乐客户端下载目录，也可以添加自己的文件夹。
- 同一搜索框可输入 `artist title album`，也可写 `track:7`、`disc:2`、`year:1997`、`genre:Ambient` 或直接输入编号。空格组合多个条件，中文输入法选字不会误触播放。
- 双击或 `Enter` 播放；行内 `•••` 提供「下一首播放 / 加入队列」。`U` 打开队列与歌单；多选支持跨筛选保留、`Shift` 连选、「全选结果」只作用于当前筛选。
- 歌单/喜欢只保存本地引用，不复制、不改写、不上传音频。喜欢与歌单会过滤已存在项，容量超限时保留原列表并提示。

### 封面与歌词

- 内嵌封面优先，其后同目录同名图片，再找目录封面文件；JPG / PNG / WebP，上限 20 MiB。只有完全没有图片且无可用缓存时才显示文字占位。
- 同名 `.lrc` / `.srt` / `.vtt` 与内嵌歌词（ID3 USLT/SYLT/TXXX、FLAC/Ogg Vorbis、MP4、WAV ID3 等）；带时间轴可点击跳转，无时间文本按曲长估算。
- 逐曲记住手动时间偏移；支持双语/原文/译文显示。系统回环仅提供声音，无法自动取得外部播放器的曲名与时间线。

### 三视图与声学可视化

- **监测**（`1`）：五维六张仪表卡 + 中央歌词瀑布；**纯字幕**（`2`）：只留下歌词；**声像分栏**（`3`）：上方可切换监测卡、下方实时声像卡、右侧字幕；`V` 在监测首页叠加/收起声像底图，`T` 切换晨雾/石墨。
- 实时频谱、频谱热力图、立体声波形、响度与真峰值、频段能量、相位示波器、分频声像与实时声像。文件采样率/位深来自容器头，与播放设备分析时钟分开标注。
- 声像是双声道节目信号的**启发式可视化**，不是声源分离、声源计数、DOA/HRTF 或 3D 空间音频；RMS 平衡、左右相关 ρ 与去相关 w 的单位和边界见 [声像场说明](docs/SOUND_IMAGE_RESEARCH.md)。

### 作为本地播放器

- 洗牌袋随机播放不重复；播放历史让「上一首」回到刚听过的曲；顺序随机放完一轮会停止；损坏/缺失文件自动跳过并提示；物理媒体键通过 MediaSession 响应。
- 单实例：重复启动只唤醒已有窗口。同一曲拖动进度保留综合响度历史。
- 可播放格式取决于系统 WebView2 解码器，常见 MP3 / FLAC / M4A / AAC / WAV / OGG / OPUS 等；公开版**不包含** `.ncm` / `.qrc` 等平台加密容器解密，也不提供在线搜歌、账号或云同步。

| 快捷键 | 操作 |
| --- | --- |
| `Ctrl + K` / `Ctrl + F` | 打开曲库并聚焦搜索 |
| `Enter` / `Ctrl + D` | 播放选中曲目 / 切换喜欢（曲库与队列内） |
| `Space`、`←` / `→` | 播放暂停 / 后退或前进 5 秒 |
| `S` / `M` | 随机播放 / 静音 |
| `1` / `2` / `3` | 监测 / 纯字幕 / 声像分栏 |
| `V` / `T` / `L` | 首页声像叠影 / 深浅主题 / 歌词显示 |
| `U` / `Esc` | 队列与歌单 / 关闭当前层或退出多选 |

## 截图

| 监测 · 晨雾 | 声像分栏 · 石墨 |
| --- | --- |
| ![晨雾首页](screenshots/00-home-day.png) | ![石墨声像分栏](screenshots/04-stage-night.png) |

| 曲库多选与封面 | 紧凑窗口 |
| --- | --- |
| ![曲库](screenshots/player-library.png) | ![紧凑布局](screenshots/player-compact.png) |

更多真实界面：[纯字幕](screenshots/05-lyrics-night.png) · [声像聚焦](screenshots/06-field-focus-night.png) · [播放队列与离线项](screenshots/player-offline.png) · [设置](screenshots/10-settings-day.png)。全部截图来自隔离测试夹具，不含个人曲库。

## 系统要求与数据位置

- Windows 10 / 11 x64；.NET Framework 4.8；[Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。
- 常规配置：`%LOCALAPPDATA%\Helios\Profile`；`--portable` 使用程序旁 `Helios-profile/`，两种模式互不迁移，切换前请先退出播放器。
- 配置内含歌单、曲名、歌词偏移、队列恢复路径与窗口位置，均为本机明文，不随发行包分发。删除配置目录可完全重置；操作前请先备份。
- 限制：曲库与队列各最多 10,000 项；每张歌单最多 500 首、最多 40 张；手动打开历史最多 2,000 条；曲目移动或改名后不能保证自动重连。

隐私与网络边界见 [PRIVACY.md](PRIVACY.md)；第三方组件与许可见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

## 从源码构建与验证

需要 Windows x64、.NET Framework 4.8、PowerShell 与 Node.js（仅测试/生成夹具）。

```powershell
git clone <your-repository-url>
cd Helios
.\src\build.ps1
.\src\build\Helios.exe --portable
```

`sdk/` 已包含 WebView2 SDK 与许可；若缺失，构建脚本从 NuGet 获取指定版本。发布打包脚本见 [`scripts/package-release.ps1`](scripts/package-release.ps1)，CI/标签发布见 [`release.yml`](.github/workflows/release.yml)。

```powershell
# 数据层与信号单元测试
node .\src\test.cjs
node .\src\acoustics.cjs

# 完整发行版回归（隔离测试目录）
powershell -ExecutionPolicy Bypass -File .\src\build.ps1 -QA

# 生成首次引导专项 QA-Tour.exe（复制到独立空目录运行，见 src/README.md）
powershell -ExecutionPolicy Bypass -File .\src\build.ps1 -TourQA
```

详细构建/QA 环境变量见 [src/README.md](src/README.md)，验证记录见 [QA.md](QA.md)。工作流验证构建、单元测试与发布打包；Windows GUI 回归仍建议在真实桌面 Windows 上运行。

## 项目结构

```text
Helios/
├─ src/                   C# WinForms/WebView2 宿主、前端、测试、build.ps1
├─ sdk/                   Microsoft.Web.WebView2 SDK 与许可
├─ screenshots/           常规界面与首次引导的隔离夹具截图
├─ records/               验证日志与性能记录
├─ test-downloads/        合成 WAV/LRC/图像夹具（无版权音乐）
├─ scripts/package-release.ps1   可复现的发布归档与校验值
├─ .github/               工作流、Issue 表单、PR 模板
├─ docs/                  声像场学术依据、公式与可读性说明
├─ README · RELEASE_NOTES · QA · PRIVACY · THIRD-PARTY-NOTICES · LICENSE
```

## 参与与安全

- 贡献前请读 [CONTRIBUTING.md](CONTRIBUTING.md)：保持审美的完整一体性、所有交互匹配既有动效、不得引入个人数据或加密平台模块。
- 安全问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要在公开 Issue 粘贴个人配置、用户目录或版权歌词。
- Helios 项目代码采用 MIT License；详见 [LICENSE](LICENSE) 与 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。
