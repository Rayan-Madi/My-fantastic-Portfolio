import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML, byClass, byTag, byId, text, norm, localRefs, brokenRefs, idsIn } from './helpers/html.mjs';
import { parseCSS, rulesFor } from './helpers/css.mjs';

test('HTML : imbrication, éléments vides et contenu de script', () => {
    const doc = parseHTML(`<div class="a"><img src="x.png"><p class="b">un <em>deux</em></p>
        <script>const s = '<div class="faux">';</script></div><p class="c">trois</p>`);
    const [a] = byClass(doc, 'a');
    assert.equal(byClass(doc, 'b')[0].parent, a, 'le <p> est un enfant direct de .a, pas du <img>');
    assert.equal(byTag(doc, 'img')[0].children.length, 0, '<img> est un élément vide');
    assert.equal(byClass(a, 'c').length, 0, '.c est hors de .a');
    assert.equal(byClass(doc, 'faux').length, 0, 'le contenu de <script> n\'est pas du HTML');
    assert.equal(norm(text(byClass(doc, 'b')[0])), 'un deux');
    assert.equal(byTag(doc, 'img')[0].attrs.src, 'x.png');
});

test('HTML : attributs booléens, apostrophes et entités', () => {
    const doc = parseHTML(`<a id="l" href='a.pdf' download data-x="1&amp;2">x</a>`);
    const a = byId(doc, 'l');
    assert.equal(a.attrs.download, '');
    assert.equal(a.attrs.href, 'a.pdf');
    assert.equal(a.attrs['data-x'], '1&2');
});

test('liens locaux : externes ignorés, fichiers et fragments absents détectés', () => {
    const doc = parseHTML(`<a href="https://x.org">x</a><a href="mailto:a@b.c">m</a>
        <img src="data:image/png;base64,AA"><a href="absent.html">a</a>
        <a href="page.html#ici">ok</a><a href="page.html#ailleurs">ko</a>`);
    assert.deepEqual(localRefs(doc).map(r => r.value), ['absent.html', 'page.html#ici', 'page.html#ailleurs']);
    const exists = f => f === 'page.html';
    const idsOf = () => new Set(['ici']);
    assert.deepEqual(brokenRefs('index.html', doc, exists, idsOf), ['absent.html', 'page.html#ailleurs']);
});

test('liens locaux : la racine du site se résout vers index.html', () => {
    const doc = parseHTML(`<a href="/#ici">a</a><a href="/">b</a>`);
    const existsPour = [], idsPour = [];
    const exists = f => { existsPour.push(f); return true; };
    const idsOf = f => { idsPour.push(f); return new Set(['ici']); };
    assert.deepEqual(brokenRefs('contact.html', doc, exists, idsOf), []);
    assert.deepEqual(existsPour, ['index.html', 'index.html'], 'la racine est index.html, pas la page courante ni un chemin vide');
    assert.deepEqual(idsPour, ['index.html'], 'le fragment est cherché dans index.html');
});

test('ids : data-id et autres attributs en -id ne comptent pas', () => {
    assert.deepEqual(idsIn('<p data-id="faux" id="vrai">'), new Set(['vrai']));
    assert.deepEqual(idsIn('<p aria-id="faux" xid="faux">'), new Set());
});

test('CSS : règles, @media imbriqué, @import et @keyframes', () => {
    const rules = parseCSS(`@import url('x.css');
        :root { --a: 1px; }
        /* commentaire { } */
        .x, .y .z { opacity: 0; color: red }
        @keyframes k { 0% { opacity: 0 } }
        @media (max-width: 720px) { .x { font-size: 16px; } }`);
    assert.equal(rulesFor(rules, ':root')[0].decls['--a'], '1px');
    assert.equal(rulesFor(rules, '.y .z')[0].decls.opacity, '0');
    assert.deepEqual(rulesFor(rules, '.x', { media: null }).map(r => r.decls.opacity), ['0']);
    assert.equal(rulesFor(rules, '.x', { media: '(max-width: 720px)' })[0].decls['font-size'], '16px');
    assert.ok(rulesFor(rules, '0%')[0].at[0].startsWith('@keyframes'));
});
