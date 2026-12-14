/** English source text for the menu namespace. Keys are prefixed with `menu.`. */
export default {
  'menu.menu': 'Menu',

  // top level
  'menu.myBoards': 'My boards',
  'menu.newBoard': 'New board',
  'menu.templates': 'Templates…',
  'menu.open': 'Open',
  'menu.openFile': 'Open file…',
  'menu.save': 'Save',
  'menu.saveToFile': 'Save to file',
  'menu.exportImage': 'Export image…',
  'menu.share': 'Share…',
  'menu.import': 'Import',
  'menu.diagramAsCode': 'Diagram as code',
  // a menu group; "Present" is the verb (show the slides)
  'menu.present': 'Present',
  'menu.presentSlides': 'Present slides (frames)',
  'menu.framesOrder': 'Frames & slide order',
  'menu.installApp': 'Install app',
  'menu.clearCanvas': 'Clear board',
  'menu.clearConfirm': 'Clear all elements on this board? You can undo this.',

  // View
  'menu.view': 'View',
  'menu.lightMode': 'Light mode',
  'menu.darkMode': 'Dark mode',
  'menu.showGrid': 'Show grid',
  'menu.hideGrid': 'Hide grid',
  'menu.showMinimap': 'Show minimap',
  'menu.hideMinimap': 'Hide minimap',
  'menu.zoomIn': 'Zoom in',
  'menu.zoomOut': 'Zoom out',
  'menu.snapToGrid': 'Snap to grid',
  'menu.disableSnap': 'Disable snap to grid',
  'menu.dragToSelect': 'Drag empty canvas to select',
  'menu.dragToPan': 'Drag empty canvas to pan',
  'menu.dragSelectsToast': 'Dragging empty canvas now draws a selection box. Pan with Space, middle or right drag.',
  'menu.dragPansToast': 'Dragging empty canvas now pans. Shift- or ⌘-drag to box-select.',
  'menu.shapeRecognitionOn': 'Turn on shape recognition',
  'menu.shapeRecognitionOff': 'Turn off shape recognition',
  'menu.shapeRecognitionOnToast': 'Shape recognition on: a box, circle or arrow drawn with the pen snaps to a neat shape (hold still to snap a line or a small mark)',
  'menu.shapeRecognitionOffToast': 'Shape recognition off: pen strokes stay as drawn',
  'menu.smartGuidesOn': 'Turn on smart guides',
  'menu.smartGuidesOff': 'Turn off smart guides',
  'menu.smartGuidesOnToast': 'Smart guides on: shapes line up with, space evenly with and match the size of nearby shapes as you move, resize or draw them (hold {key} to place freely)',
  'menu.smartGuidesOffToast': 'Smart guides off: shapes move freely',

  // Style
  'menu.style': 'Style',
  'menu.canvasTheme': 'Canvas & shape theme…',
  'menu.appTheme': 'Application theme…',
  'menu.makeSketchy': 'Make whole board sketchy',
  'menu.makeClean': 'Make whole board clean',
  'menu.switchedSketch': 'Board switched to sketch style',
  'menu.switchedClean': 'Board switched to clean style',

  // Help
  'menu.help': 'Help',
  'menu.helpShortcuts': 'Help & shortcuts',
  'menu.takeTour': 'Take the tour',
  'menu.storage': 'Storage: this browser only',
  'menu.storageToast': 'Boards are saved in this browser’s localStorage. Use “Save to file” for backups.',
  'menu.collab': 'Live session…',

  'menu.invalidFile': 'Not a valid .xdraw, .excalidraw or .drawio file',
} satisfies Record<string, string>;
