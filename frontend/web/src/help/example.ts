import { TEMPLATES, type Template } from '../templates/templates';
import { t } from '../i18n';
import { guideKey, type GuideEntry } from './guide';

/** The diagram code of a guide entry's example, to open in the code panel (none for a built template). */
export function exampleCode(g: GuideEntry): string | undefined {
  if ('picture' in g.example) return g.example.picture;
  if ('code' in g.example) return g.example.code;
  return TEMPLATES.find((tpl) => tpl.id === (g.example as { template: string }).template)?.code;
}

/**
 * A guide entry's example as a template, so the gallery's preview and insert draw it. The language is
 * passed only so a memo makes it again, named in the new one.
 */
export function exampleTemplate(g: GuideEntry, _lang?: string): Template | undefined {
  // a picture is shown as its code
  if ('picture' in g.example) return undefined;
  if ('template' in g.example) {
    const id = g.example.template;
    return TEMPLATES.find((tpl) => tpl.id === id);
  }
  return { id: `guide-${g.id}`, name: t(guideKey(g.id, 'name')), description: '', category: 'UML & data', code: g.example.code };
}
