import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

it.each(['Main.dc.html', 'editor.html'])('%s loads its scripts under the app’s content security policy', (file) => {
  const html = readFileSync(resolve(__dirname, '../../../public/campaign-reference', file), 'utf8');
  const page = new DOMParser().parseFromString(html, 'text/html');

  // The design runtime interprets data-dc-script too, even with an inert script type.
  const scripts = [...page.scripts].filter(script =>
    !script.type || script.type === 'text/javascript' || script.type === 'module' || script.hasAttribute('data-dc-script'));
  expect(scripts.length).toBeGreaterThan(0);
  for (const script of scripts) {
    expect(script.getAttribute('src')).toMatch(/^\.\//);
    expect(script.textContent?.trim()).toBe('');
  }

  const inlineHandlers = [...page.querySelectorAll('*')].flatMap(element =>
    element.getAttributeNames().filter(name => /^on[a-z]+$/i.test(name)));
  expect(inlineHandlers).toEqual([]);
});
