/**
 * English source text for the code namespace. Keys are prefixed with `code.`.
 * The diagram-as-code panel, its editor and the suggestions shown while typing.
 * Diagram syntax (User > API > Database, flowchart LR, icon: …) is never translated.
 */
export default {
  // panel
  'code.title': 'Diagram as code',
  /** {key} is a keyboard shortcut */
  'code.formatTip': 'Format code ({key}). Also happens when you leave the editor.',
  'code.format': 'Format code',
  'code.syntaxReference': 'Syntax reference',
  'code.replaceConfirm': 'Replace the current code with this template?',
  /** checkbox: redraw the diagram automatically while typing */
  'code.auto': 'Auto',
  /** checkbox: draw the diagram in the hand-drawn style */
  'code.sketchy': 'Sketchy',
  /** {example} and {mermaid} are diagram code */
  'code.placeholder': 'Write a diagram… e.g.  {example}\n\nor paste Mermaid:  {mermaid}',
  /** {key} is a keyboard shortcut */
  'code.applyTip': 'Regenerate ({key}). Replaces the previously generated diagram.',
  'code.insertCopy': 'Insert copy',
  'code.insertCopyTip': "Insert a standalone copy that won't be replaced",
  'code.newDiagram': 'New diagram',
  'code.newDiagramTip': 'Start another diagram on this board, with its own code',
  'code.hint': 'Generated shapes are fully editable. Applying again re-layouts the generated diagram; use “Insert copy” to keep a snapshot.',
  'code.nothingToDraw': 'Nothing to draw yet',

  // sample picker
  'code.samples': 'Templates…',
  'code.sampleArchitecture': 'Cloud architecture',
  'code.sampleFlowchart': 'Flowchart',
  'code.sampleSequence': 'Sequence diagram',
  'code.sampleErd': 'Entity relationship',
  'code.sampleSwimlane': 'Swimlane',
  'code.sampleCrossFunctional': 'Cross-functional flowchart',
  'code.sampleAws': 'AWS serverless',
  'code.sampleAzure': 'Azure web app',
  'code.sampleGcp': 'Google Cloud pipeline',
  'code.sampleMermaidFlow': 'Mermaid flowchart',
  'code.sampleMermaidSequence': 'Mermaid sequence',
  'code.sampleMermaidClass': 'Mermaid class diagram',
  'code.sampleMermaidState': 'Mermaid state diagram',
  'code.sampleMermaidGantt': 'Mermaid Gantt chart',
  'code.sampleMermaidJourney': 'Mermaid user journey',
  'code.sampleMermaidArchitecture': 'Mermaid architecture',
  'code.sampleC4Context': 'C4 system context',
  'code.sampleC4Container': 'C4 containers',

  // editor
  'code.editorLabel': 'Diagram code',
  'code.problems': 'Problems',
  'code.showInCode': 'Show in the code',
  'code.line': 'Line {line}',
  'code.applyFix': 'Apply this fix',
  'code.moreProblems_one': '+{count} more (hover the underlined code)',
  'code.moreProblems_other': '+{count} more (hover the underlined code)',

  // suggestions: short notes next to keywords
  'code.detailTitle': 'diagram title',
  'code.detailSubtitle': 'line under the title',
  'code.detailGroup': 'boxes inside a frame',
  'code.detailKindDefault': 'diagram type (default)',
  'code.detailKind': 'diagram type',
  'code.detailKindErd': 'diagram type: tables',
  'code.detailKindSwimlane': 'diagram type: lanes and phases',
  'code.detailLane': 'a lane (team or role) with its steps',
  'code.detailPhases': 'phases (stages) across the lanes',
  /** a box (shape) already named in the code */
  'code.detailBox': 'box',

  // suggestions: box properties (aws-lambda, blue, green… are diagram values)
  'code.propIconDetail': 'Icon name',
  'code.propIcon': 'Icon name: a Lucide or brand icon, or a cloud icon like aws-lambda',
  'code.propColorDetail': 'Colour',
  'code.propColor': 'Colour: a name (blue, green…) or #hex',
  'code.propShapeDetail': 'Box shape',
  'code.propShape': 'Box shape: ellipse, diamond, cylinder, sticky…',
  'code.propPhaseDetail': 'Phase (swimlane)',
  'code.propPhase': 'The phase column a swimlane step sits in, one of the names after “phases”',
  'code.propLabelDetail': 'Text shown instead of the name',
  'code.propLabel': 'Text shown instead of the name',
  /** On a Gantt chart drawn from Mermaid code: the label under the dashed line that marks today's date */
  'code.ganttToday': 'Today',
} satisfies Record<string, string>;
