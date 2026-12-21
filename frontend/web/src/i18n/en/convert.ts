/**
 * English source text for the convert namespace. Keys are prefixed with `convert.`.
 * "Convert to code": a diagram drawn by hand on the board, written as diagram code.
 */
export default {
  /** shown in the code panel after converting; the numbers are counts */
  'convert.summary': 'Shapes: {nodes} · Connections: {edges} · Groups: {groups}',
  /** {items} is a list such as "Text boxes (2), Pictures (1)" */
  'convert.leftOut': 'Left out, and kept on the board as they are: {items}',
  'convert.nothingLeftOut': 'Nothing was left out.',
  /** one item of the list above: {name} is one of the convert.skip… texts, {count} how many */
  'convert.skipCount': '{name} ({count})',
  'convert.skipText': 'Text boxes',
  'convert.skipFreehand': 'Freehand drawings',
  'convert.skipImage': 'Pictures',
  'convert.skipMockup': 'Mockups',
  'convert.skipLoose': 'Connectors not joined at both ends',
  'convert.skipOther': 'Other elements',
  /** button: redraw the hand-drawn diagram from the code, in its place */
  'convert.replace': 'Replace drawing',
  'convert.replaceTip': 'Redraw the drawing from this code, in the same place. Undo brings the drawing back.',
  'convert.copy': 'Copy code',
  'convert.copyTip': 'Copy the code without changing the board',
  'convert.copied': 'Code copied',
  'convert.copyFailed': 'Could not copy: select the code and copy it yourself',
  /** label of the switch between Canvas code and Mermaid */
  'convert.format': 'Code language',
  'convert.nothing': 'Nothing to convert: draw some shapes and arrows, or select them, first.',
  /** code panel button */
  'convert.fromBoard': 'Convert drawing to code',
  'convert.fromBoardTip': 'Write the selection, or the whole board when nothing is selected, as diagram code',
  'convert.redrawn': 'Redrawn from code',
};
