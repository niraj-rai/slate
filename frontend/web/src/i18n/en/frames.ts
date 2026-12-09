/** English source text for the frames namespace. Keys are prefixed with `frames.`. */
export default {
  'frames.title': 'Frames & slides',
  // verb: start presenting
  'frames.present': 'Present',
  'frames.presentFromFirst': 'Present from the first frame',
  'frames.presentFromThis': 'Present from this frame',
  // {key} is the frame tool's shortcut
  'frames.empty': 'Frames are your slides. Pick the frame tool ({key}) and drag around content, then present them in order.',
  'frames.addFrame': 'Add a frame',
  // placeholder name of an unnamed frame
  'frames.frameN': 'Frame {n}',
  'frames.moveEarlier': 'Move earlier',
  'frames.moveLater': 'Move later',
  // {arrows}, {f} and {esc} are keyboard keys
  'frames.hint': 'Slide order follows this list. While presenting: {arrows} or Space to move, {f} for full screen, {esc} to exit, drag for the laser pointer.',
} satisfies Record<string, string>;
