import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { EXTERNAL, PAGES, ROOT, all, byTag, descendants, hasClass, loadPage, norm, readText, text } from './helpers/html.mjs';
import { jetons, pageRules, parseCSS } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';
import { herite, resoudre } from './helpers/valeurs.mjs';
import { rgb, contraste } from './helpers/couleurs.mjs';

/* Spec 5.4 : lisibilité. Les quatre pages du site et ce qu'elles chargent. */
const SITE = [...PAGES, '404.html'];

/* ─── Jetons de couleur ────────────────────────────────────
   Spec 8.1 : --text, --muted, --dim et --accent à 4,5:1 au moins, sans
   arrondi, sur --bg et sur --surface. Le texte des boutons pleins (spec
   5.4) est lu plus bas, dans la cascade de chaque page. */
const TEXTES = ['--text', '--muted', '--dim', '--accent'];
const FONDS = ['--bg', '--surface'];

export function contrastesFaibles(j = jetons()) {
    const out = [];
    const verifier = (texte, nomTexte, fond, nomFond) => {
        const r = contraste(rgb(texte), rgb(fond));
        if (!(r >= 4.5)) out.push(`${nomTexte} (${texte}) sur ${nomFond} (${fond}) : ${r.toFixed(3)}:1`);
    };
    for (const t of TEXTES) for (const f of FONDS) verifier(j[t], t, j[f], f);
    return out;
}

test('jetons de base.css : --text, --muted, --dim et --accent à 4,5:1 au moins sur --bg et --surface', () => {
    assert.deepEqual(contrastesFaibles(), []);
});

/* ─── Texte des boutons pleins ─────────────────────────────
   Spec 5.4 : le texte des boutons pleins à 4,5:1 au moins sur leur fond.
   Revue finale du lot 3 : le contrôle comparait une constante du test
   (#14171c) à --accent, soit le même nombre que « --accent sur --bg » ; la
   vraie couleur de .btn pouvait passer à 2,92:1 sans rien faire tomber.
   Ici, chaque bouton plein des trois pages (.btn sans .btn-ghost : « Voir
   les projets », « Envoyer ») : couleur reçue par chaque élément qui porte
   du texte, fond déclaré sur le bouton, lus dans la cascade, var() résolues.
   Le bouton de la page 404 est gardé par tests/publish.test.mjs. */
const BOUTONS_PLEINS = [['index.html', 'Voir les projets'], ['contact.html', 'Envoyer']];
const LARGEURS_BOUTONS = [375, 1440];

export function boutonsPleins(pages = PAGES.map(p => [p, loadPage(p)]), remplace = {}) {
    const lus = [], faibles = [];
    for (const [page, doc] of pages) {
        const rules = pageRules(doc, remplace), [html] = byTag(doc, 'html');
        for (const b of all(doc, n => hasClass(n, 'btn') && !hasClass(n, 'btn-ghost'))) {
            lus.push([page, norm(text(b))]);
            const porteurs = [b, ...descendants(b)].filter(n => n.children.some(c => c.tag === '#text' && norm(c.text)));
            for (const width of LARGEURS_BOUTONS) {
                const declare = cascaded(rules, b, 'background-color', { width }) ?? cascaded(rules, b, 'background', { width });
                const fond = rgb(resoudre(rules, html, declare ?? '', width));
                if (!fond) { faibles.push(`${page}, ${width} px : « ${norm(text(b))} », fond non géré (${declare ?? 'aucun'})`); continue; }
                for (const el of porteurs) {
                    const d = herite(rules, el, 'color', width), encre = d && rgb(resoudre(rules, d.el, d.v, width));
                    if (!encre) { faibles.push(`${page}, ${width} px : « ${norm(text(b))} », couleur non gérée (${d?.v ?? 'aucune'})`); continue; }
                    const r = contraste(encre, fond);
                    if (!(r >= 4.5)) faibles.push(`${page}, ${width} px : « ${norm(text(b))} » à ${r.toFixed(3)}:1 (${d.v} sur ${declare})`);
                }
            }
        }
    }
    return { lus, faibles };
}

