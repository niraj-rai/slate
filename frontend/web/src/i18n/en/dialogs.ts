/** English source text for the dialogs namespace. Keys are prefixed with `dialogs.`. */
export default {
  // the close button's tooltip, e.g. "Close (Esc)"
  'dialogs.closeWithEsc': '{label} (Esc)',

  // Export image
  'dialogs.exportTitle': 'Export image',
  'dialogs.exportEmpty': 'The board is empty — draw something first.',
  'dialogs.exportPreviewAlt': 'preview',
  'dialogs.onlySelected': 'Only selected',
  // export option: include the canvas background
  'dialogs.background': 'Background',
  // export option: dark version of the image
  'dialogs.dark': 'Dark',
  'dialogs.includeBoard': 'Keep the board inside',
  'dialogs.includeBoardHint': 'The PNG or SVG carries the board itself. After it has been in a note, chat or email, drop it on {product} or open it to edit the board again.',
  'dialogs.scale': 'Scale',
  'dialogs.copyPng': 'Copy PNG',
  'dialogs.copiedPng': 'Copied PNG to clipboard',
  'dialogs.clipboardUnavailable': 'Clipboard not available in this browser',
  'dialogs.pngExportFailed': 'PNG export failed',

  // Mermaid import
  'dialogs.mermaidTitle': 'Import Mermaid diagram',
  'dialogs.mermaidPlaceholder': 'flowchart LR\n  A[Start] --> B[Finish]',
  'dialogs.mermaidHint':
    'Flowcharts, sequence, class, ER and state diagrams become editable shapes. Other Mermaid diagram types are inserted as an image. Tip: you can also paste Mermaid straight onto the canvas.',
  'dialogs.notMermaid': 'This does not look like Mermaid. Start with e.g. “flowchart LR”, “sequenceDiagram”, “classDiagram” or “erDiagram”.',
  'dialogs.lineError': 'Line {line}: {message}',
  'dialogs.converting': 'Converting…',
  'dialogs.insertOnCanvas': 'Insert on canvas',
  'dialogs.openMmdFile': 'Open .mmd file…',
  'dialogs.examples': 'Examples…',
  'dialogs.exampleFlowchart': 'Flowchart',
  'dialogs.exampleSequence': 'Sequence',
  'dialogs.exampleClass': 'Class',
  'dialogs.exampleState': 'State',

  // Import from other tools
  'dialogs.importTitle': 'Import diagram',
  'dialogs.importFailed': 'Import failed',
  'dialogs.importing': 'Importing…',
  'dialogs.importLink': 'Import link',

  // Miro
  'dialogs.miroHint':
    'Paste a Miro board link. The board is read through Miro’s REST API and opens as a new board with shapes, sticky notes, text, frames, cards, images and connectors you can edit.',
  'dialogs.miroBadLink': 'Paste a Miro board link, like {example}',
  'dialogs.miroNoToken': 'Paste a Miro access token (see the steps below).',
  'dialogs.miroTokenPlaceholder': 'Miro access token',
  'dialogs.miroRememberToken': 'Remember the token in this browser',
  // {settings}, {scope} and {install} are Miro menu names / the scope name, shown in italics or code
  'dialogs.miroTokenHelp':
    'To get a token: in Miro open {settings}, create an app, tick the {scope} scope, then choose {install} for the team that owns the board. The token is sent only to api.miro.com, straight from your browser, and is saved — in this browser only — just when you tick “Remember”. Miro board backups (.rtb) and copied Miro content use a private format and can’t be read.',
  // Miro's own menu path, as it appears in Miro
  'dialogs.miroSettingsPath': 'Profile settings → Your apps',
  // Miro's own button name, as it appears in Miro
  'dialogs.miroInstallApp': 'Install app and get OAuth token',
  'dialogs.importBoard': 'Import board',

  // Eraser.io
  'dialogs.eraserNoCode': 'Paste the diagram code from Eraser’s code editor.',
  'dialogs.eraserHint':
    'In Eraser, open the diagram’s code editor, copy all of the code and paste it here — or open a {file} file or a Markdown file with Eraser code blocks. Flow charts, cloud architecture, sequence diagrams and ERDs become editable shapes, and the converted code stays in the code panel.',
  'dialogs.eraserLimits':
    'Eraser’s API can’t be called from a browser, so whole Eraser files can’t be fetched by link. Legends, sequence blocks (loop, alt…) and some shapes are simplified.',
  'dialogs.openEraserFile': 'Open .eraserdiagram file…',
  'dialogs.eraserDetect': 'Detect diagram type',
  'dialogs.eraserFlowchart': 'Flow chart',
  'dialogs.eraserArchitecture': 'Cloud architecture',
  'dialogs.eraserSequence': 'Sequence diagram',
  'dialogs.eraserErd': 'Entity relationship',
  // parts of Eraser code that were not carried over (listed after "not carried over:")
  'dialogs.eraserDroppedProperty': '“{name}” property',
  'dialogs.eraserDroppedShape': '“{name}” shape (drawn as a rectangle)',
  'dialogs.eraserDroppedLegend': 'legend',
  'dialogs.eraserDroppedBlocks': 'loop/alt/opt/par/break blocks (their messages are kept)',
  'dialogs.eraserDroppedSetting': '“{name}” setting',
  'dialogs.eraserDroppedActivations': 'activations',
  'dialogs.eraserDroppedConnectionProperty': '“{name}” on connections',

  // Excalidraw
  'dialogs.excalidrawBadLink': 'Paste an excalidraw.com link that contains #room=… or #json=…',
  'dialogs.excalidrawNotFile': 'That file is not an Excalidraw drawing (.excalidraw).',
  // {room} and {json} are link fragments shown as code
  'dialogs.excalidrawHint':
    'Paste a live-collaboration link ({room}) or a shareable link ({json}) from excalidraw.com. The drawing opens as a new board with shapes, text, arrows and images you can edit.',
  'dialogs.excalidrawPrivacy':
    'The encrypted drawing is downloaded from excalidraw.com and decrypted here in your browser with the key in the link — the key is never sent anywhere. A room is imported as it was last saved; later changes in the room aren’t synced.',
  'dialogs.openExcalidrawFile': 'Open .excalidraw file…',
  'dialogs.excalidrawNoRoomDrawing':
    'This Excalidraw room has no saved drawing. Rooms are saved while someone is connected, so open it on excalidraw.com and try again.',
  'dialogs.excalidrawRoomEmpty': 'This Excalidraw room has no saved drawing.',
  'dialogs.excalidrawLinkNotFound': 'This Excalidraw share link was not found — it may have been deleted.',
  'dialogs.excalidrawServerError': 'excalidraw.com returned an error ({status}).',
  'dialogs.excalidrawDecryptFailed': 'Could not decrypt the drawing — check that the whole link was pasted, including the part after the comma.',

  // draw.io
  'dialogs.drawioBadLink': 'Paste a diagrams.net link that contains the diagram (#R…) or a file URL (#U…), or paste the diagram XML.',
  'dialogs.drawioNoDiagram': 'No draw.io diagram found in that file. Use a .drawio file, or a PNG/SVG exported with “Include a copy of my diagram”.',
  // {file} is ".drawio" shown as code
  'dialogs.drawioHint':
    'Open a {file} file (or a PNG/SVG exported with “Include a copy of my diagram”), or paste a diagrams.net link or the diagram’s XML. Each page becomes its own board with editable shapes, labels, connectors and AWS/Azure/GCP icons.',
  'dialogs.drawioPlaceholder': 'https://app.diagrams.net/#R… or <mxfile>…',
  'dialogs.drawioCloudNote': 'Diagrams stored in Google Drive, OneDrive or Confluence can’t be read directly — use File → Export as → .drawio (or XML) in draw.io, then open it here.',
  'dialogs.openDrawioFile': 'Open .drawio file…',
  'dialogs.drawioDownloadBlocked': 'Could not download the diagram (the server may not allow it). Download the .drawio file and open it instead.',
  'dialogs.drawioDownloadFailed': 'Could not download the diagram ({status}).',
  'dialogs.drawioNotDiagram': 'The link does not point to a draw.io diagram.',
  'dialogs.drawioInvalidXml': 'This draw.io file could not be read (invalid XML).',

  // Miro API errors
  'dialogs.miroUnreachable': 'Couldn’t reach api.miro.com — check your connection.',
  'dialogs.miroTokenRejected': 'Miro didn’t accept the access token. Check that it was copied in full and hasn’t been revoked.',
  'dialogs.miroForbidden': 'This token can’t read that board. Install your Miro app in the team that owns the board, with the boards:read scope.',
  'dialogs.miroNotFound': 'Board not found. Check the link, and that the token’s team can open the board.',
  'dialogs.miroRateLimited': 'Miro’s rate limit was reached. Wait a minute and try again.',
  'dialogs.miroServerError': 'Miro returned an error ({status}).',
} satisfies Record<string, string>;
