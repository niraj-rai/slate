/** English source text for live sessions. Keys are prefixed with `live.`. */
export default {
  // name shown for someone without a profile name
  'live.guest': 'Guest',
  // your own entry in the list of people
  'live.you': '{name} (you)',
  'live.statusConnecting': 'Connecting…',
  'live.statusLive': 'Live',
  'live.statusOffline': 'Offline: your changes are saved and will sync',
  'live.statusUnavailable': 'Can’t reach the live server. Its free daily limit may be used up (it resets at 00:00 UTC). Your changes are saved and will sync.',
  'live.alone': 'Only you here: your changes are saved to the session',
  'live.people_one': '{count} person in this session',
  'live.people_other': '{count} people in this session',
  // label next to an element someone else is editing
  'live.editing': '{name} is editing',
  'live.roomFull': 'This live board has reached its size limit (20 MB). Remove large images, or share a copy instead.',
  'live.roomBusy': 'This live session already has the most people it allows (50).',
  'live.startFailed': 'Couldn’t start the live session.',
  'live.linkBroken': 'This live-session link is broken or incomplete.',
  'live.notAvailable': 'Live sessions aren’t available in this version of the app.',
  // name of the board created when you join someone's session (replaced by its real name once loaded)
  'live.joinedBoardName': 'Live board',
  'live.joined': 'You joined a live session. Changes sync with everyone in it.',
  // follow mode, arrivals and the soft lock on text
  'live.personJoined': '{name} joined',
  'live.personLeft': '{name} left',
  'live.editingLocked': '{name} is editing this text right now. You can still move it.',
  'live.follow': 'Follow {name}',
  'live.stopFollowing': 'Stop following {name}',
  'live.following': 'Following {name}',
  'live.stop': 'Stop',
  // a single change bigger than the relay accepts (usually a large image)
  'live.tooLarge': 'This change is too large to share live ({size}; the limit is {limit}), so from now on your changes won’t reach the others. Undo it or make large images smaller, then reload the page to rejoin the session.',
  // an image bigger than live sessions carry: it stays local
  'live.imageTooLarge': "This image is too large to share live ({size}; the limit is {limit}). Others see an empty frame. Make the image smaller to share it.",
  // view-only links
  'live.viewOnly': 'View only',
  'live.viewOnlyBlocked': 'This board is view-only. Ask for the edit link to make changes.',
  'live.joinedViewOnly': 'You joined a live session with a view-only link. You can look around and follow people, but not change the board.',
  'live.canEditNow': 'You can edit this live board now.',
} satisfies Record<string, string>;
