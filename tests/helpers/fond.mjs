// Fond d'ambiance réellement peint derrière les pages : les halos fixes de
// body::before (base.css), posés sur un dégradé. Les jetons de texte
// tiennent 4,5:1 sur --bg et --surface (spec 8.1), pas sur ces halos, où
// tout texte de la colonne passe en défilant (revue finale du lot 3 : fond
// mesuré dans Edge jusqu'à rgb(31, 59, 68) derrière un texte). Sans mise en
// page, les tests retiennent le pire : le centre de chaque halo (premier
// arrêt de chaque radial-gradient) posé sur l'arrêt le plus clair du
// dégradé de base, soit rgb(31, 60, 71) pour le halo turquoise et
// rgb(91, 39, 60) pour le halo rose du haut. Toute autre forme de fond lève
// une erreur. Un seul calcul, partagé par le test du héros et par celui de
// tous les textes posés sur ce fond.
import { rulesFor } from './css.mjs';
import { rgb, rgba, composer, luminance } from './couleurs.mjs';

const COULEURS = /rgba?\([^)]*\)|#[0-9a-f]{3,6}\b/gi;

/** Fonds [r, g, b] au centre de chaque halo de body::before, du premier au dernier déclaré. */
export function fondsDesHalos(rules) {
    const fonds = rulesFor(rules, 'body::before').filter(r => r.decls.background !== undefined);
    if (fonds.length !== 1 || fonds[0].at.length) throw new Error('un seul fond attendu pour body::before, hors @media');
    const couches = [];
    let niveau = 0, couche = '';
    for (const ch of fonds[0].decls.background) {
        if (ch === '(') niveau++;
        if (ch === ')') niveau--;
        if (ch === ',' && niveau === 0) { couches.push(couche.trim()); couche = ''; } else couche += ch;
    }
    couches.push(couche.trim());
    const halos = couches.filter(c => c.startsWith('radial-gradient(')).map(c => rgba((c.match(COULEURS) ?? [''])[0]));
    const base = couches.filter(c => c.startsWith('linear-gradient(')).flatMap(c => (c.match(COULEURS) ?? ['']).map(rgb));
    if (!halos.length || !base.length || halos.length + 1 !== couches.length || [...halos, ...base].includes(null)) {
        throw new Error(`fond de body::before non géré : ${fonds[0].decls.background}`);
    }
    const clair = base.reduce((a, b) => luminance(a) >= luminance(b) ? a : b);
    return halos.map(h => composer(h, clair));
}
