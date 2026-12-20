/** English source text for the style namespace. Keys are prefixed with `style.`. */
export default {
  // panel heading (the phone/tablet sheet)
  'style.title': 'Style',
  'style.customColor': 'Custom color',

  // section headings
  'style.stroke': 'Stroke',
  'style.background': 'Background',
  'style.fill': 'Fill',
  'style.strokeWidth': 'Stroke width',
  'style.strokeStyle': 'Stroke style',
  'style.penStyle': 'Pen style',
  'style.sloppiness': 'Sloppiness',
  'style.edges': 'Edges',
  'style.arrowheads': 'Arrowheads',
  'style.routing': 'Routing',
  'style.font': 'Font',
  'style.fontSize': 'Font size',
  'style.textAlign': 'Text align',
  'style.verticalAlign': 'Vertical align',
  'style.iconColor': 'Icon color',
  'style.opacity': 'Opacity',
  'style.layers': 'Layers',
  'style.align': 'Align',
  'style.actions': 'Actions',
  'style.textColor': 'Text color',
  'style.format': 'Format',

  // collapsible groups of the panel
  'style.sectionStyle': 'Style',
  'style.sectionText': 'Text',
  'style.sectionArrange': 'Arrange',
  // shown when the selected elements have different values for a setting
  'style.mixed': 'Mixed',

  // text formatting toggles
  'style.bold': 'Bold',
  'style.italic': 'Italic',
  'style.underline': 'Underline',
  'style.strikethrough': 'Strikethrough',

  // fill styles
  'style.fillHachure': 'Hachure',
  'style.fillCrossHatch': 'Cross-hatch',
  'style.fillSolid': 'Solid',
  'style.fillNone': 'None',
  'style.strokeNone': 'No stroke',
  'style.noStrokeHint': 'No stroke: pick a stroke colour to change this',

  // pen styles (freehand drawing)
  'style.penSmooth': 'Smooth',
  'style.penSmoothHint': 'Even, smooth marker line',
  'style.penInk': 'Ink',
  'style.penInkHint': 'Pressure-sensitive ink',
  'style.penBrush': 'Brush',
  'style.penBrushHint': 'Expressive tapered brush',
  'style.shapeRecognition': 'Shape recognition',
  'style.shapeRecognitionHint': 'A box, circle or arrow drawn with the pen snaps to a neat shape; hold still at the end to snap a line or a small mark',

  // sloppiness levels: Clean / Architect / Artist / Cartoonist are names of drawing styles
  'style.sloppyClean': 'Clean — precise, smooth geometry',
  'style.sloppyArchitect': 'Architect — straight, lightly hand-drawn',
  'style.sloppyArtist': 'Artist — sketchy',
  'style.sloppyCartoonist': 'Cartoonist — very sketchy',
  'style.levelClean': 'Clean',
  'style.levelArchitect': 'Architect',
  'style.levelArtist': 'Artist',
  'style.levelCartoonist': 'Cartoonist',

  // rectangle corners
  'style.edgesSharp': 'Sharp',
  'style.edgesRound': 'Round',

  // arrowhead pickers; {head} is a symbol such as → or ◆
  'style.arrowheadStartTitle': 'Start',
  'style.arrowheadEndTitle': 'End',
  'style.arrowheadStart': 'start {head}',
  'style.arrowheadEnd': 'end {head}',

  // connector routing
  'style.routingStraight': 'Straight',
  'style.routingElbow': 'Elbow',
  'style.routingCurved': 'Curved',

  // font families: handwriting, sans-serif, monospace
  'style.fontHand': 'Hand',
  'style.fontSans': 'Sans',
  'style.fontCode': 'Code',

  // font size abbreviations: small, medium, large, extra large
  'style.sizeS': 'S',
  'style.sizeM': 'M',
  'style.sizeL': 'L',
  'style.sizeXL': 'XL',

  'style.vAlignTop': 'Top',
  'style.vAlignMiddle': 'Middle',
  'style.vAlignBottom': 'Bottom',

  // icon colour: the brand's own colour, or the stroke colour
  'style.iconColorBrand': 'Brand',
  'style.iconColorStroke': 'Stroke',

  // layer order; {shortcut} is a key combination
  'style.sendToBack': 'Send to back ({shortcut})',
  'style.sendBackward': 'Send backward ({shortcut})',
  'style.bringForward': 'Bring forward ({shortcut})',
  'style.flipDirection': 'Flip direction ({shortcut})',
  'style.bringToFront': 'Bring to front ({shortcut})',

  'style.alignLeft': 'Align left',
  'style.alignCenter': 'Align center',
  'style.alignRight': 'Align right',
  'style.alignTop': 'Align top',
  'style.alignMiddle': 'Align middle',
  'style.alignBottom': 'Align bottom',
  'style.distributeH': 'Distribute horizontally',
  'style.distributeV': 'Distribute vertically',

  // actions on the selection; {shortcut} is a key combination
  'style.duplicate': 'Duplicate ({shortcut})',
  'style.linkEdit': 'Link: {url} (click to edit)',
  'style.linkAdd': 'Add link (Ctrl/Cmd-click a linked shape to open it)',
  'style.linkPrompt': 'Link URL (leave empty to remove)',
  'style.delete': 'Delete ({shortcut})',
  'style.group': 'Group ({shortcut})',
  'style.ungroup': 'Ungroup ({shortcut})',
  'style.lock': 'Lock / unlock ({shortcut})',
  'style.addToLibrary': 'Add to library',
  'style.addedToLibrary': 'Added to library',
  // default name of a saved library item
  'style.libraryItemName': 'Item {n}',
} satisfies Record<string, string>;
