/** English source text for the canvas namespace (the canvas and its quick actions, plus messages from the store and imports). Keys are prefixed with `canvas.`. */
export default {
  // shape picker after dragging a connector into empty space
  'canvas.addConnected': 'Add connected',
  // {n} is the number key that picks the shape
  'canvas.pickShape': '{shape} ({n})',
  'canvas.shapeRectangle': 'Rectangle',
  'canvas.shapeEllipse': 'Ellipse',
  // the diamond shape, as used in flowcharts
  'canvas.shapeDecision': 'Decision',
  // the cylinder shape
  'canvas.shapeDatabase': 'Database',
  'canvas.shapeSticky': 'Sticky note',
  'canvas.shapeText': 'Text',

  // + handles around a selected shape ({key} is the keyboard shortcut)
  'canvas.addConnectedRight': 'Add connected shape right ({key})',
  'canvas.addConnectedLeft': 'Add connected shape left ({key})',
  'canvas.addConnectedUp': 'Add connected shape up ({key})',
  'canvas.addConnectedDown': 'Add connected shape down ({key})',
  'canvas.addConnectedTip': 'Click: add the same shape. Shift-click: choose a shape. Drag: connect to another shape, or drop on empty space.',

  // floating toolbar above the selection
  'canvas.changeToRectangle': 'Change to rectangle',
  'canvas.changeToEllipse': 'Change to ellipse',
  'canvas.changeToDiamond': 'Change to diamond',
  'canvas.changeToCylinder': 'Change to cylinder',
  'canvas.noFill': 'No fill',
  // {color} is a colour code such as #ffc9c9
  'canvas.fillColor': 'Fill {color}',
  // opens the style sheet (noun)
  'canvas.style': 'Style',
  // text actions: colour, bold, italic, underline, strikethrough and size of the selected text
  'canvas.textActions': 'Text formatting',
  'canvas.textColor': 'Text color',
  // {color} is a colour code such as #1e1e1e
  'canvas.textColorValue': 'Text color {color}',
  'canvas.duplicate': 'Duplicate ({key})',
  'canvas.lock': 'Lock ({key})',
  'canvas.unlock': 'Unlock ({key})',
  // {key} is the Delete key
  'canvas.delete': 'Delete ({key})',

  // files dropped or opened
  'canvas.unsupportedFile': 'Unsupported file',
  'canvas.boardFromPicture': 'Added the board kept in that picture, ready to edit.',
  'canvas.couldNotReadImage': 'Could not read image',

  // boards
  'canvas.untitledBoard': 'Untitled board',
  'canvas.myFirstBoard': 'My first board',
  'canvas.sharedBoard': 'Shared board',
  // name of a board imported from a share link
  'canvas.sharedBoardName': '{name} (shared)',
  'canvas.sharedBoardAdded': 'Shared board added to your boards',
  'canvas.shareLinkBroken': 'This share link is broken or incomplete',
  'canvas.failedSaveBoard': 'Failed to save board',
  'canvas.failedSaveProfile': 'Failed to save profile',
  'canvas.failedSaveThemes': 'Failed to save themes',
  'canvas.failedSaveLibrary': 'Failed to save library',

  // imports: pasted links
  'canvas.importingExcalidraw': 'Importing from Excalidraw…',
  'canvas.importingDrawio': 'Importing from draw.io…',
  'canvas.importedMermaid': 'Imported Mermaid diagram',

  // imports: draw.io
  'canvas.drawioDiagram': 'draw.io diagram',
  'canvas.drawioEmpty': 'The draw.io diagram is empty.',
  'canvas.importedDrawio_one': 'Imported {count} element from draw.io',
  'canvas.importedDrawio_other': 'Imported {count} elements from draw.io',
  // {pages} pages became {pages} boards
  'canvas.importedDrawioPages_one': 'Imported {count} element from draw.io ({pages} pages → {pages} boards)',
  'canvas.importedDrawioPages_other': 'Imported {count} elements from draw.io ({pages} pages → {pages} boards)',

  // imports: Excalidraw
  'canvas.importedFromExcalidraw': 'Imported from Excalidraw',
  'canvas.excalidrawRoom': 'Excalidraw room',
  'canvas.excalidrawDrawing': 'Excalidraw drawing',
  'canvas.excalidrawEmpty': 'The Excalidraw drawing is empty.',
  'canvas.importedExcalidraw_one': 'Imported {count} element from Excalidraw',
  'canvas.importedExcalidraw_other': 'Imported {count} elements from Excalidraw',
  // {missing} is canvas.imagesUnavailable
  'canvas.importedExcalidrawMissing_one': 'Imported {count} element from Excalidraw ({missing})',
  'canvas.importedExcalidrawMissing_other': 'Imported {count} elements from Excalidraw ({missing})',
  'canvas.imagesUnavailable_one': '{count} image unavailable',
  'canvas.imagesUnavailable_other': '{count} images unavailable',

  // imports: Miro
  'canvas.miroEmpty': 'The Miro board is empty, or has nothing that can be imported.',
  'canvas.importedMiro_one': 'Imported {count} element from Miro',
  'canvas.importedMiro_other': 'Imported {count} elements from Miro',
  // {notes} is a comma-separated list of canvas.miroPlaceholders / canvas.miroSkippedLines
  'canvas.importedMiroApprox_one': 'Imported {count} element from Miro (approximated: {notes})',
  'canvas.importedMiroApprox_other': 'Imported {count} elements from Miro (approximated: {notes})',
  // {type} is a Miro item type as Miro names it (e.g. “card”), left in English
  'canvas.miroPlaceholders_one': '{count} {type}',
  'canvas.miroPlaceholders_other': '{count} {type}s',
  'canvas.miroSkippedLines_one': '{count} unattached line skipped',
  'canvas.miroSkippedLines_other': '{count} unattached lines skipped',

  // imports: Eraser
  'canvas.eraserDiagram': 'Eraser diagram',
  'canvas.eraserNoCode': 'Paste the diagram code from Eraser’s code editor.',
  'canvas.eraserNothing': 'Nothing to draw — is this Eraser diagram code?',
  'canvas.lineError': 'Line {line}: {message}',
  'canvas.importedEraser_one': 'Imported {count} element from Eraser',
  'canvas.importedEraser_other': 'Imported {count} elements from Eraser',
  // {diagrams} diagrams became {diagrams} boards
  'canvas.importedEraserBoards_one': 'Imported {count} element from Eraser ({diagrams} diagrams → {diagrams} boards)',
  'canvas.importedEraserBoards_other': 'Imported {count} elements from Eraser ({diagrams} diagrams → {diagrams} boards)',
  // {message} is the import message above; {list} names Eraser features that were dropped
  'canvas.notCarriedOver': '{message} — not carried over: {list}',

  // context menu (right-click, long press): its name for screen readers, on a selection or on empty canvas
  'canvas.menuSelection': 'Selection actions',
  'canvas.menuCanvas': 'Canvas actions',
  // context-menu submenu with the align and distribute commands
  'canvas.menuAlign': 'Align and distribute',
  // the Paste command couldn't read the system clipboard (the browser refused)
  'canvas.pasteBlocked': 'Couldn’t read the clipboard. Paste with the keyboard (⌘V or Ctrl+V) instead.',
  'canvas.nothingToPaste': 'Nothing to paste',
  // shown the first time a pen or stylus touches the board
  'canvas.penModeOn': 'Pen mode on: the pen draws, one finger pans, two fingers pan and zoom',
  'canvas.shapeRecognised': 'Turned into a shape: {kind}',
  'canvas.penModeOff': 'Pen mode off: fingers draw again',
  // auto-layout: the button above a selection, its menu ({dir} is one of the two directions) and what it reports
  'canvas.autoLayout': 'Auto-layout',
  'canvas.autoLayoutTip': 'Tidy the selection, or the whole board when nothing is selected',
  'canvas.layoutAuto': 'Auto: keep its direction',
  'canvas.layoutVertical': 'Top to bottom',
  'canvas.layoutHorizontal': 'Left to right',
  'canvas.layoutAutoDone': 'Tidied, in the direction it already flows',
  'canvas.layoutDone': 'Laid out: {dir}',
  'canvas.layoutNothing': 'Nothing to lay out. Join shapes with arrows, or select a diagram or some shapes.',
  'canvas.layoutFixed': 'This kind of diagram has a set layout, so it was left as it is.',
} satisfies Record<string, string>;
