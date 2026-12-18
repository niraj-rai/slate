import type { XElement } from '../types';
import { generateFromCode } from '../dsl/generate';
import { placeGenerated } from '../dsl/apply';
import { findTheme } from '../themes/themes';

/**
 * A board's elements, drawn from its diagram code when it has code and nothing drawn: a note can
 * keep only the code (the part worth diffing and editing as text) and still show the picture.
 */
export async function elementsOf(board: { elements?: XElement[]; code?: string; themeId?: string }): Promise<XElement[]> {
  if (board.elements?.length || !board.code?.trim()) return board.elements ?? [];
  const res = await generateFromCode(board.code, false, findTheme(board.themeId, []));
  if (!res.elements.length) return [];
  return placeGenerated([], res.elements, board.code).elements;
}
