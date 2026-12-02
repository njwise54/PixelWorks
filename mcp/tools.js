'use strict';
// 像素工坊 MCP 工具定义（供 bridge.js 列出；实际执行在像素工坊程序内）
// 坐标一律为文档像素，原点在左上角。

const layerRef = { description: 'Layer id (e.g. "12") or layer name. Omit to use the active layer.', type: 'string' };
const layerList = { type: 'array', items: { type: 'string' }, description: 'Layer ids (as strings) or names' };
const color = d => ({ type: 'string', description: `${d}. Hex like "#ff6600", or a CSS color name.` });
const point = { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] };
const BLEND = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'];
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

module.exports = [
  {
    name: 'get_document_info',
    description: 'Get the active document (size, file, unsaved state), all open documents, the layer tree with ids/bounds/opacity/blend, the active and selected layers, the current selection bounds and history position. Call this first, and again whenever you need layer ids.',
    inputSchema: obj({}),
  },
  {
    name: 'get_screenshot',
    description: 'Render the current image (all visible layers, or a single layer) and return it as an image so you can see the result. Use it after edits to verify what you did. The response states the scale between the screenshot and document pixels.',
    inputSchema: obj({
      max_size: { type: 'integer', minimum: 64, maximum: 2048, default: 1024, description: 'Longest side of the returned image in pixels' },
      format: { type: 'string', enum: ['jpeg', 'png'], default: 'jpeg' },
      layer: { ...layerRef, description: 'Only render this layer (optional)' },
      show_selection: { type: 'boolean', default: true, description: 'Draw the current selection outline in red' },
    }),
  },
  {
    name: 'new_document',
    description: 'Create a new document in a new tab and make it active.',
    inputSchema: obj({
      width: { type: 'integer', minimum: 1, maximum: 16000 }, height: { type: 'integer', minimum: 1, maximum: 16000 },
      name: { type: 'string' }, background: { type: 'string', default: 'white', description: '"white", "transparent", "black" or a hex color' },
    }, ['width', 'height']),
  },
  {
    name: 'open_file',
    description: 'Open an image or project from disk (png, jpg, webp, gif, bmp, avif, psd, pfp). as="document" opens it in a new tab; as="layer" places it into the active document as a new layer. The path must be absolute.',
    inputSchema: obj({ path: { type: 'string' }, as: { type: 'string', enum: ['document', 'layer'], default: 'document' } }, ['path']),
  },
  {
    name: 'switch_document',
    description: 'Make another open document active, by index (0-based, from get_document_info) or by name.',
    inputSchema: obj({ document: { type: 'string', description: 'Index (e.g. "0") or name' } }, ['document']),
  },
  {
    name: 'close_document',
    description: 'Close the active document. Fails if it has unsaved changes unless discard_changes is true.',
    inputSchema: obj({ discard_changes: { type: 'boolean', default: false } }),
  },
  {
    name: 'save_document',
    description: 'Save the active document with layers. Without path, overwrites the file it was opened from (.pfp or .psd). With path (absolute, ending in .pfp or .psd) saves there; set overwrite to replace an existing file.',
    inputSchema: obj({ path: { type: 'string' }, overwrite: { type: 'boolean', default: false } }),
  },
  {
    name: 'export_image',
    description: 'Export the active document (all visible layers merged) to a file. Format comes from the extension: png, jpg, webp, pdf, ico (16-256 px icon), psd (with layers) or svg (vector paths only). Path must be absolute; the folder must exist.',
    inputSchema: obj({
      path: { type: 'string' }, quality: { type: 'integer', minimum: 1, maximum: 100, default: 92, description: 'For jpg/webp' },
      scale: { type: 'number', minimum: 1, maximum: 400, default: 100, description: 'Output size in percent' },
      overwrite: { type: 'boolean', default: false },
    }, ['path']),
  },
  {
    name: 'list_image_files',
    description: 'List image and project files in a folder (not recursive). Useful for batch work: open each file, edit, export, close.',
    inputSchema: obj({ folder: { type: 'string', description: 'Absolute folder path' } }, ['folder']),
  },
  {
    name: 'select_layers',
    description: 'Make layers active/selected. The last one becomes the active layer. Several layers can be selected for align/distribute/organize.',
    inputSchema: obj({ layers: layerList }, ['layers']),
  },
  {
    name: 'add_layer',
    description: 'Add a new empty pixel layer or a layer group above the active layer.',
    inputSchema: obj({
      name: { type: 'string' }, type: { type: 'string', enum: ['pixel', 'group'], default: 'pixel' },
      fill_color: color('Fill the whole new layer with this color (pixel layers only)'),
      opacity: { type: 'number', minimum: 0, maximum: 100 }, blend_mode: { type: 'string', enum: BLEND },
    }),
  },
  {
    name: 'update_layer',
    description: 'Change layer properties: name, visibility, opacity (0-100), blend mode, lock, clipping mask.',
    inputSchema: obj({
      layer: layerRef, name: { type: 'string' }, visible: { type: 'boolean' }, opacity: { type: 'number', minimum: 0, maximum: 100 },
      blend_mode: { type: 'string', enum: BLEND }, locked: { type: 'boolean' }, clipping_mask: { type: 'boolean' },
    }),
  },
  {
    name: 'arrange_layer',
    description: 'Move a layer up or down in the stacking order (within its group).',
    inputSchema: obj({ layer: layerRef, to: { type: 'string', enum: ['up', 'down', 'top', 'bottom'] } }, ['to']),
  },
  {
    name: 'organize_layers',
    description: 'group: put layers into a new group. ungroup: dissolve groups. merge: merge layers into one pixel layer. duplicate: copy layers. delete: remove layers.',
    inputSchema: obj({ action: { type: 'string', enum: ['group', 'ungroup', 'merge', 'duplicate', 'delete'] }, layers: layerList, name: { type: 'string', description: 'Name for the new group (group only)' } }, ['action', 'layers']),
  },
  {
    name: 'text',
    description: 'Create a new editable text layer, or edit an existing text layer when "layer" is given. x/y is the top-left of the text box (for align=center, x is the center line; for align=right, the right edge). Use \\n for line breaks.',
    inputSchema: obj({
      layer: { ...layerRef, description: 'Existing text layer to edit (omit to create a new one)' },
      text: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' },
      size: { type: 'number', minimum: 4, maximum: 2000, description: 'Font size in px (default 48)' }, color: color('Text color (default black)'),
      font: { type: 'string', description: 'Font family, e.g. "Microsoft YaHei", "SimHei", "Arial", "Georgia" (default Microsoft YaHei)' },
      bold: { type: 'boolean' }, italic: { type: 'boolean' }, align: { type: 'string', enum: ['left', 'center', 'right'] },
      line_height: { type: 'number', description: 'Multiple of font size, default 1.25' }, letter_spacing: { type: 'number', description: 'px' }, name: { type: 'string' },
      underline: { type: 'boolean' }, strikethrough: { type: 'boolean' },
      vertical: { type: 'boolean', description: 'Vertical text: columns run right-to-left, x is the centre of the first column; align left/center/right means top/middle/bottom' },
      box_width: { type: 'number', description: 'Paragraph text box width in px (with box_height); x,y become the box top-left and text wraps. 0 = point text' },
      box_height: { type: 'number', description: 'Paragraph text box height in px; overflow is hidden' },
      warp: { type: 'string', enum: ['none', 'arc', 'arcLower', 'arcUpper', 'arch', 'bulge', 'flag', 'wave', 'fish', 'rise'], description: 'Text warp style' },
      warp_bend: { type: 'number', description: 'Warp bend -100..100, default 50' },
    }),
  },
  {
    name: 'draw_shape',
    description: 'Draw a shape. By default it goes on a new layer; pass "layer" to draw on an existing pixel layer. rect/rounded_rect/ellipse/triangle/polygon/star/heart/arrow use x,y,width,height as the bounding box; line goes from (x,y) to (x2,y2).',
    inputSchema: obj({
      shape: { type: 'string', enum: ['rect', 'rounded_rect', 'ellipse', 'triangle', 'polygon', 'star', 'heart', 'arrow', 'line'] },
      x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' }, x2: { type: 'number' }, y2: { type: 'number' },
      fill: color('Fill color; omit or "none" for no fill'), stroke: color('Outline color; omit for no outline'), stroke_width: { type: 'number', default: 4 },
      corner_radius: { type: 'number', default: 24 }, sides: { type: 'integer', minimum: 3, maximum: 24, default: 5, description: 'polygon sides / star points' },
      inner_ratio: { type: 'number', minimum: 5, maximum: 95, default: 50, description: 'star inner radius in percent' },
      opacity: { type: 'number', minimum: 0, maximum: 100, default: 100 }, layer: layerRef, name: { type: 'string' },
    }, ['shape', 'x', 'y']),
  },
  {
    name: 'brush_stroke',
    description: 'Paint a freehand stroke through the given points on a pixel layer (respects the current selection). Use erase=true to erase instead.',
    inputSchema: obj({
      points: { type: 'array', items: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 }, minItems: 1, description: '[[x,y],[x,y],...]' },
      size: { type: 'number', default: 20 }, color: color('Brush color (default black)'), hardness: { type: 'number', minimum: 0, maximum: 100, default: 80 },
      opacity: { type: 'number', minimum: 0, maximum: 100, default: 100 }, erase: { type: 'boolean', default: false }, layer: layerRef,
    }, ['points']),
  },
  {
    name: 'fill',
    description: 'Fill the current selection (or the whole layer if there is no selection) on a pixel layer with a solid color or a gradient.',
    inputSchema: obj({
      layer: layerRef, color: color('Solid fill color'),
      gradient: obj({ type: { type: 'string', enum: ['linear', 'radial'], default: 'linear' }, colors: { type: 'array', items: { type: 'string' }, minItems: 2 }, from: point, to: point }, ['colors', 'from', 'to']),
      opacity: { type: 'number', minimum: 0, maximum: 100, default: 100 }, blend_mode: { type: 'string', enum: BLEND },
    }),
  },
  {
    name: 'place_image',
    description: 'Place an image file as a new layer. Without width/height it keeps its size (shrunk to fit if larger than the canvas) and is centered unless x/y are given.',
    inputSchema: obj({ path: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' }, name: { type: 'string' } }, ['path']),
  },
  {
    name: 'select_region',
    description: 'Create or change the selection. Most edits (fill, brush, effects, delete, content-aware fill) apply only inside it. rect/ellipse use x,y,width,height; polygon uses points; magic_wand picks similar connected pixels at x,y; color_range selects a color everywhere; layer_alpha selects a layer\'s non-transparent pixels; all/none/invert need nothing else.',
    inputSchema: obj({
      shape: { type: 'string', enum: ['rect', 'ellipse', 'polygon', 'magic_wand', 'color_range', 'layer_alpha', 'all', 'none', 'invert'] },
      x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' },
      points: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
      color: color('For color_range'), tolerance: { type: 'number', minimum: 0, maximum: 255, default: 32 }, contiguous: { type: 'boolean', default: true },
      sample_all_layers: { type: 'boolean', default: true }, layer: layerRef,
      mode: { type: 'string', enum: ['new', 'add', 'subtract', 'intersect'], default: 'new' }, feather: { type: 'number', minimum: 0, maximum: 250, default: 0 },
    }, ['shape']),
  },
  {
    name: 'delete_selected_pixels',
    description: 'Erase the pixels inside the current selection on a layer (requires a selection).',
    inputSchema: obj({ layer: layerRef }),
  },
  {
    name: 'content_aware_fill',
    description: 'Remove what is inside the current selection and fill it from the surrounding image (requires a selection). Select a little beyond the object for best results. Takes a few seconds for large areas.',
    inputSchema: obj({ layer: layerRef }),
  },
  {
    name: 'list_effects',
    description: 'List every adjustment (color/tone) and filter with its parameter keys, ranges and defaults. Call before apply_effect or add_adjustment_layer.',
    inputSchema: obj({}),
  },
  {
    name: 'apply_effect',
    description: 'Apply an adjustment or filter to a pixel layer (inside the selection if there is one). Use names and parameter keys from list_effects; missing parameters use defaults.',
    inputSchema: obj({ effect: { type: 'string', description: 'Effect name or key from list_effects, e.g. "高斯模糊" / "blur"' }, params: { type: 'object' }, layer: layerRef }, ['effect']),
  },
  {
    name: 'add_adjustment_layer',
    description: 'Add a non-destructive adjustment layer (affects the layers below it and can be changed later). Types: brightness, levels, curves, exposure, vibrance, hueSat, colorBalance, blackWhite, photoFilter, invert, posterize, threshold, gradientMap, desaturate. If there is a selection it becomes the layer mask.',
    inputSchema: obj({ type: { type: 'string' }, params: { type: 'object' }, name: { type: 'string' } }, ['type']),
  },
  {
    name: 'transform_layer',
    description: 'Move, scale, rotate or flip a layer. Moving keeps text layers editable and also works on groups. Scaling/rotation is around the layer content center; if a selection exists only the selected pixels are transformed. Scaling or rotating a text layer turns it into pixels.',
    inputSchema: obj({
      layer: layerRef, move_x: { type: 'number' }, move_y: { type: 'number' },
      scale: { type: 'number', description: 'Uniform scale in percent' }, scale_x: { type: 'number' }, scale_y: { type: 'number' },
      rotate: { type: 'number', description: 'Degrees, clockwise' }, flip_horizontal: { type: 'boolean' }, flip_vertical: { type: 'boolean' },
    }),
  },
  {
    name: 'align_layers',
    description: 'Align layers. relative_to: "auto" (selection if any, else the selected layers when several, else the canvas), "canvas", "selection" or "layers".',
    inputSchema: obj({
      layers: layerList, align: { type: 'string', enum: ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'] },
      relative_to: { type: 'string', enum: ['auto', 'canvas', 'selection', 'layers'], default: 'auto' },
    }, ['align']),
  },
  {
    name: 'distribute_layers',
    description: 'Distribute 3 or more layers evenly. The two outermost layers stay put. hspace/vspace make the gaps between layers equal.',
    inputSchema: obj({ layers: layerList, mode: { type: 'string', enum: ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom', 'hspace', 'vspace'] } }, ['layers', 'mode']),
  },
  {
    name: 'set_layer_style',
    description: 'Set layer effects (non-destructive). Pass an object to turn an effect on/update it, or {"enabled": false} to turn it off. Fields: color (hex), opacity (0-100), size (px), distance (px), angle (deg), position (outside|inside|center, stroke only), color1/color2 (gradient_overlay).',
    inputSchema: obj({
      layer: layerRef,
      drop_shadow: { type: 'object', description: 'Effect settings; {"enabled": false} turns it off' }, outer_glow: { type: 'object', description: 'Effect settings; {"enabled": false} turns it off' }, inner_shadow: { type: 'object', description: 'Effect settings; {"enabled": false} turns it off' }, inner_glow: { type: 'object', description: 'Effect settings; {"enabled": false} turns it off' },
      stroke: { type: 'object', description: 'Effect settings; {"enabled": false} turns it off' }, color_overlay: { type: 'object', description: 'Effect settings; {"enabled": false} turns it off' }, gradient_overlay: { type: 'object', description: 'Effect settings; {"enabled": false} turns it off' },
      clear_all: { type: 'boolean', description: 'Remove all effects first' },
    }),
  },
  {
    name: 'image_operation',
    description: 'Whole-image operations. resize: scale the image (give width and/or height; aspect kept if only one). canvas_size: change canvas without scaling (anchor). crop: keep x,y,width,height. trim: remove transparent edges. rotate: by degrees (clockwise). flip_horizontal / flip_vertical: mirror the whole canvas.',
    inputSchema: obj({
      operation: { type: 'string', enum: ['resize', 'canvas_size', 'crop', 'trim', 'rotate', 'flip_horizontal', 'flip_vertical'] },
      width: { type: 'integer' }, height: { type: 'integer' }, x: { type: 'integer' }, y: { type: 'integer' }, degrees: { type: 'number' },
      anchor: { type: 'string', enum: ['center', 'top-left', 'top', 'top-right', 'left', 'right', 'bottom-left', 'bottom', 'bottom-right'], default: 'center' },
    }, ['operation']),
  },
  {
    name: 'history',
    description: 'Undo/redo steps, list the history, or jump to a history index. Every tool call is recorded and can be undone.',
    inputSchema: obj({ action: { type: 'string', enum: ['undo', 'redo', 'list', 'jump'] }, steps: { type: 'integer', minimum: 1, default: 1 }, index: { type: 'integer' } }, ['action']),
  },
  {
    name: 'actions',
    description: 'List or play the user\'s recorded actions (macros) from the Actions panel.',
    inputSchema: obj({ action: { type: 'string', enum: ['list', 'run'] }, name: { type: 'string' } }, ['action']),
  },
];
