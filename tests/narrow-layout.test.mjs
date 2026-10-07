// Contact et Projets entre 410 et 820 px (spec 3.5) : la colonne de
// contenu prend toute la largeur de la page, le canevas se cale sur la
// gouttière commune. Les valeurs sont celles que la cascade donne aux
// vrais éléments des deux pages, toutes feuilles liées comprises : une
// règle posée plus loin, une @media qui ne s'applique pas ou un sélecteur
// écrit autrement comptent comme dans le navigateur. Ce sont des valeurs
// déclarées, pas une mise en page : la mesure à 768 px reste la preuve
// du rendu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageRules } from './helpers/css.mjs';
import { byId, byTag, hasClass, loadPage, readText } from './helpers/html.mjs';
import { cascaded } from './helpers/cascade.mjs';

// page, id du bandeau de tête (canevas puis .wrap), feuille propre, marge haute du canevas
const PAGES = [
    ['contact.html', 'contact-page', 'assets/css/contact.css', '16px'],
    ['mesprojets.html', 'page-head', 'assets/css/projets.css', '14px']
];
const WIDTHS = [410, 600, 768, 820];
const GUT = 'var(--gut)';
const SIDES = ['top', 'right', 'bottom', 'left'];
// Marge latérale de la colonne : nulle, ou auto (absorbée par width: 100%).
const flush = v => v === undefined || v === 'auto' || /^0(?:px)?$/.test(v);
const tagOf = n => `<${n.tag}${n.attrs.id ? '#' + n.attrs.id : n.attrs.class ? '.' + n.attrs.class : ''}>`;

// Élément qui fixe la propriété personnalisée `name` pour `el` (elle
// s'hérite) : lui-même ou son plus proche ancêtre qui la déclare.
function definer(rules, el, name, width) {
    for (let n = el; n && n.tag !== '#root'; n = n.parent) {
        const value = cascaded(rules, n, name, { width });
        if (value !== undefined) return { node: n, value };
    }
    return null;
}

// Écarts à la mise en page attendue ; [] si tout va bien.
function layoutProblems(page, headId, top, replace = {}) {
    const doc = loadPage(page);
    const rules = pageRules(doc, replace);
    const [html] = byTag(doc, 'html');
    const head = byId(doc, headId), scene = byId(doc, 'scene');
    const wrap = head?.children.find(n => n.tag !== '#text' && hasClass(n, 'wrap'));
    if (!head || scene?.parent !== head || !wrap) return [`${page} : #${headId} doit contenir #scene et une .wrap`];
    const out = [];
    for (const width of WIDTHS) {
        const get = (el, prop) => cascaded(rules, el, prop, { width });
        const expect = (el, who, prop, ok, wanted) => {
            const got = get(el, prop);
            if (!ok(got)) out.push(`${width}px, ${who} : ${prop} = ${got}, attendu ${wanted}`);
        };
        // Gouttière commune : celle de la racine, que l'en-tête et le pied
        // du site utilisent aussi ; une redéfinition plus bas les sépare.
        const fromRoot = (el, who, name) => {
            const d = definer(rules, el, name, width);
            if (d?.node !== html) out.push(`${width}px, ${who} : ${name} ${d ? `redéfinie sur ${tagOf(d.node)}` : 'jamais définie'}`);
            return d;
        };

        // Colonne de contenu : toute la largeur, sans décalage, gouttière intérieure commune.
        expect(wrap, '.wrap', 'width', v => v === '100%', '100%');
        expect(wrap, '.wrap', 'max-width', v => v === undefined || v === 'none' || v === 'var(--wrap)', 'none ou var(--wrap)');
        if (get(wrap, 'max-width') === 'var(--wrap)') {
            const d = fromRoot(wrap, '.wrap', '--wrap');
            if (d && !(/^\d+(?:\.\d+)?px$/.test(d.value) && parseFloat(d.value) > 820)) {
                out.push(`${width}px, .wrap : --wrap = ${d.value}, plafonne la colonne sous 820 px`);
            }
        }
        for (const side of ['left', 'right']) {
            expect(wrap, '.wrap', `margin-${side}`, flush, '0 ou auto');
            expect(wrap, '.wrap', `padding-${side}`, v => v === GUT, GUT);
        }
        fromRoot(wrap, '.wrap', '--gut');

        // Canevas : sous la marge haute du bandeau, sur la gouttière à gauche et à droite.
        [top, GUT, '0', GUT].forEach((wanted, i) => expect(scene, '#scene', `margin-${SIDES[i]}`, v => v === wanted, wanted));
        expect(scene, '#scene', 'width', v => v === `calc(100% - 2 * ${GUT})`, `calc(100% - 2 * ${GUT})`);
        fromRoot(scene, '#scene', '--gut');
    }
    return out;
}

for (const [page, headId, , top] of PAGES) {
    test(`${page} : entre 410 et 820 px, colonne de contenu pleine largeur et canevas centré sur la gouttière commune`, () => {
        assert.deepEqual(layoutProblems(page, headId, top), []);
    });
}

/* ─── Témoins ──────────────────────────────────────────────
   Chaque défaut, appliqué à la feuille propre de la page, doit être
   signalé par le contrôle qu'il casse. */

