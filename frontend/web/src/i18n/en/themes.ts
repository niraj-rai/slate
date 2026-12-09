/** English source text for the themes namespace. Keys are prefixed with `themes.`. Theme names are proper names and aren't translated. */
export default {
  'themes.title': 'Themes',
  // {name} is a theme name
  'themes.editTitle': 'Edit theme — {name}',
  'themes.saveApply': 'Save & apply',
  'themes.tabApp': 'Application',
  'themes.tabCanvas': 'Canvas & shapes',

  // application theme tab
  'themes.appearance': 'Appearance',
  'themes.modeLight': 'Light',
  'themes.modeDark': 'Dark',
  'themes.modeSystem': 'Auto (system)',
  'themes.appTheme': 'Application theme',
  'themes.appThemeHint': 'Colours of the toolbar, panels, dialogs and selection. Independent of the board’s canvas theme, and applies to every board.',
  'themes.moreLooks': 'More looks',
  'themes.customAccent': 'Custom accent',
  'themes.customAccentHint': 'Pick any brand colour; the rest is derived from it.',
  'themes.chooseAccent': 'Choose accent colour',

  // canvas theme tab
  'themes.boardCanvas': 'This board’s canvas',
  'themes.canvasThemes': 'Canvas themes',
  'themes.recolour': 'Recolour existing shapes',
  'themes.useCanvas': 'Use theme canvas',
  // {name} is the current theme (in bold), {shortcut} the undo key
  'themes.currentHint':
    'Current: {name}. A theme sets the colour swatches, default font and sloppiness, canvas and the colours of diagrams generated from code. Undo with {shortcut}.',
  'themes.myThemes': 'My themes',
  'themes.newTheme': 'New theme',
  // name given to a new custom theme
  'themes.defaultName': 'My theme',
  'themes.emptyHint': 'Duplicate any theme above, or create a new one, to make it your own (for example your company’s brand colours).',
  'themes.invalidFile': 'Not a valid theme file',
  'themes.applied': 'Theme “{name}” applied to this board',
  // tooltip: verb
  'themes.apply': 'Apply {name}',
  'themes.duplicate': 'Duplicate & customise',
  // name of a copy of a theme
  'themes.customCopyName': '{name} (custom)',
  // description of a custom theme
  'themes.basedOn': 'Based on {name}',
  'themes.exportFile': 'Export theme file',
  'themes.deleteTheme': 'Delete theme',
  'themes.deleteConfirm': 'Delete theme “{name}”?',

  // theme editor
  'themes.name': 'Name',
  'themes.namePlaceholder': 'e.g. Company colours',
  'themes.strokeColours': 'Stroke colours',
  'themes.fillColours': 'Fill colours',
  'themes.stickyNotes': 'Sticky notes',
  'themes.diagramNodes': 'Diagram nodes (line, fill)',
  'themes.diagramGroups': 'Diagram groups (line, fill)',
  'themes.diagramArrows': 'Diagram arrows',
  'themes.canvasColour': 'Canvas colour',
  'themes.customColour': 'Custom colour',

  // canvas background patterns
  'themes.patternPlain': 'Plain',
  'themes.patternDots': 'Dots',
  'themes.patternGrid': 'Grid',
  'themes.patternGraph': 'Graph paper',
  'themes.patternRuled': 'Ruled',
  'themes.patternPaper': 'Paper',

  // canvas theme descriptions
  'themes.desc': 'Default — hand-drawn shapes and handwriting on warm paper, gold and petrol accents.',
  'themes.descChalk': 'Chalk-style handwriting and sketchy lines on a deep green board.',
  'themes.descEmber': 'Warm copper and terracotta sketches on cream paper.',
  'themes.descSage': 'Hand-drawn greens on light linen with a soft grid.',
  'themes.descMidnight': 'Gold and white handwriting on a deep navy canvas.',
  'themes.descClean': 'Precise lines and sans-serif text with the petrol blue palette.',
  'themes.descExcalidraw': 'Hand-drawn strokes and palette in the style of Excalidraw.',
  'themes.descDrawio': 'Classic diagrams.net colours: tinted boxes, grid, crisp lines.',
  'themes.descMiro': 'Bright sticky notes and bold blue on a soft dotted board.',
  'themes.descPaper': 'Warm paper texture with ink and pencil tones.',
  'themes.descNotebook': 'Ruled notebook paper with ballpoint colours.',
  'themes.descEngineering': 'Precise lines on graph paper, sans-serif text.',
  'themes.descBlueprint': 'White lines on blueprint blue.',
  'themes.descAws': 'AWS architecture palette (squid ink, orange and service category colours).',
  'themes.descAzure': 'Azure blues with Fluent accent colours.',
  'themes.descGcp': 'Google blue, red, yellow and green on grey neutrals.',
  'themes.descMono': 'Greyscale only — great for print.',
  'themes.descPastel': 'Soft, friendly colours for workshops.',

  // application theme descriptions
  'themes.platformGroup': "Brand palettes",
  'themes.appPlatformDeepPetrol': "Default: deep petrol blue, calm and professional.",
  'themes.appPlatformCobaltBlue': 'The platform’s cobalt blue: clear and calm.',
  'themes.appPlatformVioletEmber': "Violet with a warm ember glow.",
  'themes.appPlatformElectricLime': "Bright lime on cool neutrals.",
  'themes.appPlatformAntiqueGold': "Antique gold and ivory.",
  'themes.appPetrol': "Petrol blue with an orange accent.",
  'themes.appXpKesari': 'Saffron and marigold on indigo.',
  'themes.appXpMor': 'Peacock blue, green and gold.',
  'themes.appXpGulaal': 'Holi magenta, haldi and teal.',
  'themes.appXpMitti': 'Red ochre, indigo and turmeric, like block prints.',
  'themes.appXpKajal': 'Monsoon night, jamun and diya gold.',
  'themes.appXpIndigo': "The original indigo palette.",
  'themes.appWealth': 'Warm gold and ivory — a rich, calm workspace.',
  'themes.appEmber': 'Copper and terracotta on warm cream — energetic and friendly.',
  'themes.appSage': 'Soft sage greens and linen — calm, natural focus.',
  'themes.appRoyal': 'Deep plum with gold highlights — premium and bold.',
  'themes.appMidnight': 'Navy and gold — focused, high-contrast, great in dark mode.',
  'themes.appSand': 'Neutral sand and charcoal — understated and easy on the eyes.',
  'themes.appViolet': 'The familiar indigo-violet of hand-drawn whiteboards.',
  'themes.appOcean': 'Bright, friendly blue.',
  'themes.appForest': 'Calm green with soft neutrals.',
  'themes.appRose': 'Warm raspberry accent.',
  'themes.appGraphite': 'Minimal monochrome — no colour distractions.',
  'themes.appCustom': 'Your own accent colour.',
} satisfies Record<string, string>;
