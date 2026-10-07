import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCSS, parseCSS, rulesFor } from './helpers/css.mjs';
import { PAGES, loadPage, byClass, byTag, readText } from './helpers/html.mjs';
import { cascaded } from './helpers/cascade.mjs';

const rules = loadCSS('assets/css/base.css');
const M = '(max-width: 720px)';

test('menu replié seulement avec JS, panneau pleine largeur', () => {
    assert.ok(rulesFor(rules, '.js .nav-links', { media: M })
        .some(r => r.decls.display === 'none' && r.decls['justify-self'] === 'stretch'));
    assert.ok(rulesFor(rules, '.js .nav-links.open', { media: M }).some(r => r.decls.display === 'flex'));
    assert.deepEqual(rulesFor(rules, '.nav-links', { media: M }).filter(r => r.decls.display === 'none'), [],
        'sans JS, .nav-links ne doit jamais être masquée');
});

test('hamburger affiché seulement avec JS', () => {
    assert.ok(rulesFor(rules, '.js .hamburger', { media: M }).some(r => r.decls.display === 'block'));
    assert.deepEqual(rulesFor(rules, '.hamburger', { media: M }).filter(r => r.decls.display === 'block'), []);
});

test('liens du menu mobile en 16 px', () => {
    assert.ok(rulesFor(rules, '.nav-links a', { media: M }).some(r => r.decls['font-size'] === '16px'));
});

test('sans JS, les liens passent sous le logo s\'ils ne tiennent pas', () => {
    assert.ok(rulesFor(rules, 'html:not(.js) .navbar', { media: M }).some(r => r.decls['flex-wrap'] === 'wrap'));
});

/* ─── Valeurs effectives ──────────────────────────────────
   Les tests ci-dessus cherchent des règles précises ; ceux-ci calculent
   ce que chaque élément du menu reçoit vraiment, toutes feuilles de la
   page comprises, et attrapent donc un masquage écrit autrement. */

const WIDTHS = [320, 375, 720];
const BASE = 'assets/css/base.css';

// Règles des feuilles liées par la page, dans l'ordre des <link> ;
// `replace` substitue le texte d'une feuille (témoins).
function pageRules(doc, replace = {}) {
    return byTag(doc, 'link').filter(l => l.attrs.rel === 'stylesheet')
        .flatMap(l => parseCSS(replace[l.attrs.href] ?? readText(l.attrs.href)));
}

// La page avec ou sans la classe js, menu ouvert ou non.
function pageIn(page, { js, open = false }) {
    const doc = loadPage(page);
    byTag(doc, 'html')[0].attrs.class = js ? 'js' : '';
    if (open) byClass(doc, 'nav-links')[0].attrs.class += ' open';
    return doc;
}

