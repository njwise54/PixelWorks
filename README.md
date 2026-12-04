<p align="center"><img src="build/icon.png" width="96" alt=""></p>

<h1 align="center">像素工坊 PixelWorks</h1>

<p align="center">一款类 Photoshop 的 Windows 桌面图像编辑器，免安装，支持图层、蒙版、选区、调整、滤镜、钢笔路径和 PSD 读写，还能让 AI 通过 MCP 直接操作。</p>

<p align="center"><b>简体中文</b> · <a href="README.en.md">English</a></p>

<p align="center"><sub>A free, portable Photoshop-style image editor for Windows that AI assistants can drive through MCP. The app has a full English interface. <a href="README.en.md">Read the English README →</a></sub></p>

<p align="center"><img src="docs/images/demo-ai.gif" width="840" alt="AI 通过 MCP 一步步做出一张海报"></p>
<p align="center"><sub>演示：AI 调用像素工坊的工具，一步步做出一张海报。每一步都记入历史记录，可以撤销，做完的图层也能继续手动修改。</sub></p>

> 原名 PixelForge，v1.7 起改为现名。旧版的设置、最近文件和 `.pfp` 工程文件都可以继续使用。

## 下载与运行

1. 前往 [Releases](https://github.com/njwise54/PixelWorks/releases) 下载最新的 `PixelWorks-v*-win-x64.zip`，解压到任意文件夹。
2. 双击 `PixelWorks.exe`。不需要安装，也不写注册表。
3. 程序没有数字签名，第一次运行时 Windows 可能提示「已保护你的电脑」，点「更多信息」→「仍要运行」。

只支持 64 位 Windows。

## 界面截图

<p align="center"><img src="docs/images/main.png" width="840" alt="主界面：图层、属性面板和历史记录"></p>

<table>
  <tr>
    <td width="50%"><img src="docs/images/curves.png" alt="曲线调整，带直方图和实时预览"></td>
    <td width="50%"><img src="docs/images/text-shapes.png" alt="文字变形、竖排、段落文本框和形状"></td>
  </tr>
  <tr>
    <td align="center">曲线等 23 种调整，拖动时实时预览</td>
    <td align="center">文字变形、竖排、段落自动换行和形状图层</td>
  </tr>
</table>

## 主要功能

| 类别 | 内容 |
|---|---|
| 工具（39 个） | 移动、选框、套索、魔棒、快速选择、裁剪、吸管/标尺、污点修复、修复画笔、修补、红眼、背景橡皮擦、仿制图章、历史记录画笔、画笔/铅笔、橡皮擦、渐变/油漆桶、模糊/锐化/涂抹、减淡/加深/海绵、钢笔/添加锚点/删除锚点/转换点、路径选择/直接选择、文字、形状、抓手/旋转视图、缩放 |
| 图层 | 图层组、调整图层（14 种）、文字图层（段落文本框自动换行、竖排、下划线/删除线、10 种文字变形）和形状图层（可再次编辑，形状缩放旋转后仍保持清晰）、图层蒙版、剪贴蒙版、16 种混合模式、图层样式（投影、发光、描边等）、多选、对齐与分布 |
| 选区 | 像素级选区：羽化、加/减/交叉、扩展、收缩、边界、平滑、扩大选取、选取相似、变换选区、色彩范围、快速蒙版、存储与载入、选区与路径互转 |
| 调整与滤镜 | 23 种调整（曲线、色阶、色相/饱和度、可选颜色、通道混合器、替换颜色等）、32 种滤镜（液化、表面模糊、智能锐化、减少杂色、扭曲、油画、镜头光晕等），带实时预览 |
| 编辑 | 自由变换（含斜切、扭曲、透视）、内容识别填充、填充与描边、渐隐、定义图案 |
| 文件 | 打开与存储 PSD（保留图层）、`.pfp` 工程、PNG/JPEG/WebP；导出 PDF、ICO、SVG（路径）；批量导出图层、多倍尺寸；打印；自动保存与崩溃恢复 |
| 稳定性 | 选区和钢笔路径的修改可以撤销；内容识别填充在后台计算，显示进度、可随时取消；慢滤镜拖滑块时不卡顿；出错自动记录日志，「帮助 > 复制问题报告」一键复制 |
| 首选项 | 单位（像素/厘米/毫米/英寸）、历史记录步数、界面缩放、自动存储、语言；图像大小支持分辨率与物理尺寸；文字可用系统里安装的全部字体；「文件 > 恢复」回到上次存储的版本 |
| 语言 | 简体中文、繁體中文（台湾 Photoshop 用语）、English，在「编辑 > 语言 / Language」切换；新装时跟随系统语言 |
| 界面 | 多文档标签页、标尺、参考线、网格；通道面板（查看单个颜色通道、Alpha 通道，Ctrl+单击载入选区）和属性面板（按当前图层显示位置、文字/形状参数、蒙版和画布信息）；面板可拖动调整高度、拖出成浮动窗口、重新停靠；动作录制与回放；快捷键与 Photoshop 基本一致（F1 查看） |

## 让 AI 操作像素工坊（MCP）

1. 菜单「AI > 连接 AI」，勾选「允许 AI 操作像素工坊」（默认关闭）。
2. 在同一页面点常用 AI 软件旁边的「一键连接」（支持 Claude 桌面版、Cursor、Windsurf、VS Code），然后重启那个软件。其它支持 MCP 的软件可以复制页面上的配置粘贴进去。
3. 在 AI 软件里直接用中文描述要做的事，例如「新建一张 1080×1080 的海报，紫橙渐变背景，中间写白色标题」。

AI 可以调用 32 个工具，每一步都进入历史记录，可以撤销。连接只接受本机访问并需要随机密钥；AI 只能读写图片和工程文件，不会覆盖已有文件，除非明确要求覆盖。

## 从源码运行与打包

需要 [Node.js](https://nodejs.org/) 18 或更高版本。

```powershell
npm install        # 安装依赖（Electron、打包工具、ag-psd）
npm start          # 直接运行
npm run dist       # 打包到 release\PixelWorks-win32-x64
```

## 项目结构

| 路径 | 内容 |
|---|---|
| `main.js` | Electron 主进程：窗口、文件读写授权、自动保存、MCP 本机通道、AI 客户端配置 |
| `preload.js` | 主进程与页面之间的安全桥 |
| `index.html` · `style.css` | 界面结构与样式 |
| `js/core.js` | 文档、图层、合成、历史记录 |
| `js/effects.js` | 调整、滤镜、图层样式、液化、内容识别填充 |
| `js/tools.js` | 全部工具的行为 |
| `js/ui.js` | 菜单、面板、对话框、快捷键、启动 |
| `js/i18n.js` · `js/i18n-data.js` | 界面多语言：显示层自动翻译；翻译表在 `build/i18n/tr-*.tsv`，用 `node build/i18n/extract.js && node build/i18n/build.js` 重新生成 |
| `js/basics.js` | 快速选择、扩大选取/选取相似、恢复、系统字体、单位与分辨率、首选项 |
| `js/basics2.js` | 可选颜色、通道混合器、替换颜色；表面模糊、智能锐化、减少杂色；修复画笔、修补、背景橡皮擦、红眼；历史快照 |
| `js/dock.js` | 面板停靠、分隔条、浮动窗口 |
| `js/arrange.js` | 图层多选、对齐、分布 |
| `js/io.js` | 存储、PSD/PDF/ICO/SVG、自动保存、批量导出、打印 |
| `js/mcp.js` · `mcp/` | AI 工具调用的执行端、MCP 桥接程序和工具定义 |
| `build/` | 程序图标（SVG 源文件与 ICO） |
| `docs/overview.html` | 功能总览页面 |
| `docs/images/` | README 里的截图和演示动图 |

## 暂不支持

帧动画与 GIF 导出、TIFF、16 位色深与 CMYK、PSD 中的可编辑文字和调整图层（存为 PSD 时会栅格化或只保留效果）。

## 关于这个项目

作者不是程序员。像素工坊的全部代码都由 AI（Anthropic 的 Claude）编写，作者负责提需求、决定功能和界面、逐项试用并反馈问题。

做这个项目，是想看看一个不会写代码的人借助 AI，能把一个复杂的桌面软件做到什么程度。现在它有 39 个工具、23 种调整、32 种滤镜，能读写 PSD，有三种界面语言，还能反过来让 AI 直接操作它。

## 许可

[MIT](LICENSE)。PSD 读写使用 [ag-psd](https://github.com/Agamnentzar/ag-psd)（MIT，版权声明见 [lib/ag-psd.LICENSE](lib/ag-psd.LICENSE)）。
