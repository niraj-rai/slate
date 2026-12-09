/** English source text for the share namespace. Keys are prefixed with `share.`. */
export default {
  'share.title': 'Share board',

  // share with a link
  'share.linkHeading': 'Share a copy with a link',
  'share.linkHint':
    'The whole board is packed into the link itself — nothing is uploaded anywhere. Whoever opens it gets their own copy of “{name}”, saved in their browser. Later edits aren’t synced.',
  'share.tooLarge': 'Board is too large for a link — use a file instead.',
  'share.copyLink': 'Copy link',
  // button that opens the system share sheet
  'share.shareButton': 'Share…',
  // text sent with the link through the system share sheet
  'share.shareText': '{product} board: {name}',
  'share.linkCopied': 'Share link copied',
  'share.copyFailed': 'Could not copy — select the link and copy it manually',
  'share.linkSize': 'Link size: {size}',
  'share.linkSizeEmpty': 'Link size: {size} · the board is empty',
  'share.includeImages': 'Include images (makes the link much longer)',

  // other ways to share
  'share.downloadFile': 'Download .xdraw file',
  'share.downloadHint': 'Full copy including images. Others open it via Menu → Open file, or drop it on the canvas.',
  'share.saveToCloud': 'Save to cloud',
  'share.saveToCloudHint': 'Google Drive, OneDrive or Dropbox. Saving again updates the same file.',
  'share.exportImage': 'Export image',
  'share.exportImageHint': 'PNG or SVG for docs, slides and chat.',

  // live session
  'share.liveHeading': 'Edit together, live',
  'share.liveIntro':
    'Start a live session to edit this board with others in real time and see each other’s cursors. It is end-to-end encrypted: the key is only in the link, so the server can’t read the board.',
  'share.liveStart': 'Start live session',
  'share.liveStarting': 'Starting…',
  'share.liveLinkHint': 'Anyone with this link can see and edit the board. If you stop the session, your copy stays on this device.',
  'share.liveCopy': 'Copy live link',
  'share.liveCopied': 'Live link copied',
  'share.liveStop': 'Stop session',
  'share.liveStopConfirm': 'Stop the live session on this board? Your copy stays here and the others keep theirs, but changes stop syncing for you.',
  'share.liveNotConfigured': 'Live sessions aren’t set up in this version of the app.',
  // view-only links for live sessions
  'share.liveEditLink': 'Edit link',
  'share.liveViewLink': 'View-only link',
  'share.liveViewHint': 'People with this link can see the board and follow others, but can’t change it.',
  'share.liveViewerHint': 'You’re viewing this board with a view-only link. To make changes, ask the person who shared it for the edit link. You can pass this view-only link on.',
  'share.liveCopyView': 'Copy view-only link',
  'share.liveViewCopied': 'View-only link copied',
} satisfies Record<string, string>;