// Écarts au comportement attendu du menu mobile ; [] si tout va bien.
function navProblems(doc, rules, width, { js, open = false }) {
    const out = [];
    const check = (el, prop, ok, who) => {
        const got = cascaded(rules, el, prop, { width });
        if (!ok(got)) out.push(`${width}px, ${who} : ${prop} = ${got}`);
    };
    const [navbar] = byClass(doc, 'navbar'), [links] = byClass(doc, 'nav-links'), [burger] = byClass(doc, 'hamburger');
    const anchors = byTag(links, 'a');
    if (anchors.length !== 3) out.push(`${anchors.length} liens au lieu de 3`);
    // Élément visible : ni lui ni aucun ancêtre n'est retiré, rendu invisible,
    // ou replié à une hauteur ou une largeur nulle qui rogne son contenu.
    const zero = v => v !== undefined && /^[+-]?0*\.?0+(?:[a-z]+|%)?$/i.test(v);
    const shown = (el, label) => {
        for (let n = el; n && n.tag !== '#root'; n = n.parent) {
            const who = `${label}, <${n.tag}${n.attrs.class ? '.' + n.attrs.class : ''}>`;
            check(n, 'display', v => v !== 'none', who);
            check(n, 'visibility', v => v !== 'hidden' && v !== 'collapse', who);
            check(n, 'opacity', v => v === undefined || Number(v) > 0, who);
            // Un axe rogne s'il n'est pas en visible, ou si l'autre axe n'est
            // ni visible ni clip (visible devient alors auto).
            const get = prop => cascaded(rules, n, prop, { width });
            const x = get('overflow-x') ?? 'visible', y = get('overflow-y') ?? 'visible';
            const clips = (me, other) => me !== 'visible' || !['visible', 'clip'].includes(other);
            const shut = [...(clips(y, x) ? ['height', 'max-height'] : []), ...(clips(x, y) ? ['width', 'max-width'] : [])]
                .filter(p => zero(get(p)));
            if (shut.length) out.push(`${width}px, ${who} : ${shut.map(p => `${p} = ${get(p)}`).join(', ')} et overflow ${x} ${y}`);
        }
    };
    const visible = () => anchors.forEach((a, i) => shown(a, `lien ${i + 1}`));
    // Avec JS, le hamburger est le seul moyen d'ouvrir le menu : affiché,
    // et visible comme les liens (lui et ses ancêtres).
    const burgerShown = () => {
        check(burger, 'display', v => v !== undefined && v !== 'none', '.hamburger');
        shown(burger, '.hamburger');
    };
    anchors.forEach((a, i) => check(a, 'font-size', v => v === '16px', `lien ${i + 1}`));

    if (!js) {
        check(burger, 'display', v => v === 'none', '.hamburger');
        check(navbar, 'display', v => v === 'flex', '.navbar');
        check(navbar, 'flex-wrap', v => v === 'wrap', '.navbar');
        check(links, 'position', v => v !== 'absolute' && v !== 'fixed', '.nav-links');
        visible();
    } else if (!open) {
        burgerShown();
        check(links, 'display', v => v === 'none', '.nav-links fermé');
    } else {
        burgerShown();
        check(links, 'display', v => v === 'flex', '.nav-links ouvert');
        check(links, 'position', v => v === 'absolute', '.nav-links ouvert');
        check(links, 'top', v => v === '100%', '.nav-links ouvert');   // sous la barre, pas sur le hamburger
        check(links, 'left', v => v === '0', '.nav-links ouvert');
        check(links, 'right', v => v === '0', '.nav-links ouvert');
        check(links, 'justify-self', v => v === 'stretch', '.nav-links ouvert');
        check(links, 'width', v => v === undefined || v === 'auto', '.nav-links ouvert');
        check(links, 'max-width', v => v === undefined || v === 'none', '.nav-links ouvert');
        visible();
    }
    return out;
}

const problemsAt = (page, state, replace) => {
    const doc = pageIn(page, state);
    return WIDTHS.flatMap(w => navProblems(doc, pageRules(doc, replace), w, state));
};

for (const page of PAGES) {
    test(`${page} : sans JS, trois liens visibles en 16 px, barre qui passe à la ligne, pas de hamburger`, () => {
        assert.deepEqual(problemsAt(page, { js: false }), []);
    });
    test(`${page} : avec JS, menu replié et hamburger affiché`, () => {
        assert.deepEqual(problemsAt(page, { js: true }), []);
    });
    test(`${page} : avec JS, menu ouvert en panneau pleine largeur sous la barre, liens en 16 px`, () => {
        assert.deepEqual(problemsAt(page, { js: true, open: true }), []);
    });
}

