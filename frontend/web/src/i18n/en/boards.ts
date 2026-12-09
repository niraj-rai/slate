/** English source text for the boards namespace. Keys are prefixed with `boards.`. */
export default {
  'boards.title': 'My boards',
  'boards.blankBoard': 'Blank board',
  'boards.fromTemplate': 'From a template…',
  'boards.searchPlaceholder': 'Search boards…',
  'boards.searchLabel': 'Search boards',
  // the group of buttons that switch between card and list layout
  'boards.layout': 'Layout',
  'boards.cards': 'Cards',
  'boards.list': 'List',

  // a board card
  'boards.thisBoardIsOpen': 'This board is open',
  'boards.openBoard': 'Open {name}',
  // badge on the card of the board you're on
  'boards.openNow': 'Open now',
  'boards.previewUnavailable': 'Preview unavailable',
  'boards.emptyBoard': 'Empty board',
  'boards.nameLabel': 'Board name',
  'boards.namePlaceholder': 'Name this board',
  'boards.editedAt': 'Edited {date}',
  // {time} is a relative time from the browser, e.g. "3 days ago", or "just now"
  'boards.meta_one': '{count} element · edited {time}',
  'boards.meta_other': '{count} elements · edited {time}',
  'boards.justNow': 'just now',

  // actions
  'boards.renameBoard': 'Rename {name}',
  'boards.duplicateBoard': 'Duplicate {name}',
  'boards.deleteBoard': 'Delete {name}',
  'boards.deleteBoardQuestion': 'Delete {name}?',
  'boards.deleteConfirm': 'Delete this board? This can’t be undone.',

  // empty states and hints
  'boards.noMatch': 'No boards match “{query}”.',
  'boards.noBoards': 'No boards yet. Start a blank board or pick a template.',
  'boards.storageHint': 'Boards are stored locally in this browser. Open the same board in another tab to see live sync.',
} satisfies Record<string, string>;
