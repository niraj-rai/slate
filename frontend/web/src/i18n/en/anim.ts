/** English source text for element animations and slide transitions. Keys are prefixed with `anim.`. */
export default {
  // style panel section heading
  'anim.title': 'Animation',
  'anim.effect': 'Animation effect',
  'anim.none': 'None',
  // marching dashes along a line
  'anim.flow': 'Flow (moving dashes)',
  // dots travelling along a line, to show data flowing
  'anim.dots': 'Dots (data flow)',
  'anim.pulse': 'Pulse',
  'anim.glow': 'Glow',
  'anim.blink': 'Blink',
  'anim.spin': 'Spin',
  'anim.speed': 'Animation speed',
  'anim.speedSlow': 'Slow',
  'anim.speedNormal': 'Normal',
  'anim.speedFast': 'Fast',
  // checkbox: the flow/dots run from the end of the line to its start
  'anim.reverse': 'Reverse direction',
  'anim.anticlockwise': 'Anticlockwise',
  // heading: how the element appears in a presentation
  'anim.entrance': 'Entrance when presenting',
  'anim.entranceHint': 'Elements with an entrance appear one click at a time while presenting',
  'anim.enterFade': 'Fade in',
  // the outline draws itself
  'anim.enterDraw': 'Draw in',
  'anim.enterSlide': 'Slide in',
  'anim.reducedMotion': 'Your system asks for reduced motion, so animations are shown still.',
  // pausing (screen-reader announcements and controls); {key} is a shortcut
  'anim.paused': 'Animations paused',
  'anim.playing': 'Animations playing',
  'anim.pauseLabel': 'Pause animations',
  'anim.pauseTitle': 'Pause animations ({key})',
  'anim.playTitle': 'Play animations ({key})',
  'anim.pauseAll': 'Pause animations',
  'anim.playAll': 'Play animations',
  'anim.scPause': 'Pause / play animations',
  // "Animate board": one switch that sets every arrow and line moving, and removes what it added; {count} is how many connections
  'anim.autoLabel': 'Animate board',
  'anim.autoOnTitle': 'Animate board ({key})',
  'anim.autoSelTitle': 'Animate selection ({key})',
  'anim.autoOffTitle': 'Stop board animation ({key})',
  'anim.autoMixedTitle': 'Animate the new connections too ({key})',
  'anim.autoOffLabel': 'Stop board animation',
  'anim.autoOn_one': '{count} connection set moving',
  'anim.autoOn_other': '{count} connections set moving',
  'anim.autoOff_one': 'Animation removed from {count} connection',
  'anim.autoOff_other': 'Animation removed from {count} connections',
  'anim.autoNothing': 'Nothing to animate: draw some arrows or lines first',
  'anim.autoNothingSelected': 'Nothing to animate in the selection: select arrows or lines',
  'anim.autoAllSet': 'Every arrow and line here already has its own animation (or is locked), so nothing was changed',
  'anim.scAuto': 'Animate board on / off',
  // export dialog
  'anim.exportAnimated': 'Animated SVG',
  'anim.exportAnimatedHint': 'Keep element animations playing in the SVG file. PNG is always a still picture.',
  // presentation bar: {n} of {total} builds on this slide are showing
  'anim.buildProgress': 'Build {n}/{total}',
  // frames panel: slide transitions
  'anim.transition': 'Transition into this slide',
  'anim.boardTransition': 'Slide transition',
  // {name} is a frame's name
  'anim.frameTransition': 'Transition into {name}',
  // {name} is the board's default transition, e.g. "Default (Fade)"
  'anim.transDefault': 'Default ({name})',
  'anim.transNone': 'None',
  'anim.transFade': 'Fade',
  'anim.transSlide': 'Slide',
  // the camera flies out and back in
  'anim.transZoom': 'Zoom',
  'anim.transMorph': 'Smooth pan',
  // {n} is how many builds the frame has
  'anim.builds': 'Builds ({n})',
  'anim.buildEarlier': 'Show earlier',
  'anim.buildLater': 'Show later',
  // {name} is the element's label
  'anim.buildEarlierNamed': 'Show {name} earlier',
  'anim.buildLaterNamed': 'Show {name} later',
  'anim.buildsHint': 'Builds: give elements an entrance in the style panel and they appear one click at a time.',
  // help tips; {flow} and {pulse} are diagram code
  'anim.tipAnimate': 'Animate',
  'anim.tipAnimateDesc': 'Pick an animation in the style panel: flowing dashes or dots on arrows, pulse, glow, blink or spin on shapes. In code, write {flow} or {pulse}. Pause everything with ⌥⇧A.',
  // diagram code: property suggestions; the words after ":" are diagram keywords
  'anim.propAnimateDetail': 'Animation',
  'anim.propAnimate': 'Animation: pulse, glow, blink or spin on boxes; flow or dots on arrows',
  'anim.propSpeedDetail': 'Animation speed',
  'anim.propSpeed': 'Animation speed: slow, normal or fast',
  'anim.propReverseDetail': 'Run backwards',
  'anim.propReverse': 'Run the animation backwards: true or false',
  'anim.propEnterDetail': 'Entrance',
  'anim.propEnter': 'Appears on a click while presenting: fade, draw or slide',
  'anim.propOrderDetail': 'Build order',
  'anim.propOrder': 'Which click shows it while presenting: 1, 2, 3… (the same number appears together)',
  // diagram code: problems; {key} and {value} are what was typed, {values} a list of keywords
  'anim.lintArrowProps': 'Arrows take color, animate, speed, reverse, enter and order; “{key}” is ignored',
  'anim.lintUnknownEffect': 'Unknown animation “{value}”',
  'anim.lintEdgeEffect': '“{value}” is for boxes; arrows can flow or show dots',
  'anim.lintNodeEffect': '“{value}” is for arrows; boxes can pulse, glow, blink or spin',
  'anim.lintValues': '“{key}” can be {values}',
  'anim.lintOrder': 'Build order is a whole number, not “{value}”',
} satisfies Record<string, string>;
