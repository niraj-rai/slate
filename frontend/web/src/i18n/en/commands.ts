/**
 * English source text for find on canvas (`find.`), the command palette (`palette.`), its action
 * groups (`group.`) and every action it lists (`action.<action id>`).
 */
export default {
  // find on canvas
  'find.open': 'Find on board',
  'find.label': 'Find on board',
  'find.placeholder': 'Find text on the board…',
  'find.count': '{n} of {m}',
  'find.none': 'No results',
  'find.previous': 'Previous match (Shift+Enter)',
  'find.next': 'Next match (Enter)',
  'find.select': 'Select match (⌘Enter)',
  'find.close': 'Close (Esc)',

  // command palette
  'palette.open': 'Command palette',
  'palette.label': 'Command palette',
  'palette.placeholder': 'Type a command…',
  'palette.recent': 'Recent',
  'palette.all': 'All commands',
  'palette.empty': 'No matching commands',
  'palette.needsSelection': 'Select something first',
  'palette.hint': '↑↓ to move · Enter to run · Esc to close',

  // action groups
  'group.tools': 'Tools',
  'group.edit': 'Edit',
  'group.text': 'Text',
  'group.arrange': 'Arrange',
  'group.view': 'View',
  'group.panels': 'Panels',
  'group.file': 'File',
  'group.theme': 'Theme',
  'group.present': 'Present',
  'group.templates': 'Templates',
  'group.help': 'Help',

  // tools
  'action.tool.selection': 'Select tool',
  'action.tool.hand': 'Hand tool (pan)',
  'action.tool.rectangle': 'Rectangle',
  'action.tool.diamond': 'Diamond',
  'action.tool.ellipse': 'Ellipse',
  'action.tool.cylinder': 'Database / cylinder',
  'action.tool.arrow': 'Arrow',
  'action.tool.line': 'Line',
  'action.tool.freedraw': 'Pen (draw)',
  'action.tool.text': 'Text',
  'action.tool.sticky': 'Sticky note',
  'action.tool.frame': 'Frame',
  'action.tool.eraser': 'Eraser',
  'action.tool.laser': 'Laser pointer',
  'action.tool.lock': 'Keep tool active',
  'action.insertImage': 'Insert image…',

  // edit
  'action.undo': 'Undo',
  'action.redo': 'Redo',
  'action.selectAll': 'Select all',
  'action.duplicate': 'Duplicate',
  'action.copy': 'Copy',
  'action.cut': 'Cut',
  'action.delete': 'Delete',
  'action.group': 'Group',
  'action.ungroup': 'Ungroup',
  'action.lock': 'Lock / unlock',
  'action.text.bold': 'Bold',
  'action.text.italic': 'Italic',
  'action.text.underline': 'Underline',
  'action.text.strikethrough': 'Strikethrough',
  'action.editText': 'Edit text',

  // arrange
  'action.bringForward': 'Bring forward',
  'action.bringToFront': 'Bring to front',
  'action.sendBackward': 'Send backward',
  'action.sendToBack': 'Send to back',
  'action.align.left': 'Align left',
  'action.align.hcenter': 'Align centre',
  'action.align.right': 'Align right',
  'action.align.top': 'Align top',
  'action.align.vcenter': 'Align middle',
  'action.align.bottom': 'Align bottom',
  'action.distribute.h': 'Distribute horizontally',
  'action.distribute.v': 'Distribute vertically',

  // view
  'action.zoomIn': 'Zoom in',
  'action.zoomOut': 'Zoom out',
  'action.zoomReset': 'Reset zoom to 100%',
  'action.zoomFit': 'Zoom to fit',
  'action.zoomSelection': 'Zoom to selection',
  'action.grid': 'Toggle grid',
  'action.minimap': 'Toggle minimap',
  'action.animations': 'Pause or play animations',
  'action.autoAnimate': 'Animate board (arrows and lines on / off)',
  'action.snap': 'Toggle snap to grid',
  'action.darkMode': 'Toggle dark mode',
  'action.find': 'Find on board',

  // panels
  'action.panel.code': 'Toggle diagram as code',
  'action.panel.ai': 'Toggle Copilot',
  'action.panel.library': 'Toggle icons & library',
  'action.panel.frames': 'Toggle frames & slides',
  'action.panel.elements': 'Toggle elements list',
  'action.singleKeys': 'Turn single-key shortcuts on or off',
  'action.help': 'Help & shortcuts',

  // file
  'action.newBoard': 'New board',
  'action.myBoards': 'My boards',
  'action.openFile': 'Open file…',
  'action.save': 'Save to file',
  'action.cloudOpen': 'Open from cloud…',
  'action.cloudSave': 'Save to cloud…',
  'action.export': 'Export image…',
  'action.share': 'Share…',
  'action.import.mermaid': 'Import Mermaid…',
  'action.import.excalidraw': 'Import from Excalidraw…',
  'action.import.drawio': 'Import from draw.io…',
  'action.import.miro': 'Import from Miro…',
  'action.import.eraser': 'Import from Eraser.io…',
  'action.clear': 'Clear board',

  // theme
  'action.canvasTheme': 'Canvas & shape theme…',
  'action.appTheme': 'Application theme…',
  'action.sketchy': 'Make whole board sketchy',
  'action.clean': 'Make whole board clean',

  // present, templates, help
  'action.present': 'Start presentation',
  'action.templates': 'Browse templates…',
  'action.template': 'Insert template: {name}',
  'action.tour': 'Take the tour',
  'action.guide': 'Open the diagram guide',
  'action.panel.explain': 'Explain this diagram',
  'action.paste': 'Paste',
  // a switch: with a pen or stylus, only the pen draws and fingers pan
  'action.penMode': 'Pen mode (only the pen draws)',
} satisfies Record<string, string>;
