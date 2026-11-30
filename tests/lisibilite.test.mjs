import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { PAGES, ROOT, readText } from './helpers/html.mjs';
import { jetons } from './helpers/css.mjs';
import { rgb, contraste } from './helpers/couleurs.mjs';

/* Spec 5.4 : lisibilité. Les quatre pages du site et ce qu'elles chargent. */
const SITE = [...PAGES, '404.html'];

/* ─── Jetons de couleur ────────────────────────────────────
   Spec 8.1 : --text, --muted, --dim et --accent à 4,5:1 au moins, sans
   arrondi, sur --bg et sur --surface ; spec 5.4 : le texte #14171c des
   boutons pleins aussi, sur l'accent. */
const TEXTES = ['--text', '--muted', '--dim', '--accent'];
const FONDS = ['--bg', '--surface'];
const TEXTE_BOUTON = '#14171c';

export function contrastesFaibles(j = jetons()) {
    const out = [];
    const verifier = (texte, nomTexte, fond, nomFond) => {
        const r = contraste(rgb(texte), rgb(fond));
        if (!(r >= 4.5)) out.push(`${nomTexte} (${texte}) sur ${nomFond} (${fond}) : ${r.toFixed(3)}:1`);
    };
    for (const t of TEXTES) for (const f of FONDS) verifier(j[t], t, j[f], f);
    verifier(TEXTE_BOUTON, 'texte des boutons pleins', j['--accent'], '--accent');
    return out;
}

test('jetons de base.css : --text, --muted, --dim et --accent à 4,5:1 au moins sur --bg et --surface, texte des boutons pleins aussi', () => {
    assert.deepEqual(contrastesFaibles(), []);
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
