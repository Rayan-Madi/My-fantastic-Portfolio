import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { ROOT, loadPage, parseHTML, byClass, hasClass, all, text, norm } from './helpers/html.mjs';

const aUneDemo = fiche => all(fiche, n => hasClass(n, 'play-demo') && !!n.attrs['data-video']).length > 0;
const enLigne = fiche => byClass(fiche, 'badge-live').length > 0;

// Spec 4.4 : data-video de la fiche est la seule source de vérité.
export function ecartsBadges(accueil, projets) {
    const fiches = Object.fromEntries(byClass(projets, 'project-section').map(f => [f.attrs.id, f]));
    const ecarts = [];
    for (const carte of byClass(accueil, 'project-card')) {
        const id = carte.attrs['data-project'];
        const fiche = fiches[id];
        if (!fiche) { ecarts.push(`${id} : pas de fiche`); continue; }
        const badges = byClass(carte, 'badge');
        if (badges.some(b => !hasClass(b, 'live')) !== aUneDemo(fiche)) ecarts.push(`${id} : badge DÉMO ≠ data-video`);
        if (badges.some(b => hasClass(b, 'live')) !== enLigne(fiche)) ecarts.push(`${id} : badge EN LIGNE ≠ fiche`);
    }
    return ecarts;
}

export function ligneAttendue(projets) {
    const fiches = byClass(projets, 'project-section');
    const d = fiches.filter(aUneDemo).length;
    return `${fiches.length} PROJETS · ${d} DÉMO${d > 1 ? 'S' : ''} VIDÉO · ${fiches.filter(enLigne).length} EN PRODUCTION`;
}

test('témoin : une vidéo ajoutée sans badge est détectée, la ligne suit les fiches', () => {
    const accueil = parseHTML('<a class="project-card" data-project="x"><div class="project-cover"></div></a>');
    const projets = parseHTML('<article class="project-section" id="x"><button class="play-demo" data-video="v.mp4"></button></article>');
    assert.deepEqual(ecartsBadges(accueil, projets), ['x : badge DÉMO ≠ data-video']);
    assert.equal(ligneAttendue(projets), '1 PROJETS · 1 DÉMO VIDÉO · 0 EN PRODUCTION');
});

test('badges des vignettes = démos et sites en ligne des fiches', () => {
    assert.deepEqual(ecartsBadges(loadPage('index.html'), loadPage('mesprojets.html')), []);
});

test('ligne de comptage calculée depuis les fiches', () => {
    const projets = loadPage('mesprojets.html');
    assert.equal(norm(text(byClass(projets, 'count')[0])), ligneAttendue(projets));
});

test('vidéos de démo : mp4 de 2 Mo au plus', () => {
    for (const b of all(loadPage('mesprojets.html'), n => hasClass(n, 'play-demo'))) {
        const v = b.attrs['data-video'];
        assert.match(v, /\.mp4$/);
        assert.ok(statSync(new URL(v, ROOT)).size <= 2 * 1024 * 1024, v);
    }
});