// Témoins : chaque défaut, appliqué à base.css, doit être signalé.
const add = (rule, media = '(max-width: 720px)') => css => `${css}\n@media ${media} { ${rule} }\n`;
const drop = (re, keep = '') => css => css.replace(re, keep);
const DEFECTS = [
    ['liens masqués sans JS (ancien défaut)', { js: false }, add('.nav-links { display: none; }')],
    ['liens masqués via html:not(.js)', { js: false }, add('html:not(.js) .nav-links { display: none; }')],
    ['liens masqués via .navbar .nav-links', { js: false }, add('.navbar .nav-links { display: none; }')],
    ['liens masqués sous 600 px', { js: false }, add('.nav-links { display: none; }', '(max-width: 600px)')],
    ['liens rendus invisibles sans JS', { js: false }, add('html:not(.js) .nav-links li { visibility: hidden; }')],
    ['hamburger en inline-block sans JS', { js: false }, add('.hamburger { display: inline-block; }')],
    ['hamburger affiché sans JS (ancien défaut)', { js: false }, add('.hamburger { display: block; }')],
    ['barre sans display: flex, wrap inerte sur la grille', { js: false },
        drop(/(html:not\(\.js\) \.navbar \{[^}]*?)display: flex;/, '$1')],
    ['barre sans flex-wrap', { js: false }, drop(/(html:not\(\.js\) \.navbar \{[^}]*?)flex-wrap: wrap;/, '$1')],
    ['liens à 12 px sans JS', { js: false }, add('html:not(.js) .nav-links a { font: 500 12px/1 sans-serif; }')],
    ['menu jamais replié avec JS', { js: true }, drop(/(\.js \.nav-links \{[^}]*?)display: none;/, '$1')],
    ['hamburger absent avec JS', { js: true }, drop(/\.js \.hamburger \{[^}]*\}/)],
    ['hamburger invisible avec JS, menu replié', { js: true }, add('.js .hamburger { visibility: hidden; }')],
    ['hamburger transparent avec JS, menu ouvert', { js: true, open: true }, add('.js .hamburger { opacity: 0; }')],
    ['barre transparente avec JS, menu replié (ancêtre du hamburger)', { js: true }, add('.js .navbar { opacity: 0; }')],
    ['liens à 12 px dans le menu ouvert', { js: true, open: true }, add('.js .nav-links a { font-size: 12px; }')],
    ['panneau ouvert en display: block', { js: true, open: true }, add('.js .nav-links.open { display: block; }')],
    ['panneau plus en position absolue', { js: true, open: true }, drop(/position: absolute;\s*top: 100%; left: 0; right: 0;/)],
    ['panneau posé sur la barre (top: 100% devenu top: 0)', { js: true, open: true }, drop(/top: 100%;/, 'top: 0;')],
    ['panneau remonté par une règle ajoutée', { js: true, open: true }, add('.js .nav-links { top: 0; }')],
    ['liens repliés sans JS (max-height: 0 et overflow: hidden)', { js: false },
        add('.nav-links { max-height: 0; overflow: hidden; }')],
    ['panneau ouvert replié (max-height: 0 et overflow: hidden)', { js: true, open: true },
        add('.js .nav-links { max-height: 0; overflow: hidden; }')],
    ['éléments de liste à hauteur nulle (height: 0 et overflow-y: clip)', { js: false },
        add('.nav-links li { height: 0; overflow-y: clip; }')],
    ['liste à largeur nulle sans JS (width: 0 et overflow-x: hidden)', { js: false },
        add('html:not(.js) .nav-links { width: 0; overflow-x: hidden; }')],
    ['panneau ouvert replié par overflow-x seul (overflow-y visible devient auto)', { js: true, open: true },
        add('.js .nav-links { max-height: 0; overflow-x: auto; }')],
    ['panneau sans justify-self: stretch', { js: true, open: true }, drop(/justify-self: stretch;/)],
    ['panneau de largeur fixe', { js: true, open: true }, add('.js .nav-links { width: 240px; }')]
];

for (const [name, state, defect] of DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const css = defect(readText(BASE));
        assert.notEqual(css, readText(BASE), 'le défaut doit modifier la feuille');
        assert.ok(problemsAt('index.html', state, { [BASE]: css }).length > 0, 'défaut non signalé');
    });
}
