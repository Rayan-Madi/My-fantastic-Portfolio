import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, loadPage, byTag, readText } from './helpers/html.mjs';

const CANON = {
    'index.html': 'https://madirayanportfolio.netlify.app/',
    'mesprojets.html': 'https://madirayanportfolio.netlify.app/mesprojets',
    'contact.html': 'https://madirayanportfolio.netlify.app/contact'
};
const FONT = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&display=swap';

for (const page of PAGES) {
    const head = byTag(loadPage(page), 'head')[0];
    const links = byTag(head, 'link');

    test(`${page} : canonical et og:url en forme courte`, () => {
        assert.deepEqual(links.filter(l => l.attrs.rel === 'canonical').map(l => l.attrs.href), [CANON[page]]);
        assert.equal(byTag(head, 'meta').find(m => m.attrs.property === 'og:url')?.attrs.content, CANON[page]);
    });

    test(`${page} : police par <link>, après les deux preconnect`, () => {
        const a = links.findIndex(l => l.attrs.rel === 'preconnect' && l.attrs.href === 'https://fonts.googleapis.com');
        const b = links.findIndex(l => l.attrs.rel === 'preconnect' && l.attrs.href === 'https://fonts.gstatic.com' && 'crossorigin' in l.attrs);
        const c = links.findIndex(l => l.attrs.rel === 'stylesheet' && l.attrs.href === FONT);
        assert.ok(a >= 0 && b > a && c > b, `ordre ${a}, ${b}, ${c}`);
    });
}

test('base.css sans @import', () => {
    assert.doesNotMatch(readText('assets/css/base.css'), /@import/);
});

// Spec 6.2 : chaque <body> dit sa page à Dédale (lot 4), qui ne la déduit
// jamais de l'adresse (Netlify réécrit les URL).
const DATA_PAGE = { 'index.html': 'accueil', 'mesprojets.html': 'projets', 'contact.html': 'contact' };
for (const page of PAGES) {
    test(`${page} : <body data-page="${DATA_PAGE[page]}">`, () => {
        assert.deepEqual(byTag(loadPage(page), 'body').map(b => b.attrs['data-page']), [DATA_PAGE[page]]);
    });
}
