/**
 * English source text for the help namespace. Keys are prefixed with `help.`.
 * The Help center: getting started, keyboard shortcuts, diagram code and tips.
 * {key} placeholders are keyboard shortcuts; diagram code examples stay in English.
 */
export default {
  'help.title': 'Help',
  'help.tabStart': 'Getting started',
  'help.tabShortcuts': 'Keyboard shortcuts',
  'help.tabSyntax': 'Diagram code',
  'help.tabTips': 'Tips & tricks',
  'help.takeTour': 'Take the tour',

  // getting started
  'help.lead': '{product} is a whiteboard for sketching, diagramming and presenting — with diagrams-as-code and Copilot.',
  /** verb: draw on the canvas */
  'help.startDraw': 'Draw',
  'help.startDrawDesc': 'Pick a tool from the toolbar (or press its letter) and drag on the canvas.',
  /** verb: connect shapes with arrows */
  'help.startConnect': 'Connect',
  'help.startConnectDesc': 'Use the arrow tool and drag from shape to shape. Arrows follow the shapes.',
  'help.startAi': 'Generate with AI',
  'help.startAiDesc': 'Describe a system, paste a whiteboard photo, or ask for a review.',
  'help.startCode': 'Diagrams as code',
  'help.startCodeDesc': 'Type or paste code (or Mermaid) to get an auto-laid-out diagram.',
  'help.startTemplates': 'Templates',
  'help.startTemplatesDesc': 'Start from architecture, AI agent, agile and planning templates.',
  'help.startPresent': 'Present & share',
  'help.startPresentDesc': 'Frames become slides. Share a link that contains the whole board.',
  'help.openAi': 'Open Copilot',
  'help.browseTemplates': 'Browse templates',
  'help.allShortcuts': 'All shortcuts',
  /** {key} is the ? key */
  'help.savedHint': 'Boards are saved automatically in this browser. Press {key} anytime to come back here.',

  // keyboard shortcuts
  'help.searchShortcuts': 'Search shortcuts…',
  'help.noShortcuts': 'No shortcuts match “{query}”.',
  'help.groupTools': 'Tools',
  'help.groupEditing': 'Editing',
  'help.groupView': 'View',
  'help.groupPanels': 'Panels & files',
  'help.groupPresenting': 'Presenting',

  'help.scSelect': 'Select',
  'help.scHand': 'Hand (pan)',
  'help.scRectangle': 'Rectangle',
  'help.scDiamond': 'Diamond',
  'help.scEllipse': 'Ellipse',
  'help.scCylinder': 'Cylinder / database',
  'help.scArrow': 'Arrow',
  'help.scLine': 'Line',
  'help.scPen': 'Pen',
  'help.scText': 'Text',
  'help.scSticky': 'Sticky note',
  'help.scFrame': 'Frame',
  'help.scEraser': 'Eraser',
  'help.scLaser': 'Laser pointer',
  'help.scKeepTool': 'Keep tool active',

  'help.scUndo': 'Undo / redo',
  'help.scCopy': 'Copy / cut / paste',
  'help.scDuplicate': 'Duplicate',
  'help.scDuplicateDrag': 'Duplicate while dragging',
  'help.scSelectAll': 'Select all',
  'help.scFind': 'Find text on the board',
  'help.scNextMatch': 'Next / previous match',
  'help.scSelectMatch': 'Select the match',
  'help.scDelete': 'Delete',
  'help.scEditText': 'Edit text of selection',
  'help.scFinishText': 'Finish editing text',
  'help.scGroup': 'Group / ungroup',
  'help.scLock': 'Lock / unlock',
  'help.scTextFormat': 'Bold / italic / underline / strikethrough the selected text',
  'help.scForward': 'Bring forward / to front',
  'help.scBackward': 'Send backward / to back',
  'help.scNudge': 'Nudge (×10 with Shift)',
  'help.scAddConnected': 'Add connected shape in a direction',
  'help.scConstrain': 'Constrain (square, 15°, axis)',
  'help.scOpenLink': 'Open a shape’s link',

  'help.scPan': 'Pan',
  'help.scPanAnyTool': 'Pan with any tool',
  'help.scBoxSelect': 'Box select',
  'help.scTouch': 'Pan / zoom on touch',
  'help.scZoom': 'Zoom',
  'help.scZoomSteps': 'Zoom in / out / 100%',
  'help.scZoomFit': 'Zoom to fit / to selection',
  'help.scGrid': 'Toggle grid',
  'help.scMinimap': 'Toggle minimap',
  'help.scDarkMode': 'Dark / light mode',

  'help.scPalette': 'Command palette',
  'help.scAi': 'Copilot',
  'help.scCode': 'Diagram as code',
  'help.scApplyCode': 'Apply diagram code',
  'help.scFormatCode': 'Format diagram code',
  'help.scSuggestions': 'Code suggestions',
  'help.scSave': 'Save to file',
  'help.scExport': 'Export image',
  'help.scHelp': 'Help & shortcuts',
  'help.scClose': 'Close dialog / deselect',

  'help.scPresent': 'Start presentation',
  'help.scSlides': 'Next / previous slide',
  'help.scFirstLast': 'First / last slide',
  'help.scFullScreen': 'Full screen',
  /** leave the presentation */
  'help.scExit': 'Exit',

  // shortcut chips with words in them; " · " separates alternatives, {cmd}/{shift} are key symbols
  'help.keysAltDrag': 'Alt + drag',
  'help.keysHoldShift': 'hold Shift',
  'help.keysCmdClick': '{cmd} + click',
  'help.keysPan': 'drag empty canvas · Space + drag · scroll',
  'help.keysPanAnyTool': 'middle or right drag · Space + drag',
  'help.keysBoxSelect': '{shift} + drag · {cmd} + drag',
  'help.keysTouch': 'one finger · two-finger pinch',
  'help.keysZoom': '{cmd} + scroll · pinch',

  // diagram code tab
  'help.syntaxIntro': 'Open the code panel with {key} and write a diagram — or paste Mermaid (flowchart, sequence, class, ER, state). Shapes are generated with automatic layout and stay editable.',

  // tips
  'help.tipConnect': 'Connect shapes',
  'help.tipConnectDesc': 'Drag an arrow from one shape onto another. It stays attached when you move either shape — drag its midpoint handle to bend it.',
  'help.tipQuick': 'Quick diagramming',
  'help.tipQuickDesc': 'Select a shape and click a blue arrow on any side to add the next connected shape (Alt+arrow keys do the same). Drag an arrow onto another shape to connect, or into empty space to pick a new shape.',
  'help.tipLabel': 'Label anything',
  'help.tipLabelDesc': 'Double-click a shape or arrow to type a label. Double-click empty canvas to add text.',
  'help.tipText': 'Diagrams from text',
  /** {example} is diagram code */
  'help.tipTextDesc': 'Press {key} and type “{example}”, or paste Mermaid. The diagram stays editable as shapes.',
  'help.tipAi': 'Let AI draw it',
  'help.tipAiDesc': 'Press {key} and describe a system, paste a whiteboard photo, or ask for a review of your design.',
  'help.tipIcons': 'Icons',
  /** {a}, {b} and {c} are diagram code */
  'help.tipIconsDesc': 'Open Icons & library from the toolbar and drag icons onto the canvas. In code, use {a}, {b} or {c}.',
  'help.tipStyle': 'Sketchy or clean',
  /** “Sketch | Clean” is the drawing-style switch in the bottom bar */
  'help.tipStyleDesc': 'Use Sketch | Clean in the bottom bar, or pick a sloppiness level per shape in the style panel.',
  'help.tipThemes': 'Themes',
  'help.tipThemesDesc': 'The palette button in the bottom bar switches the board’s theme, canvas (dots, grid, paper…) and light/dark/auto.',
  /** noun: presenting a board as slides */
  'help.tipPresent': 'Present',
  'help.tipPresentDesc': 'Add frames ({key}) around content, then Present. Frames become slides; drag the pointer for a laser.',
  'help.tipShare': 'Share',
  'help.tipShareDesc': 'Share creates a link that contains the whole board — no upload needed. Download a .xdraw file for a full backup.',
  'help.tipReuse': 'Reuse',
  'help.tipReuseDesc': 'Select shapes and use “Add to library” in the style panel to reuse them on any board.',
  'help.tipShapes': 'Neat shapes from ink',
  'help.tipShapesDesc': 'With the Draw tool, draw a rectangle, circle, diamond, triangle, line or arrow and hold still for a moment before lifting. It snaps to a shape you can resize, label and connect, and Undo brings back your ink. Turn it off with Shape recognition in the style panel.',

  // shortcuts for selecting, rotating and the context menu; {cmd}/{shift} are key symbols
  'help.scMultiSelect': 'Add to or remove from the selection',
  'help.keysMultiSelect': '{shift} + click · {cmd} + click',
  'help.scRotate': 'Rotate (15° steps with Shift)',
  'help.keysRotate': 'drag the rotate handle',
  'help.scContextMenu': 'Context menu',
  'help.keysContextMenu': 'right-click · long press · {shift}F10',
} satisfies Record<string, string>;
