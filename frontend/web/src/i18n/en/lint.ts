/**
 * English source text for the lint namespace. Keys are prefixed with `lint.`.
 * Problems shown in the diagram code editor: the linter, the parser and Mermaid.
 * Words in “quotes” that are diagram syntax (right, down, color, icon, >, -->…) stay as they are.
 */
export default {
  // quick-fix buttons
  'lint.changeTo': 'Change to “{text}”',
  'lint.removeIt': 'Remove it',
  'lint.addQuote': 'Add “"”',
  'lint.addBracket': 'Add “]”',
  'lint.addColon': 'Add “:”',
  'lint.addSpaces': 'Add spaces',
  'lint.addBraceAtEnd': 'Add “}” at the end',
  'lint.moveToOwnLine': 'Move to its own line',

  // linter problems
  'lint.kindAsBox': '“{line}” will be drawn as a box. Did you mean the diagram type “{kind}”?',
  'lint.missingQuote': 'Missing closing quote',
  'lint.unexpectedBracket': 'Unexpected “]”',
  'lint.missingBracket': 'Missing “]” to close the properties',
  /** {setting} is a setting keyword (style, edges…); {values} is a list made with lint.listOr */
  'lint.settingValues': '“{setting}” is {values}',
  /** joins choices one at a time: “a” or “b”, then (“a” or “b”) or “c” */
  'lint.listOr': '{a} or {b}',
  /** right, down, left and up are diagram keywords: keep them in English */
  'lint.unknownDirection': 'Unknown direction “{value}”. Use right, down, left or up.',
  'lint.keywordTypo': 'Did you mean “{word}”? As written, this line is a box name.',
  'lint.propsInArrow': 'Properties inside an arrow line are ignored. Give “{name}” its own line.',
  'lint.missingColon': 'Missing “:” after “{key}”',
  /** "key: value" and "[icon: server]" are diagram syntax */
  'lint.propertySyntax': 'Properties are written as key: value, e.g. [icon: server]',
  'lint.unknownProperty': 'Unknown property “{key}”',
  /** icon, color, shape and label are diagram keywords */
  'lint.unknownPropertyHint': 'Unknown property “{key}”. Use icon, color, shape or label.',
  'lint.needsValue': '“{key}” needs a value',
  /** blue and green are diagram colour names */
  'lint.unknownColor': 'Unknown colour “{value}”. Use a name like blue or green, or a #hex code.',
  'lint.unknownShape': 'Unknown shape “{value}”',
  'lint.unknownPhase': 'Unknown phase “{value}”. The phases are {phases}',
  'lint.noPhases': 'There is no phase “{value}”: list the phases first, as in “phases Plan, Build, Ship”',
  'lint.unknownShapeList': 'Unknown shape “{value}”. Shapes: {shapes}…',
  'lint.noIcon': 'No icon called “{value}”',
  'lint.foreignArrow': '“{op}” isn’t an arrow here, so this line is one box. Use “>” for an arrow or “-->” for a dashed one.',
  'lint.spaceAround': 'Put spaces around “{op}” to draw an arrow',
  'lint.undeclared': '“{name}” isn’t declared, so it becomes a new box. Did you mean “{near}”?',
  'lint.strayBrace': 'This “}” has no matching “{”',
  'lint.missingClosingBrace': '“{name}” is missing its closing “}”',
  'lint.noTable': 'There’s no table called “{name}”',

  // parser errors (straight quotes are turned into curly ones in the editor)
  'lint.parseUnknownDirection': 'Unknown direction "{value}"',
  'lint.parseUnexpectedBrace': 'Unexpected "}"',
  'lint.parseEdgeMissingEnd': 'Edge is missing a source or target',
  'lint.parseCouldNotParse': 'Could not parse line',
  'lint.parseMissingBrace': 'Missing "}" for "{name}"',
  'lint.parseUnknownTable': 'Unknown table "{name}"',
  /** {message} is an error from the layout engine (English) */
  'lint.layoutFailed': 'Layout failed: {message}',

  // Mermaid
  /** {message} is Mermaid's own error (English) */
  'lint.mermaidError': 'Mermaid: {message}',
  'lint.mermaidRenderFailed': 'Mermaid could not render this diagram: {message}',
  'lint.mermaidEndsEarly': 'Mermaid can’t read this line: the code ends before this line is finished',
  'lint.mermaidLineEndsEarly': 'Mermaid can’t read this line: the line ends too early',
  'lint.mermaidUnexpected': 'Mermaid can’t read this line: unexpected “{symbol}”',
  'lint.mermaidUnknownText': 'Mermaid can’t read this line: there’s text it doesn’t recognise',
  'lint.mermaidCheckSyntax': 'Mermaid can’t read this line: check the arrows and brackets',
  /** quick fix; -> and --> are Mermaid arrows */
  'lint.mermaidFixArrow': 'Change “->” to “-->”',
  /** {type} is a Mermaid diagram type such as gantt or pie */
  'lint.mermaidAsImage': 'Mermaid “{type}” diagrams are inserted as an image (not editable shapes).',

  // C4 diagrams (C4-PlantUML / Mermaid C4 macros such as Person(…), Container(…), Rel(…)); macro names are code and never translated
  /** {name} is the macro as typed */
  'lint.c4UnknownMacro': '“{name}” isn’t a C4 macro, so it’s left out of the diagram',
  /** {suggestion} is a C4 macro name such as Container */
  'lint.c4UnknownMacroSuggest': '“{name}” isn’t a C4 macro. Did you mean {suggestion}?',
  /** quick fix */
  'lint.c4FixMacro': 'Change to {name}',
  /** {alias} is the short name an element is given in its macro */
  'lint.c4UnknownAlias': 'Nothing is called “{alias}”. Define it first, for example Person({alias}, "Name")',
  /** {line} is where the alias is defined */
  'lint.c4UsedBeforeDefined': '“{alias}” is used before it’s defined on line {line}. Move the definition above this line',
  'lint.c4Duplicate': '“{alias}” is already defined on line {line}. Give each element its own alias',
  'lint.c4NeedsAliasLabel': '{name} needs an alias and a label, for example {name}(api, "API")',
  'lint.c4RelNeedsEnds': '{name} needs the two aliases it connects, for example {name}(web, api, "Calls")',
  'lint.c4NotAMacro': 'This line isn’t a C4 macro. Write one such as Container(api, "API", "Go")',
  'lint.c4UnclosedParen': '{name}( is never closed: add “)”',
  'lint.c4Unclosed': 'This boundary’s “{” is never closed: add “}”',
  'lint.c4ExtraBrace': 'This “}” has no boundary to close',
  'lint.c4StrayBrace': 'This “{” has no boundary to open',
} satisfies Record<string, string>;
