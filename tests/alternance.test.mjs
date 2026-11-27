import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, loadPage, parseHTML, all, byClass, byTag, hasClass, text, norm, readText } from './helpers/html.mjs';
import { pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';
import { rgb, rgba, composer, contraste } from './helpers/couleurs.mjs';

/* Spec 5.7 (26/11) : Rayan est en alternance chez Maestro Media depuis
   septembre 2026. Le portfolio devient une vitrine, sans appel à
   l'embauche. */

/* ─── Pastille de la barre, sur les trois pages ────────────
   « En alternance · Maestro Media », vers le Parcours, précédée d'un point
   orange décoratif (span aria-hidden, sans texte) à 3:1 au moins sur le
   fond de la barre (fond du header composé sur --bg) ; texte à 4,5:1. Plus
   de point vert dessiné par .nav-status::before. La pastille est masquée
   sous 980 px : elle est lue à 1024 et 1440 px. */
const PASTILLE = 'En alternance · Maestro Media';
const PARCOURS = 'index.html#parcours';
const LARGES = [1024, 1440];

const racine = doc => byTag(doc, 'html')[0];
// var(--x) remplacées par leur valeur sur :root (jetons de base.css).
const resoudre = (rules, doc, v, width) => v.replace(/var\((--[\w-]+)\)/g, (_, nom) => {
    const r = cascaded(rules, racine(doc), nom, { width });
    if (r === undefined) throw new Error(`${nom} jamais définie`);
    return resoudre(rules, doc, r, width);
});
const fondDe = (rules, el, width) => cascaded(rules, el, 'background-color', { width }) ?? cascaded(rules, el, 'background', { width });
// Teinte en degrés d'une couleur [r, g, b] ; orange : de 20 à 45°.
function teinte([r, g, b]) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (max === min) return 0;
    const h = max === r ? (g - b) / (max - min) : max === g ? 2 + (b - r) / (max - min) : 4 + (r - g) / (max - min);
    return (h * 60 + 360) % 360;
}

export function ecartsPastille(page, doc = loadPage(page), rules = pageRules(doc)) {
    const liens = byClass(doc, 'nav-status');
    if (liens.length !== 1) return [`${page} : ${liens.length} pastilles dans la barre`];
    const [a] = liens, out = [];
    if (norm(text(a)) !== PASTILLE) out.push(`${page} : « ${norm(text(a))} »`);
    if (a.attrs.href !== PARCOURS) out.push(`${page} : mène à ${a.attrs.href}`);
    const enfants = all(a, n => !n.tag.startsWith('#'));
    const point = enfants.length === 1 && enfants[0].tag === 'span' && hasClass(enfants[0], 'status-dot') ? enfants[0] : null;
    if (!point) out.push(`${page} : un seul élément attendu dans la pastille, le point (span.status-dot)`);
    else {
        if (point.attrs['aria-hidden'] !== 'true') out.push(`${page} : point sans aria-hidden="true"`);
        if (norm(text(point))) out.push(`${page} : point avec du texte`);
    }
    if (rules.some(r => r.selectors.some(s => /\.nav-status::?before/.test(s)))) out.push(`${page} : .nav-status::before encore là (ancien point vert)`);
    const [header] = byTag(doc, 'header');
    for (const width of LARGES) {
        const barre = composer(rgba(resoudre(rules, doc, fondDe(rules, header, width), width)), rgb(resoudre(rules, doc, 'var(--bg)', width)));
        const texte = rgb(resoudre(rules, doc, cascaded(rules, a, 'color', { width }), width));
        if (contraste(texte, barre) < 4.5) out.push(`${page}, ${width} px : texte à ${contraste(texte, barre).toFixed(2)}:1`);
        if (!point) continue;
        const c = rgb(resoudre(rules, doc, fondDe(rules, point, width) ?? 'transparent', width));
        if (!c) { out.push(`${page}, ${width} px : point sans couleur de fond opaque`); continue; }
        if (contraste(c, barre) < 3) out.push(`${page}, ${width} px : point à ${contraste(c, barre).toFixed(2)}:1 sur la barre`);
        const h = teinte(c);
        if (h < 20 || h > 45) out.push(`${page}, ${width} px : point en teinte ${Math.round(h)}°, pas orange`);
    }
    return out;
}

for (const page of PAGES) {
    test(`${page} : pastille « ${PASTILLE} » vers le Parcours, point orange décoratif à 3:1`, () => {
        assert.deepEqual(ecartsPastille(page), []);
    });
}

const avecCss = (css, page = 'index.html') => {
    const doc = loadPage(page);
    return ecartsPastille(page, doc, pageRules(doc, { 'assets/css/base.css': css(readText('assets/css/base.css')) }));
};
const avecPage = (edit, page = 'index.html') => {
    const src = readText(page), casse = edit(src);
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    return ecartsPastille(page, parseHTML(casse));
};

test('témoin : point vert (ancien « disponible »), signalé ; point en --line, trop pâle, signalé', () => {
    assert.deepEqual(avecCss(s => `${s}\n.status-dot { background: var(--green); }\n`),
        ['index.html, 1024 px : point en teinte 133°, pas orange', 'index.html, 1440 px : point en teinte 133°, pas orange']);
    assert.deepEqual(avecCss(s => `${s}\n.status-dot { background: var(--line); }\n`).filter(e => e.includes(':1')),
        ['index.html, 1024 px : point à 1.35:1 sur la barre', 'index.html, 1440 px : point à 1.35:1 sur la barre']);
});

test('témoin : point montré aux lecteurs d\'écran, pastille vers Contact, signalés', () => {
    assert.deepEqual(avecPage(s => s.replace('<span class="status-dot" aria-hidden="true"></span>En alternance · Maestro Media',
        '<span class="status-dot"></span>En alternance · Maestro Media')), ['index.html : point sans aria-hidden="true"']);
    assert.deepEqual(avecPage(s => s.replace('class="nav-status" href="index.html#parcours"', 'class="nav-status" href="contact.html"')),
        ['index.html : mène à contact.html']);
});
