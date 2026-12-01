import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, loadPage, parseHTML, byTag, readText } from './helpers/html.mjs';
import { textesLus } from './helpers/textes.mjs';

/* Spec 5.9 (26/11) : plus aucun tiret cadratin dans les textes du site
   (texte visible, title, meta, alt, aria-label, et data-title, lu par la
   lightbox), sur les quatre pages. « – » dans les intervalles de dates,
   « · » entre un poste et son entreprise et dans les title, deux-points ou
   virgule ailleurs (formes du Parcours : parcours.test.mjs). Les
   commentaires HTML et le code des scripts ne sont pas des textes du site. */
const CADRATIN = '\u2014';
const SITE = [...PAGES, '404.html'];

export const tiretsCadratins = (pages = SITE.map(p => [p, loadPage(p)])) => pages.flatMap(([page, doc]) =>
    textesLus(doc).filter(t => t.texte.includes(CADRATIN)).map(t => `${page}, ${t.ou} : « ${t.texte} »`));

test('aucun tiret cadratin dans les textes des quatre pages', () => {
    assert.deepEqual(tiretsCadratins(), []);
});

// <title> puis og:title de chaque page.
const TITRES = {
    'index.html': ['Rayan Madi · Développeur full-stack', 'Rayan Madi · Développeur full-stack'],
    'mesprojets.html': ['Projets | Rayan Madi', 'Projets | Rayan Madi'],
    'contact.html': ['Contact | Rayan Madi', 'Contact | Rayan Madi']
};
const titres = doc => [textesLus(byTag(doc, 'title')[0]).map(t => t.texte).join(' '),
    byTag(doc, 'meta').find(m => m.attrs.property === 'og:title')?.attrs.content];

for (const page of PAGES) {
    test(`${page} : <title> et og:title sans tiret cadratin, sous leur forme courte`, () => {
        assert.deepEqual(titres(loadPage(page)), TITRES[page]);
    });
}

test('témoin : tiret cadratin dans une meta, un alt ou un data-title, signalé ; dans un commentaire ou un script, ignoré', () => {
    const doc = parseHTML(`<html><head><title>A</title><meta name="description" content="a ${CADRATIN} b"></head><body>
        <!-- x ${CADRATIN} y --><img alt="c ${CADRATIN} d"><button data-title="e ${CADRATIN} f"></button>
        <script>const s = 'g ${CADRATIN} h';</script></body></html>`);
    assert.deepEqual(tiretsCadratins([['x.html', doc]]), [
        `x.html, meta description : « a ${CADRATIN} b »`,
        `x.html, <img> alt : « c ${CADRATIN} d »`,
        `x.html, <button> data-title : « e ${CADRATIN} f »`
    ]);
});

test('témoin : intervalle de dates remis en tiret cadratin dans le Parcours, signalé', () => {
    const src = readText('index.html'), casse = src.replace('<span class="timeline-date">2024 – 2026</span>', `<span class="timeline-date">2024 ${CADRATIN} 2026</span>`);
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.deepEqual(tiretsCadratins([['index.html', parseHTML(casse)]]), [`index.html, <span.timeline-date> : « 2024 ${CADRATIN} 2026 »`]);
});
