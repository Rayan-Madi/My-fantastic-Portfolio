import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, parseHTML, loadPage, byClass, byTag, descendants, hasClass, text, readText } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';

const FIRST_SCREEN = {
    'index.html': doc => byClass(doc, 'hero'),
    'mesprojets.html': doc => [...byClass(doc, 'page-head'), byClass(doc, 'project-section')[0]].filter(Boolean),
    'contact.html': doc => byClass(doc, 'contact-inner')
};

// Le conteneur lui-même compte : la première fiche Projets est un conteneur.
const revealed = containers => containers.flatMap(c => [c, ...descendants(c)]).filter(n => hasClass(n, 'reveal'));

test('témoin : un .reveal dans le premier écran est détecté', () => {
    const doc = parseHTML('<div class="hero"><div><h1 class="reveal">x</h1></div></div><p class="reveal">hors</p>');
    assert.equal(revealed(FIRST_SCREEN['index.html'](doc)).length, 1);
});

for (const page of PAGES) {
    test(`${page} : aucun .reveal dans le premier écran`, () => {
        const containers = FIRST_SCREEN[page](loadPage(page));
        assert.ok(containers.length > 0, 'conteneurs du premier écran introuvables');
        assert.deepEqual(revealed(containers).map(n => `${n.tag}.${n.attrs.class}`), []);
    });

    test(`${page} : classe js posée dans <head> par un script classique`, () => {
        const head = byTag(loadPage(page), 'head')[0];
        const inline = byTag(head, 'script').filter(s => !s.attrs.src && !s.attrs.type);
        assert.ok(inline.some(s => /document\.documentElement\.classList\.add\(\s*'js'\s*\)/.test(text(s))));
    });
}

test('base.css : .js .reveal masque, .reveal seule jamais', () => {
    const rules = loadCSS('assets/css/base.css');
    const hides = r => r.decls.opacity === '0';
    assert.ok(rulesFor(rules, '.js .reveal', { media: null }).some(hides), '.js .reveal { opacity: 0 } manquante');
    assert.deepEqual(rules.filter(r => r.selectors.includes('.reveal') && hides(r)).map(r => r.selectors.join(', ')), []);
});

test('base.css : en mouvement réduit, .js .reveal reste visible', () => {
    const rules = loadCSS('assets/css/base.css');
    assert.ok(rulesFor(rules, '.js .reveal', { media: 'prefers-reduced-motion: reduce' }).some(r => r.decls.opacity === '1'));
});

test('ui.js et contact.js n\'attendent pas DOMContentLoaded', () => {
    for (const file of ['assets/js/ui.js', 'assets/js/contact.js']) assert.doesNotMatch(readText(file), /DOMContentLoaded/, file);
});
