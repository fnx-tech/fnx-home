import { expect, it } from 'vitest';
import { injectToolList, TOOL_LIST_MARKER } from '../scripts/seo-plugin';

it('puts a tool name with replacement patterns (`$&`, `$1`, `$$`) into the page as written', () => {
  const tool = { path: '/a', name: { en: 'Cost $& $1 $$', ar: 'a' }, summary: { en: 'Cheap', ar: 'a' } };
  const page = injectToolList(`<div id="root">${TOOL_LIST_MARKER}</div>`, [tool] as never);
  expect(page).toContain('Cost $&amp; $1 $$');
  expect(page).not.toContain(TOOL_LIST_MARKER);
});