test('boutons pleins des trois pages : texte à 4,5:1 au moins sur leur fond, lus dans la cascade', () => {
    assert.deepEqual(boutonsPleins(), { lus: BOUTONS_PLEINS, faibles: [] });
});

test('témoin : texte des boutons pleins en #e6e9ee ou en var(--muted), fond non lisible, signalés', () => {
    const BASE = 'assets/css/base.css', base = readText(BASE);
    const clair = base.replace('    color: #14171c;', '    color: #e6e9ee;');
    assert.notEqual(clair, base, 'le défaut doit modifier la feuille');
    assert.deepEqual(boutonsPleins(undefined, { [BASE]: clair }).faibles,
        BOUTONS_PLEINS.flatMap(([page, nom]) => LARGEURS_BOUTONS.map(w => `${page}, ${w} px : « ${nom} » à 2.917:1 (#e6e9ee sur var(--accent))`)));
    assert.deepEqual(boutonsPleins(undefined, { [BASE]: `${base}
.btn { color: var(--muted); }
` }).faibles,
        BOUTONS_PLEINS.flatMap(([page, nom]) => LARGEURS_BOUTONS.map(w => `${page}, ${w} px : « ${nom} » à 1.171:1 (var(--muted) sur var(--accent))`)));
    // Le texte « Envoyer » est dans un <span> : sa couleur à lui compte.
    assert.deepEqual(boutonsPleins(undefined, { [BASE]: `${base}
.submit-btn span { color: var(--text); }
` }).faibles,
        LARGEURS_BOUTONS.map(w => `contact.html, ${w} px : « Envoyer » à 2.917:1 (var(--text) sur var(--accent))`));
    assert.deepEqual(boutonsPleins(undefined, { [BASE]: `${base}
.btn { background: linear-gradient(#f5436f, #f5a524); }
` }).faibles,
        BOUTONS_PLEINS.flatMap(([page, nom]) => LARGEURS_BOUTONS.map(w => `${page}, ${w} px : « ${nom} », fond non géré (linear-gradient(#f5436f, #f5a524))`)));
});

test('jetons : --dim et --accent aux valeurs de la spec 5.4', () => {
    const j = jetons();
    assert.deepEqual([j['--dim'], j['--accent']], ['#7d8897', '#f5436f']);
});

test('témoin : l\'ancien accent, à 4,499:1 sur --surface, est signalé (aucun arrondi)', () => {
    assert.deepEqual(contrastesFaibles({ ...jetons(), '--accent': '#f43f6e' }), ['--accent (#f43f6e) sur --surface (#1c2027) : 4.499:1']);
});

/* Spec 5.4 : les couleurs codées en dur suivent le nouvel accent (nœuds
   cachés de Projets et Contact, page 404 et son icône) ; les halos en
   rgba(244, 63, 110, …) ne changent pas. Fichiers du site : les quatre
   pages, les feuilles et scripts de assets/, les SVG de assets/img/. */
const ANCIEN_ACCENT = /#f43f6e|%23f43f6e/i;
const fichiersDuSite = () => [
    ...SITE,
    ...readdirSync(new URL('assets/', ROOT), { recursive: true }).map(f => `assets/${f.replaceAll('\\', '/')}`)
        .filter(f => /\.(css|js|svg)$/.test(f) && !f.startsWith('assets/vendor/'))
];
export const ancienAccent = (fichiers = fichiersDuSite(), lire = readText) => fichiers.filter(f => ANCIEN_ACCENT.test(lire(f)));

test('plus aucun #f43f6e codé en dur dans les fichiers du site', () => {
    assert.deepEqual(ancienAccent(), []);
});

