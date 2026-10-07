import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCSS, rulesFor } from './helpers/css.mjs';

const M = '(max-width: 820px)';
const CASES = [
    ['assets/css/contact.css', '.contact-page .wrap', '16px'],
    ['assets/css/projets.css', '.page-head .wrap', '14px']
];

for (const [file, wrap, top] of CASES) {
    const rules = loadCSS(file);
    test(`${file} : colonne de contenu pleine largeur sous 820 px`, () => {
        assert.ok(rulesFor(rules, wrap, { media: M }).some(r => r.decls.width === '100%'));
    });
    test(`${file} : canevas centré sur la gouttière commune`, () => {
        assert.ok(rulesFor(rules, '#scene', { media: M }).some(r =>
            r.decls.margin === `${top} var(--gut) 0` && r.decls.width === 'calc(100% - 2 * var(--gut))'));
    });
}
