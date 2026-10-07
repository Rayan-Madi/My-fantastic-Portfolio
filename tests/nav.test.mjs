import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCSS, parseCSS, rulesFor } from './helpers/css.mjs';
import { PAGES, EXTERNAL, loadPage, parseHTML, byClass, byTag, hasClass, readText } from './helpers/html.mjs';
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

// Règles des feuilles locales liées par la page, dans l'ordre des <link> ;
// une feuille externe (Google Fonts, tâche 9) n'est pas lue : elle ne
// déclare que des @font-face. `replace` substitue le texte d'une feuille
// (témoins).
function pageRules(doc, replace = {}) {
    return byTag(doc, 'link').filter(l => l.attrs.rel === 'stylesheet' && !EXTERNAL.test(l.attrs.href))
        .flatMap(l => parseCSS(replace[l.attrs.href] ?? readText(l.attrs.href)));
}

test('pageRules : une feuille externe (Google Fonts) est ignorée, les feuilles locales restent lues', () => {
    const doc = parseHTML('<head>'
        + '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&display=swap">'
        + `<link rel="stylesheet" href="${BASE}"></head>`);
    assert.deepEqual(pageRules(doc), loadCSS(BASE));
});

// La page avec ou sans la classe js, menu ouvert ou non.
function pageIn(page, { js, open = false }) {
    const doc = loadPage(page);
    byTag(doc, 'html')[0].attrs.class = js ? 'js' : '';
    if (open) byClass(doc, 'nav-links')[0].attrs.class += ' open';
    return doc;
}

const POSITIONED = ['relative', 'absolute', 'fixed', 'sticky'];
const tagOf = n => `<${n.tag}${n.attrs.class ? '.' + n.attrs.class : ''}>`;
// Un axe rogne s'il n'est pas en visible, ou si l'autre axe n'est ni
// visible ni clip (visible devient alors auto).
const clips = (me, other) => me !== 'visible' || !['visible', 'clip'].includes(other);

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
            const who = `${label}, ${tagOf(n)}`;
            check(n, 'display', v => v !== 'none', who);
            check(n, 'visibility', v => v !== 'hidden' && v !== 'collapse', who);
            check(n, 'opacity', v => v === undefined || Number(v) > 0, who);
            const get = prop => cascaded(rules, n, prop, { width });
            const x = get('overflow-x') ?? 'visible', y = get('overflow-y') ?? 'visible';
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
        // top: 100% ne pose le panneau sous la barre que si son bloc conteneur est
        // l'en-tête ou la barre, tous deux pleine largeur : le plus proche ancêtre
        // positionné doit être l'un des deux. Seule `position` compte : un bloc
        // conteneur créé par un flou ou une transformation n'est pas une ancre.
        let anchor = links.parent;
        while (anchor && anchor.tag !== '#root'
            && !POSITIONED.includes(cascaded(rules, anchor, 'position', { width }))) anchor = anchor.parent;
        if (!anchor || anchor.tag === '#root') {
            out.push(`${width}px, .nav-links ouvert : aucun ancêtre positionné, panneau placé contre la fenêtre`);
        } else {
            if (anchor.tag !== 'header' && !hasClass(anchor, 'navbar')) {
                out.push(`${width}px, .nav-links ouvert : ancré à ${tagOf(anchor)}, ni à l'en-tête ni à la barre`);
            }
            // Le panneau est placé sous la boîte de l'ancre (top: 100%) et tient
            // dans sa largeur (left: 0, right: 0) : il disparaît en entier dès
            // que l'ancre rogne l'axe vertical ou limite sa peinture à sa boîte.
            // Seule l'ancre compte : un élément entre les deux (la barre non
            // positionnée) ne rogne pas un descendant en position absolue.
            const get = prop => cascaded(rules, anchor, prop, { width });
            const x = get('overflow-x') ?? 'visible', y = get('overflow-y') ?? 'visible';
            const cut = [
                ...(clips(y, x) ? [`overflow ${x} ${y}`] : []),
                ...(/\b(paint|content|strict)\b/.test(get('contain') ?? '') ? [`contain: ${get('contain')}`] : []),
                // Toute valeur autre que none est signalée, à dessein plus strict que le navigateur.
                ...((get('clip-path') ?? 'none') !== 'none' ? [`clip-path: ${get('clip-path')}`] : [])
            ];
            if (cut.length) out.push(`${width}px, .nav-links ouvert : ${tagOf(anchor)} rogne le panneau placé sous sa boîte (${cut.join(', ')})`);
        }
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
// Plusieurs retouches à la suite ; chacune doit modifier la feuille.
const both = (...steps) => css => steps.reduce((c, step) => {
    const next = step(c);
    assert.notEqual(next, c, 'chaque étape du défaut doit modifier la feuille');
    return next;
}, css);
const headerStatic = drop(/(^header \{[^}]*?)position: sticky;/m, '$1position: static;');
const headerNoBlur = drop(/(^header \{[^}]*?)\s*backdrop-filter: blur\(10px\);\s*-webkit-backdrop-filter: blur\(10px\);/m, '$1');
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
    ['panneau de largeur fixe', { js: true, open: true }, add('.js .nav-links { width: 240px; }')],
    // Mesuré dans Chromium 152 à 375 × 812, menu ouvert : livré, panneau à y = 63.
    // En-tête statique : toujours 63, le backdrop-filter de l'en-tête le garde
    // comme bloc conteneur ; signalé quand même, l'ancre ne doit pas dépendre d'un flou.
    ['panneau sans ancre : en-tête en position: static', { js: true, open: true }, headerStatic],
    // Sans le flou en plus : panneau à y = 812, sous la fenêtre.
    ['panneau sous la fenêtre : en-tête statique et sans flou', { js: true, open: true }, both(headerStatic, headerNoBlur)],
    // Ancré au <body> : panneau à y = 3088, au bas de la page.
    ['panneau ancré au <body> : en-tête statique, sans flou, body en position: relative', { js: true, open: true },
        both(headerStatic, headerNoBlur, add('body { position: relative; }'))],
    // Rognage par l'ancre, mesuré dans Chromium 152 à 375 × 812, menu ouvert :
    // au centre du premier lien, elementFromPoint rend le <h1> du héros au lieu du lien.
    ['panneau rogné par l\'en-tête (overflow: hidden)', { js: true, open: true }, add('header { overflow: hidden; }')],
    ['panneau rogné par la barre devenue ancre (position: relative et overflow: hidden)', { js: true, open: true },
        add('.js .navbar { position: relative; overflow: hidden; }')],
    ['panneau rogné par l\'en-tête en overflow-x seul (overflow-y visible devient auto)', { js: true, open: true },
        add('header { overflow-x: hidden; }')],
    ['panneau rogné par l\'en-tête (contain: paint)', { js: true, open: true }, add('header { contain: paint; }')],
    ['panneau rogné par l\'en-tête (contain: content, qui comprend paint)', { js: true, open: true },
        add('header { contain: content; }')],
    ['panneau rogné par l\'en-tête (contain: strict, qui comprend paint)', { js: true, open: true },
        add('header { contain: strict; }')],
    ['panneau rogné par l\'en-tête (clip-path: inset(0))', { js: true, open: true }, add('header { clip-path: inset(0); }')]
];

