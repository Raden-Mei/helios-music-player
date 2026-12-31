# 第三方组件与许可

Helios 项目自身代码采用根目录 [LICENSE](LICENSE) 中的 MIT License。

## Microsoft Edge WebView2

- `sdk/` 包含构建所需的 Microsoft.Web.WebView2 SDK 托管程序集、原生加载器及许可文件。
- 正式程序内嵌了 WebView2 SDK 的 `LICENSE.txt` 与 `NOTICE.txt`，可在应用设置「测量说明与第三方许可 → WebView2 许可」中查看；发行包也附带 `sdk/LICENSE.txt` 与 `sdk/NOTICE.txt`。
- 许可全文见 [sdk/LICENSE.txt](sdk/LICENSE.txt) 与 [sdk/NOTICE.txt](sdk/NOTICE.txt)。
- 运行时依赖系统已安装的 Microsoft Edge WebView2 Runtime；程序不随包重新分发运行时本体。
- 构建依赖 .NET Framework 4.8 的 `csc.exe` 与系统自带的 `System.Windows.Forms.dll`、`System.Drawing.dll`、`System.Web.Extensions.dll`。

## 字体与图标

- 界面使用 Windows 系统字体（Segoe UI Variable、Microsoft YaHei UI、Bahnschrift、Consolas 等），不随仓库分发字体文件。
- 界面图标为仓库内联 SVG 路径，Helios 应用图标由 `src/build-icon.ps1` 在构建时按各档尺寸绘制；不依赖外部图标包或在线资源。

## 本地媒体与图像

- Helios 不捆绑或分发音乐、歌词、专辑封面。`test-downloads/` 内为自生成/测试用合成 WAV、原创占位封面与测试 LRC；`screenshots/` 的界面取景均来自隔离 QA 夹具，不含第三方音乐录音或真实用户曲库。
- 内嵌封面、外置图片与歌词由用户本机文件解析，在应用界面中显示不改变其原始归属。`TagReader.cs` 为项目原创的只读标签/图片解析器，无第三方解码库。

## 设计研究参考

设计研究参考了以下公开作品，仅用于视觉语言、信息层级与动效节奏分析，不包含其素材、商标或代码：

- 《明日方舟》特别映像「莱茵生命：访问」公开画面
- `ArareF/rhine-lab-design-language`（设计语言与玻璃材质分析）
- `LBEILC/RhineLabUI`（档案界面与交互记录）
- `Rad-Weed/rhine-lab-motion`（设计与动效 Token 参考）

## 源码边界与平台格式说明

Helios 的桌面宿主、前端与测试均在本仓库公开，内部命名空间、虚拟本地域名和存储键统一使用 Helios 标识。

**公开源码与二进制不包含平台加密容器的解密实现**：私有研究组件不在本仓库、`sdk/` 或发行包中。构建脚本 `src/build.ps1` 仅编译公开源文件；第三方不得假定本仓库授予任何平台专有格式或加密内容的处理许可。
