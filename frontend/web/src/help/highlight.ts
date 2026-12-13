import { StringStream } from '@codemirror/language';
import { mermaidParser, xdrawParser } from '../ui/code/language';
import { isMermaid } from '../dsl/mermaid-detect';

/** A run of text and the kind of token it is (empty: plain text). */
export interface Token {
  text: string;
  kind: '' | 'comment' | 'keyword' | 'heading' | 'string' | 'label' | 'property' | 'atom' | 'type' | 'operator' | 'name' | 'punct';
}

const KIND: Record<string, Token['kind']> = {
  comment: 'comment',
  keyword: 'keyword',
  heading: 'heading',
  string: 'string',
  labelName: 'label',
  propertyName: 'property',
  atom: 'atom',
  number: 'atom',
  typeName: 'type',
  operator: 'operator',
  'variableName.definition': 'name',
  variableName: 'name',
  squareBracket: 'punct',
  brace: 'punct',
  bracket: 'punct',
  punctuation: 'punct',
};

/**
 * Splits diagram code (ours or Mermaid) into highlighted lines, with the same tokenizers as the code
 * editor, so Help's examples are coloured exactly as they will be in the code panel.
 */
export function highlightCode(code: string): Token[][] {
  const parser = (isMermaid(code) ? mermaidParser : xdrawParser) as typeof xdrawParser;
  const state = parser.startState!(2);
  return code.split('\n').map((line) => {
    const out: Token[] = [];
    const push = (text: string, kind: Token['kind']) => {
      const last = out[out.length - 1];
      if (last && last.kind === kind) last.text += text;
      else out.push({ text, kind });
    };
    const stream = new StringStream(line, 2, 2);
    while (!stream.eol()) {
      const style = parser.token(stream, state);
      // a tokenizer that reads nothing would loop forever
      if (stream.pos === stream.start) stream.next();
      push(stream.current(), style ? (KIND[style] ?? '') : '');
      stream.start = stream.pos;
    }
    return out;
  });
}
