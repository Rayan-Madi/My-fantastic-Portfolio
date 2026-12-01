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

/* Revue finale du lot 3 : le garde-fou ne décodait que six entités. Un tiret
   cadratin écrit &mdash;, &#8212; ou &#x2014;, que le navigateur affiche
   « — », passait. Les textes sont lus comme le navigateur les affiche
   (helpers/entites.mjs) ; une entité échappée (&amp;mdash;, affichée
   « &mdash; ») n'en est pas un. */
test('témoin : tiret cadratin écrit en entité (&mdash;, &#8212;, &#x2014;) dans un texte, un title, un attribut ou une meta, signalé ; entité échappée, ignorée', () => {
    const doc = parseHTML(`<html><head><title>A &mdash; B</title><meta name="description" content="a &#8212; b"></head><body>
        <p>c &#x2014; d</p><input placeholder="e &#X2014; f"><img alt="g &mdash; h"><p>i &amp;mdash; j</p><img alt="k &amp;#8212; l"></body></html>`);
    assert.deepEqual(tiretsCadratins([['x.html', doc]]), [
        `x.html, <title> : « A ${CADRATIN} B »`,
        `x.html, meta description : « a ${CADRATIN} b »`,
        `x.html, <p> : « c ${CADRATIN} d »`,
        `x.html, <input> placeholder : « e ${CADRATIN} f »`,
        `x.html, <img> alt : « g ${CADRATIN} h »`
    ]);
    // Sur les vraies pages : les trois défauts de la revue.
    const abimer = (page, de, vers) => {
        const src = readText(page), casse = src.replace(de, () => vers);
        assert.notEqual(casse, src, `témoin périmé : « ${de} » n'est plus dans ${page}`);
        return tiretsCadratins([[page, parseHTML(casse)]]);
    };
    assert.deepEqual(abimer('404.html', 'peut-être ancien, ou', 'peut-être ancien &mdash; ou'),
        [`404.html, <p> : « Le lien est peut-être ancien ${CADRATIN} ou l'adresse mal recopiée. »`]);
    assert.deepEqual(abimer('contact.html', 'placeholder="Décrivez votre projet…"', 'placeholder="Votre projet &#x2014; en deux mots"'),
        [`contact.html, <textarea> placeholder : « Votre projet ${CADRATIN} en deux mots »`]);
    assert.deepEqual(abimer('index.html', '© Rayan Madi 2026', '© Rayan Madi &#8212; 2026'),
        [`index.html, <span> : « © Rayan Madi ${CADRATIN} 2026 »`]);
});

test('témoin : entité nommée inconnue du décodeur dans une page, erreur plutôt que texte lu de travers', () => {
    assert.throws(() => tiretsCadratins([['x.html', parseHTML('<p>a &horbar; b</p>')]]), /entité HTML non gérée : &horbar;/);
    assert.throws(() => parseHTML('<img alt="a &CloseCurlyQuote; b">'), /entité HTML non gérée : &CloseCurlyQuote;/);
});
