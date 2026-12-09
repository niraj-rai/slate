/** English source text for the toolbar namespace. Keys are prefixed with `toolbar.`. */
export default {
  // tool names
  'toolbar.hand': 'Hand (pan)',
  'toolbar.select': 'Select',
  'toolbar.rectangle': 'Rectangle',
  'toolbar.diamond': 'Diamond',
  'toolbar.ellipse': 'Ellipse',
  'toolbar.cylinder': 'Database / cylinder',
  'toolbar.arrow': 'Arrow',
  'toolbar.line': 'Line',
  // the freehand pen tool
  'toolbar.draw': 'Draw',
  'toolbar.text': 'Text',
  'toolbar.sticky': 'Sticky note',
  'toolbar.eraser': 'Eraser',
  'toolbar.frame': 'Frame',
  'toolbar.laser': 'Laser pointer',

  // tool descriptions shown in the tooltip under the name
  'toolbar.tipHand': 'Drag to pan. Tip: with Select, just drag empty canvas; with any tool, hold Space or drag with the middle or right button.',
  'toolbar.tipSelect': 'Click to select, drag to move. Shift-click adds. Drag empty canvas to pan; Shift- or ⌘-drag to box-select.',
  'toolbar.tipRectangle': 'Drag to draw, click for a default size. Hold Shift for a square.',
  'toolbar.tipDiamond': 'Decisions in flowcharts. Hold Shift to keep proportions.',
  'toolbar.tipEllipse': 'Hold Shift for a circle.',
  'toolbar.tipCylinder': 'Databases and storage.',
  'toolbar.tipArrow': 'Drag from one shape to another — the arrow stays attached when shapes move.',
  'toolbar.tipLine': 'Straight connector without arrowheads. Hold Shift to snap to 15° angles.',
  'toolbar.tipDraw': 'Freehand pen — pressure-sensitive with a stylus.',
  'toolbar.tipText': 'Click to type. Double-click the canvas or any shape to add a label.',
  'toolbar.tipSticky': 'Click to drop a sticky note and start typing.',
  'toolbar.tipFrame': 'Group content into a frame — frames are also your presentation slides.',
  'toolbar.tipEraser': 'Drag across elements to erase them.',
  'toolbar.tipLaser': 'Point things out while presenting; the trail fades away.',

  // a tool's tooltip: its name and keyboard shortcut
  'toolbar.toolWithKey': '{tool} — {key}',
  'toolbar.keepActive': 'Keep tool active ({key})',
  'toolbar.keepActiveTip': 'When on, the tool stays selected after drawing so you can draw several shapes in a row.',
  'toolbar.insertImage': 'Insert image',
  'toolbar.insertImageTip': 'Or paste / drop an image onto the canvas.',
  'toolbar.library': 'Icons & library',
  'toolbar.libraryTip': '27,000+ icons incl. AWS, Azure, GCP and AI logos, plus your saved library items.',
  'toolbar.moreTools': 'More tools',
  // the "more tools" button while one of its hidden tools is selected
  'toolbar.moreToolsActive': '{tool} — more tools',
  'toolbar.moreToolsTip': 'Tools that don’t fit on this screen size.',
  // the laser pointer's options: next to the tool, and in the presentation bar
  'toolbar.laserOptions': 'Laser pointer',
  'toolbar.laserOptionsButton': 'Laser color and duration',
  'toolbar.laserColor': 'Color',
  'toolbar.laserRed': 'Red',
  'toolbar.laserOrange': 'Orange',
  'toolbar.laserGreen': 'Green',
  'toolbar.laserBlue': 'Blue',
  'toolbar.laserMagenta': 'Magenta',
  // how long a laser stroke stays before it fades
  'toolbar.laserStays': 'Stays for',
  'toolbar.laserBrief': 'Brief',
  'toolbar.laserBriefTip': 'Fades right behind the pointer',
  // {n} is a number of seconds, shown on a small button
  'toolbar.laserSeconds': '{n} s',
  'toolbar.laserSecondsTip': 'Each stroke stays {n} seconds, then fades',
  'toolbar.laserHold': 'Until cleared',
  'toolbar.laserHoldTip': 'Strokes stay until you clear them or press Esc',
  'toolbar.laserClear': 'Clear',
  'toolbar.laserClearTip': 'Remove the laser strokes (Esc)',
} satisfies Record<string, string>;
