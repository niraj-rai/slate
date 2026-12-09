import { TEMPLATES, type Template } from '../templates/templates';
import { t } from '../i18n';
import { guideKey, type GuideEntry } from './guide';

/**
 * A guide entry's example as a template, so the gallery's preview and insert draw it. The language is
 * passed only so a memo makes it again, named in the new one.
 */
export function exampleTemplate(g: GuideEntry, _lang?: string): Template | undefined {
  if ('template' in g.example) {
    const id = g.example.template;
    return TEMPLATES.find((tpl) => tpl.id === id);
  }
  return { id: `guide-${g.id}`, name: t(guideKey(g.id, 'name')), description: '', category: 'UML & data', code: g.example.code };
}
