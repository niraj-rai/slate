/**
 * English source text for accessibility: screen-reader names and announcements, the canvas
 * keyboard help, the elements list and the Position & size fields. Keys are prefixed with `a11y.`.
 */
export default {
  // first Tab stop: jumps to the canvas
  'a11y.skipToCanvas': 'Skip to canvas',
  // name of the main landmark (the whiteboard area)
  'a11y.board': 'Board',
  // the canvas, as read by screen readers; canvasRole replaces "application"
  'a11y.canvas': 'Canvas',
  'a11y.canvasRole': 'whiteboard',
  'a11y.canvasHelp':
    'Tab and Shift+Tab move between elements. Arrow keys move the selection, Shift for bigger steps. Command or Control with arrow keys resizes it. Enter edits the label. Alt with an arrow key adds a connected shape; Alt+Shift with an arrow key connects to the nearest shape that way. To add a shape, press its letter, such as R for rectangle, then Enter. Alt+Shift+E opens a list of all elements. Escape clears the selection.',

  // element kinds, as announced
  'a11y.kindRectangle': 'Rectangle',
  'a11y.kindDiamond': 'Diamond',
  'a11y.kindTriangle': 'Triangle',
  'a11y.kindEllipse': 'Ellipse',
  'a11y.kindDatabase': 'Database',
  'a11y.kindArrow': 'Arrow',
  'a11y.kindLine': 'Line',
  'a11y.kindDrawing': 'Drawing',
  'a11y.kindText': 'Text',
  'a11y.kindSticky': 'Sticky note',
  'a11y.kindFrame': 'Frame',
  'a11y.kindIcon': 'Icon',
  'a11y.kindImage': 'Image',

  // pieces of an element's description, e.g. "Rectangle “API”, at 120, 80, 160 wide by 80 high"
  'a11y.named': '{kind} “{label}”',
  'a11y.fromTo': 'from {from} to {to}',
  'a11y.at': 'at {x}, {y}',
  'a11y.size': '{w} wide by {h} high',
  'a11y.connections': 'connections: {count}',
  'a11y.locked': 'locked',
  // an arrow end that isn't attached to anything
  'a11y.nothing': 'nothing',
  'a11y.nothingSelected': 'Nothing selected',
  'a11y.manySelected': 'Elements selected: {count}',
  // where the selected element is in reading order
  'a11y.position': '{n} of {total}',
  'a11y.noShape': 'No shape in that direction',
  'a11y.connected': 'Connected {from} to {to}',
  'a11y.toolPicked': '{tool} tool. Press Enter to place one in the middle of the view.',
  'a11y.deleted': 'Elements deleted: {count}',

  // the elements list panel
  'a11y.elementsList': 'Elements list',
  'a11y.elementsOnBoard': 'Elements on the board',
  'a11y.connectSelected': 'Connect selected',
  'a11y.connectSelectedTip': 'Draw an arrow from the first selected shape to the second',
  'a11y.deleteSelected': 'Delete selected',
  'a11y.elementsEmpty': 'The board is empty. Pick a tool, such as R for rectangle, then press Enter on the canvas to place it.',
  'a11y.elementsHint': 'Up and Down move through the list; Enter selects, with Shift to add to the selection. Delete removes the selection. To move or resize it, go back to the canvas and use the arrow keys.',

  // Position & size fields in the style panel
  'a11y.positionSize': 'Position & size',
  'a11y.x': 'X',
  'a11y.y': 'Y',
  'a11y.width': 'Width',
  'a11y.height': 'Height',
  'a11y.widthShort': 'W',
  'a11y.heightShort': 'H',
  'a11y.angle': 'Angle',

  // single-letter shortcuts can be switched off (main menu → View)
  'a11y.singleKeysOff': 'Turn off single-key shortcuts',
  'a11y.singleKeysOn': 'Turn on single-key shortcuts',
  'a11y.singleKeysOnToast': 'Single-key shortcuts are on.',
  'a11y.singleKeysOffToast': 'Single-key shortcuts now work only while the canvas has focus.',

  // rows in Help → Keyboard shortcuts
  'a11y.helpResize': 'Resize (×10 with Shift)',
  'a11y.helpConnectNearest': 'Connect to the nearest shape that way',
  'a11y.helpNextShape': 'Next / previous shape (canvas focused)',
  'a11y.helpPlace': 'Place the current shape (canvas focused)',
  'a11y.helpPan': 'Pan (canvas focused, nothing selected)',

  // names of fields and buttons that show no text of their own
  'a11y.boardName': 'Board name',
  'a11y.shareLink': 'Share link',
  'a11y.mermaidCode': 'Mermaid code',
  'a11y.eraserCode': 'Eraser code',
  'a11y.diagramType': 'Diagram type',
  'a11y.boardLink': 'Board link',
  'a11y.strokeThin': 'Thin',
  'a11y.strokeBold': 'Bold',
  'a11y.strokeExtraBold': 'Extra bold',
  'a11y.strokeSolid': 'Solid',
  'a11y.strokeDashed': 'Dashed',
  'a11y.strokeDotted': 'Dotted',
  'a11y.startArrowhead': 'Start arrowhead',
  'a11y.endArrowhead': 'End arrowhead',

  // command palette entries
  'action.panel.elements': 'Toggle elements list',
  'action.singleKeys': 'Turn single-key shortcuts on or off',
} satisfies Record<string, string>;