for (const [name, state, defect] of DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const css = defect(readText(BASE));
        assert.notEqual(css, readText(BASE), 'le défaut doit modifier la feuille');
        assert.ok(problemsAt('index.html', state, { [BASE]: css }).length > 0, 'défaut non signalé');
    });
}

// Contre-témoin : la barre positionnée est une ancre valable, pleine largeur et
// de même bas que l'en-tête (panneau à y = 63 dans Chromium 152, comme livré).
test('contre-témoin : panneau ancré à la barre (.navbar en position: relative), rien de signalé', () => {
    const css = add('.js .navbar { position: relative; }')(readText(BASE));
    assert.deepEqual(problemsAt('index.html', { js: true, open: true }, { [BASE]: css }), []);
});

// Contre-témoins du rognage, mesurés dans Chromium 152 à 375 × 812, menu
// ouvert : le premier lien reste sous le pointeur dans les trois cas.
const NOT_CLIPPING = [
    // Le panneau tient dans la largeur de l'en-tête : rogner l'axe x seul ne
    // le touche pas, et clip ne fait pas passer l'axe y de visible à auto.
    ['en-tête en overflow-x: clip', add('header { overflow-x: clip; }')],
    // Barre non positionnée : le panneau, en position absolue, échappe à son overflow.
    ['barre non positionnée en overflow: hidden', add('.js .navbar { overflow: hidden; }')],
    ['en-tête en contain: layout (sans paint)', add('header { contain: layout; }')]
];
for (const [name, defect] of NOT_CLIPPING) {
    test(`contre-témoin : ${name}, rien de signalé`, () => {
        const css = defect(readText(BASE));
        assert.notEqual(css, readText(BASE), 'la retouche doit modifier la feuille');
        assert.deepEqual(problemsAt('index.html', { js: true, open: true }, { [BASE]: css }), []);
    });
}
