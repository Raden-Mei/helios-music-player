# 从源码构建 Helios

在 Windows x64、.NET Framework 4.8 的环境中解压完整源码。请保留与 src 同级的 sdk、screenshots 和 test-downloads 目录。运行环境需要 Microsoft Edge WebView2 Runtime。

```powershell
Set-Location .\src
.\build.ps1
.\build\Helios.exe --portable
```

构建脚本用 csc 编译 WinForms 宿主，将 HTML、样式、脚本、SDK 程序集和加载器嵌入 EXE。包中已带所需 SDK 文件。缺失时，构建脚本会尝试从 NuGet 下载指定版本。`build-icon.ps1` 按各档尺寸绘制 Helios H 图标并生成 ICO：16、20、24、32、40、48、64、128 像素为 32 位 DIB，256 像素为 PNG；ICO 同时作为 EXE 图标资源和窗口运行时资源。宿主为窗口显式设置原生大、小图标，并使用稳定的任务栏 AppUserModelID。

## 回归

安装 Node.js 后，在 src 目录运行以下命令。脚本只对新建的测试副本进行文件改名。

```powershell
node test.cjs
node acoustics.cjs
.\test-player.ps1
```

test-player.ps1 以独立配置启动四次 QA-Player.exe。build 下的 play- 前缀文件夹包含 qa.log 和截图。该测试使用提供的 WAV 与程序截图验证图片解码。

完整界面测试还可分别运行 build.ps1 的 -QA、-MotionQA、-SwitchQA、-LibraryQA、-BulkQA、-TourQA。每个 QA 程序应拷到单独的空文件夹，在该文件夹中启动。指定 HELIOS_LIBRARY_ONLY=1 和 HELIOS_LIBRARY_ROOTS 为 test-downloads 的绝对路径。批量套件先运行 node bulk-fixture.cjs，根目录改用 src/build/qa-bulk。`-TourQA` 生成 QA-Tour.exe，在独立空目录中运行时写入 qa.log 与 11 张截图 `tour-00` 至 `tour-10`，并在队列、歌单步骤前给该隔离档案写入三首夹具队列和一张测试歌单。自动化验证仅存在于 QA 构建，发行版没有演示曲目、测试数据或自动完成标记。测试用信号与自动化仅在测试构建中加载。重新运行无参数 build.ps1 生成发行版。

程序内部统一使用 Helios 命名空间、本地域名和存储键。session.js 负责恢复，library.js 负责搜索和列表，batch.js 负责多选和封面，Library.cs 与 TagReader.cs 负责本地文件解析。请勿发布 build 中的浏览器配置、临时测试目录或自己的资料库。