test('témoin : #f43f6e remis dans une feuille ou dans une icône en data:, signalé', () => {
    const lire = f => f === 'assets/css/projets.css' ? `${readText(f)}\n.x { color: #F43F6E; }` : f === '404.html' ? "<link rel=\"icon\" href=\"data:image/svg+xml,%3Crect fill='%23f43f6e'/%3E\">" : readText(f);
    assert.deepEqual(ancienAccent(['index.html', '404.html', 'assets/css/projets.css'], lire), ['404.html', 'assets/css/projets.css']);
});

/* ─── Aucun texte sous 11 px ───────────────────────────────
   Spec 5.4 et 8.1 : chaque déclaration font-size, ou taille du raccourci
   font, des feuilles des quatre pages (fichiers liés, blocs <style> et
   attributs style), hors sélecteurs qui visent une icône (.icon). Taille
   en px, ou le minimum d'un clamp() en px ; toute autre forme est signalée
   « non gérée » plutôt qu'ignorée. Étiquettes de la galaxie et HUD
   compris (règles de accueil.css). */
const PX = /^(\d*\.?\d+)px$/;
const viseIcone = s => /\.icon(?![\w-])[^\s>+~]*$/.test(s);

/** Plus petite taille en px d'une valeur de font-size, ou NaN. */
function pxMin(v) {
    const c = /^clamp\(\s*([^,]+),/.exec(v);
    const m = PX.exec(c ? c[1].trim() : v);
    return m ? Number(m[1]) : NaN;
}
/** Taille du raccourci font (« 600 11px/1.9 var(--mono) » : 11px). */
const tailleDuRaccourci = v => v.split(/\s+/).find(t => /^(\d*\.?\d+(px|r?em|%)|clamp\()/.test(t))?.split('/')[0] ?? '';

/** Feuilles du site : nom lisible -> texte CSS. */
export function feuilles() {
    const vues = new Map();
    for (const page of SITE) {
        const doc = loadPage(page);
        for (const n of all(doc, n => n.tag === 'style' || (n.tag === 'link' && n.attrs.rel === 'stylesheet' && !EXTERNAL.test(n.attrs.href)))) {
            if (n.tag === 'style') vues.set(`${page} <style>`, text(n));
            else vues.set(n.attrs.href, readText(n.attrs.href));
        }
        for (const el of all(doc, n => n.attrs.style)) vues.set(`${page} <${el.tag} style>`, `* { ${el.attrs.style} }`);
    }
    return vues;
}

export function textesTropPetits(sources = feuilles()) {
    const out = [];
    for (const [nom, css] of sources) {
        for (const r of parseCSS(css)) {
            if (r.at.some(a => a.startsWith('@keyframes'))) continue;
            const selecteurs = r.selectors.filter(s => !viseIcone(s)).join(', ');
            if (!selecteurs) continue;
            for (const p of ['font-size', 'font']) {
                if (r.decls[p] === undefined) continue;
                const px = pxMin(p === 'font' ? tailleDuRaccourci(r.decls.font) : r.decls[p]);
                if (Number.isNaN(px)) out.push(`${nom} : ${selecteurs} { ${p}: ${r.decls[p]} }, taille non gérée`);
                else if (px < 11) out.push(`${nom} : ${selecteurs}, ${px} px`);
            }
        }
    }
    return out;
}

test('aucun texte sous 11 px dans les feuilles des quatre pages (icônes exceptées)', () => {
    assert.deepEqual(textesTropPetits(), []);
});

test('témoin : raccourci font à 10 px signalé, taille en em non gérée signalée, icône à 9 px ignorée', () => {
    const css = '.a { font: 600 10px/1 var(--mono); }\n.b .icon { font-size: 9px; }\n.c { font-size: .6em; }\n.d, .d .icon { font-size: 8px; }\n.e { font-size: clamp(9px, 2vw, 14px); }';
    assert.deepEqual(textesTropPetits(new Map([['essai.css', css]])), [
        'essai.css : .a, 10 px',
        'essai.css : .c { font-size: .6em }, taille non gérée',
        'essai.css : .d, 8 px',
        'essai.css : .e, 9 px'
    ]);
});
