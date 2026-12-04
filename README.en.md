<p align="center"><img src="build/icon.png" width="96" alt=""></p>

<h1 align="center">PixelWorks</h1>

<p align="center">A free, portable, Photoshop-style image editor for Windows — layers, masks, selections, adjustments, filters, pen paths and PSD support — that AI assistants can also drive directly through MCP.</p>

<p align="center"><a href="README.md">简体中文</a> · <b>English</b></p>

<p align="center"><img src="docs/images/demo-ai.gif" width="840" alt="An AI assistant building a poster step by step through MCP"></p>
<p align="center"><sub>Demo: an AI assistant calls PixelWorks' tools to build a poster step by step. Every step goes into the History panel, can be undone, and the resulting layers stay editable by hand.</sub></p>

> The screenshots show the Simplified Chinese interface. PixelWorks also ships with full **English** and Traditional Chinese interfaces — switch under **Edit > Language**. New installs follow the system language.

## Download and run

1. Download `PixelWorks-v*-win-x64.zip` from [Releases](https://github.com/njwise54/PixelWorks/releases) and unzip it anywhere.
2. Double-click `PixelWorks.exe`. No installer, no registry entries.
3. The app is not code-signed yet, so Windows may show "Windows protected your PC" on first launch. Click **More info → Run anyway**. The full source code is in this repository if you'd rather check it or run it from source.

Windows 64-bit only.

## Screenshots

<p align="center"><img src="docs/images/main.png" width="840" alt="Main window with layers, properties and history panels"></p>

<table>
  <tr>
    <td width="50%"><img src="docs/images/curves.png" alt="Curves adjustment with histogram and live preview"></td>
    <td width="50%"><img src="docs/images/text-shapes.png" alt="Warped text, vertical text, paragraph text and shapes"></td>
  </tr>
  <tr>
    <td align="center">Curves and 22 other adjustments, with live preview</td>
    <td align="center">Text warp, vertical text, paragraph wrapping and shape layers</td>
  </tr>
</table>

## Features

| Area | What's included |
|---|---|
| Tools (39) | Move, marquee, lasso, magic wand, quick selection, crop, eyedropper/ruler, spot healing, healing brush, patch, red eye, background eraser, clone stamp, history brush, brush/pencil, eraser, gradient/paint bucket, blur/sharpen/smudge, dodge/burn/sponge, pen/add anchor/delete anchor/convert point, path selection/direct selection, type, shapes, hand/rotate view, zoom |
| Layers | Groups, adjustment layers (14 types), editable type layers (paragraph boxes with auto-wrap, vertical text, underline/strikethrough, 10 text warps), editable shape layers (stay crisp after scaling and rotating), layer masks, clipping masks, 16 blend modes, layer styles (drop shadow, glow, stroke and more), multi-select, align and distribute |
| Selections | Pixel-accurate selections: feather, add/subtract/intersect, expand, contract, border, smooth, grow, similar, transform selection, color range, quick mask, save and load, convert between selections and paths |
| Adjustments & filters | 23 adjustments (Curves, Levels, Hue/Saturation, Selective Color, Channel Mixer, Replace Color…) and 32 filters (Liquify, Surface Blur, Smart Sharpen, Reduce Noise, distortions, Oil Paint, Lens Flare…), all with live preview |
| Editing | Free Transform (including skew, distort, perspective), Content-Aware Fill, fill and stroke, Fade, Define Pattern |
| Files | Open and save PSD (with layers), `.pfp` project files, PNG/JPEG/WebP; export PDF, ICO, SVG (paths); batch export layers, multi-size export; print; autosave and crash recovery |
| Reliability | Selection and pen path edits can be undone; Content-Aware Fill runs in the background with progress and cancel; slow filters don't freeze while dragging sliders; errors are logged automatically and **Help > Copy Problem Report…** copies a report in one click |
| Preferences | Units (px/cm/mm/in), history steps, UI scale, autosave, language; Image Size with resolution and physical size; use any installed system font; **File > Revert** to the last saved version |
| Languages | Simplified Chinese, Traditional Chinese (using Taiwan's Photoshop terminology) and English |
| Interface | Multiple document tabs, rulers, guides, grid; Channels panel (view single color channels and alpha channels, Ctrl+click to load as selection) and Properties panel (position, text/shape settings, mask and canvas info for the current layer); resizable, detachable and re-dockable panels; action recording and playback; shortcuts largely match Photoshop (press F1 to see them) |

## Let AI control PixelWorks (MCP)

1. Open **AI > Connect AI** and tick **Allow AI to control PixelWorks** (off by default).
2. On the same page, click **Connect** next to your AI app (Claude Desktop, Cursor, Windsurf and VS Code are supported), then restart that app. For any other MCP-capable app, copy the configuration shown on the page.
3. Describe what you want in plain language, for example: *"Create a 1080×1080 poster with a purple-to-orange gradient background and a white title in the middle."*

The AI can call 32 tools. Every step goes into the History panel and can be undone. The connection only accepts local access and requires a random key. The AI can only read and write image and project files, and won't overwrite existing files unless explicitly asked to.

## Run from source and build

Requires [Node.js](https://nodejs.org/) 18 or later.

```powershell
npm install        # install dependencies (Electron, packager, ag-psd)
npm start          # run
npm run dist       # build into release\PixelWorks-win32-x64
```

## Project structure

| Path | Contents |
|---|---|
| `main.js` | Electron main process: window, file access, autosave, local MCP channel, AI client configuration |
| `preload.js` | Secure bridge between the main process and the page |
| `index.html` · `style.css` | UI structure and styles |
| `js/core.js` | Documents, layers, compositing, history |
| `js/effects.js` | Adjustments, filters, layer styles, Liquify, Content-Aware Fill |
| `js/tools.js` | Behavior of all tools |
| `js/ui.js` | Menus, panels, dialogs, shortcuts, startup |
| `js/i18n.js` · `js/i18n-data.js` | Interface translation; the tables live in `build/i18n/tr-*.tsv` and are regenerated with `node build/i18n/extract.js && node build/i18n/build.js` |
| `js/basics.js` · `js/basics2.js` | Additional selections, adjustments, filters and retouching tools; preferences, fonts, units |
| `js/dock.js` | Panel docking, splitters, floating panels |
| `js/arrange.js` | Layer multi-select, align, distribute |
| `js/io.js` | Saving, PSD/PDF/ICO/SVG, autosave, batch export, printing |
| `js/mcp.js` · `mcp/` | AI tool execution, the MCP bridge and tool definitions |
| `build/` | App icon (SVG source and ICO), translation tables, tests, screenshot generator |
| `docs/images/` | Screenshots and demo GIF used in the README |

## Not supported yet

Frame animation and GIF export, TIFF, 16-bit color and CMYK, editable text and adjustment layers inside PSD files (they are rasterized or flattened to their effect when saving as PSD).

## About this project

The author is not a programmer. All of PixelWorks' code was written by AI (Anthropic's Claude); the author decided what to build, designed the features and interface, tested each one and reported the problems.

The project is an experiment: how far can someone who can't code take a complex desktop app with AI's help? Today it has 39 tools, 23 adjustments, 32 filters, PSD support, three interface languages — and it lets AI assistants control it in turn.

PixelWorks was formerly called PixelForge (renamed in v1.7). Old settings, recent files and `.pfp` projects keep working.

## License

[MIT](LICENSE). PSD support uses [ag-psd](https://github.com/Agamnentzar/ag-psd) (MIT; see [lib/ag-psd.LICENSE](lib/ag-psd.LICENSE)).