const add = rule => css => `${css}\n@media (max-width: 820px) { ${rule} }\n`;
const swap = (from, to) => css => css.replace(from, to);
// Plusieurs retouches à la suite ; chacune doit modifier la feuille.
const steps = (...fs) => css => fs.reduce((c, f) => {
    const next = f(c);
    assert.notEqual(next, c, 'chaque étape du défaut doit modifier la feuille');
    return next;
}, css);
const C = 'contact.html', P = 'mesprojets.html';
const OLD_SCENE = top => swap(/margin: \d+px var\(--gut\) 0;\s*width: calc\(100% - 2 \* var\(--gut\)\);/,
    `margin: ${top} 22px 0; width: calc(100% - 44px);`);

// page, défaut, retouche, extrait attendu dans un des écarts signalés
const DEFECTS = [
    [C, 'colonne ramenée à la largeur de son contenu (défaut d\'origine)', swap('.contact-page .wrap { width: 100%; }', ''), '.wrap : width'],
    [P, 'colonne ramenée à la largeur de son contenu (défaut d\'origine)', swap('.page-head .wrap { width: 100%; }', ''), '.wrap : width'],
    [C, 'canevas sur l\'ancienne marge fixe de 22 px (défaut d\'origine)', OLD_SCENE('16px'), '#scene : margin-left'],
    [P, 'canevas sur l\'ancienne marge fixe de 22 px (défaut d\'origine)', OLD_SCENE('14px'), '#scene : margin-left'],
    [C, 'width: auto posée plus loin sur la colonne', add('.contact-page .wrap { width: auto; }'), '.wrap : width'],
    [C, 'inline-size: auto posée plus loin sur la colonne', add('.contact-page .wrap { inline-size: auto; }'), '.wrap : width'],
    [P, 'pleine largeur réservée à l\'impression (@media print and (max-width: 820px))',
        steps(swap('.page-head .wrap { width: 100%; }', ''),
            css => `${css}\n@media print and (max-width: 820px) { .page-head .wrap { width: 100%; } }\n`), '.wrap : width'],
    [C, 'pleine largeur seulement à partir de 600 px', swap('.contact-page .wrap { width: 100%; }',
        '@media (min-width: 600px) { .contact-page .wrap { width: 100%; } }'), '410px, .wrap : width'],
    [P, 'colonne plafonnée à 420 px', add('.page-head .wrap { max-width: 420px; }'), '.wrap : max-width'],
    [P, '--wrap ramenée à 400 px sur la colonne', add('.page-head .wrap { --wrap: 400px; }'), '.wrap : --wrap'],
    [P, '--wrap ramenée à 600 px à la racine', add(':root { --wrap: 600px; }'), '.wrap : --wrap = 600px'],
    [C, 'colonne décalée par une marge gauche', add('.contact-page .wrap { margin-left: var(--gut); }'), '.wrap : margin-left'],
    [C, 'colonne sur une gouttière à part (padding: 0 12px)', add('.contact-page .wrap { padding: 0 12px; }'), '.wrap : padding-left'],
    [C, 'margin-left: 0 posée plus loin sur le canevas', add('#scene { margin-left: 0; }'), '#scene : margin-left'],
    [P, 'margin-inline-start: 0 posée plus loin sur le canevas', add('#scene { margin-inline-start: 0; }'), '#scene : margin-left'],
    [P, 'anciennes valeurs du canevas reposées plus loin dans la même @media',
        add('#scene { margin: 14px 22px 0; width: calc(100% - 44px); }'), '#scene : margin-left'],
    [C, 'canevas pleine largeur', add('#scene { width: 100%; }'), '#scene : width'],
    [C, 'canevas collé à la colonne (marge haute nulle)', add('#scene { margin-top: 0; }'), '#scene : margin-top'],
    [C, '--gut redéfinie sur le canevas seul', add('#scene { --gut: 8px; }'), '#scene : --gut'],
    [P, '--gut redéfinie sur le bandeau : colonne et canevas d\'accord entre eux, plus avec le site',
        add('.page-head { --gut: 8px; }'), '--gut']
];

for (const [page, name, defect, expected] of DEFECTS) {
    test(`témoin : ${page}, ${name}, est signalé`, () => {
        const [, headId, sheet, top] = PAGES.find(p => p[0] === page);
        const css = defect(readText(sheet));
        assert.notEqual(css, readText(sheet), 'le défaut doit modifier la feuille');
        const found = layoutProblems(page, headId, top, { [sheet]: css });
        assert.ok(found.some(p => p.includes(expected)), `attendu « ${expected} », signalé : ${JSON.stringify(found)}`);
    });
}

// Contre-témoins : la même mise en page écrite autrement, rien de signalé.
const SAME = [
    [P, 'sélecteur enfant .page-head > .wrap', swap('.page-head .wrap {', '.page-head > .wrap {')],
    [C, 'largeur logique (inline-size: 100%)', swap('.contact-page .wrap { width: 100%; }', '.contact-page .wrap { inline-size: 100%; }')],
    [C, 'marges du canevas en margin-inline', swap('margin: 16px var(--gut) 0;', 'margin: 16px 0 0; margin-inline: var(--gut);')]
];

for (const [page, name, change] of SAME) {
    test(`contre-témoin : ${page}, ${name}, rien de signalé`, () => {
        const [, headId, sheet, top] = PAGES.find(p => p[0] === page);
        const css = change(readText(sheet));
        assert.notEqual(css, readText(sheet), 'la retouche doit modifier la feuille');
        assert.deepEqual(layoutProblems(page, headId, top, { [sheet]: css }), []);
    });
}
