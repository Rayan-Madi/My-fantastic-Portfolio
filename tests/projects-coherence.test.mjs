import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { ROOT, loadPage, parseHTML, byClass, hasClass, all, text, norm, readText } from './helpers/html.mjs';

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

/* ─── Badges et boutons de démo : place et forme ───────────
   Sur la vignette (accueil) comme sur la fiche (Projets), le badge ou le
   bouton de démo est en tête de son cadre, avant l'image : le lien de la
   carte et la fiche se lisent dans cet ordre (badge, image, titre), et
   chaque cadre se lit comme celui de Sniper. Même forme partout : l'icône
   du sprite, décorative, puis le mot. */
const SPRITE = 'assets/img/icons.svg#';
export const SUPERPOSITIONS = {
    'index.html': { cadre: 'project-cover', formes: [
        [n => hasClass(n, 'badge') && !hasClass(n, 'live'), 'i-play', 'DÉMO'],
        [n => hasClass(n, 'badge') && hasClass(n, 'live'), 'i-live', 'EN LIGNE']] },
    'mesprojets.html': { cadre: 'project-media', formes: [
        [n => hasClass(n, 'play-demo'), 'i-play', 'DÉMO VIDÉO'],
        [n => hasClass(n, 'badge-live'), 'i-live', 'EN LIGNE']] }
};

const elements = n => n.children.filter(c => !c.tag.startsWith('#'));
const projetDe = n => { while (n && !n.attrs['data-project'] && !hasClass(n, 'project-section')) n = n.parent; return n?.attrs['data-project'] ?? n?.attrs.id; };

export function ecartsSuperpositions(doc, { cadre, formes }) {
    const out = [];
    const forme = n => formes.find(([est]) => est(n));
    for (const c of byClass(doc, cadre)) {
        const id = projetDe(c), enfants = elements(c);
        const tete = enfants.findIndex(n => !forme(n));
        for (const n of all(c, forme)) {
            const [, icone, mot] = forme(n), i = enfants.indexOf(n);
            if (i === -1 || (tete !== -1 && i > tete)) out.push(`${id} : ${mot} pas en tête du cadre, avant l'image`);
            const [svg, ...reste] = elements(n), use = svg && elements(svg);
            const iconeOk = svg?.tag === 'svg' && !reste.length && hasClass(svg, 'icon') && svg.attrs['aria-hidden'] === 'true'
                && use.length === 1 && use[0].tag === 'use' && use[0].attrs.href === SPRITE + icone;
            if (!iconeOk) out.push(`${id} : ${mot} sans l'icône ${icone} décorative seule`);
            if (norm(text(n)) !== mot) out.push(`${id} : ${mot} écrit « ${norm(text(n))} »`);
        }
    }
    return out;
}

for (const [page, regle] of Object.entries(SUPERPOSITIONS)) {
    test(`${page} : badges et boutons de démo en tête de leur cadre, icône puis mot`, () => {
        assert.deepEqual(ecartsSuperpositions(loadPage(page), regle), []);
    });
}

// Témoins : chaque défaut, appliqué au source de la page, doit être signalé.
// « (?:(?!x)[\s\S])* » ne franchit pas x : le motif reste dans un seul badge,
// un seul bouton, ou entre l'icône et l'image d'une même vignette.
const DEFAUTS_SUPERPOSITIONS = [
    ['badge DÉMO d\'AITHAN après l\'image', 'index.html',
        s => s.replace(/(<span class="badge">(?:(?!<\/span>)[\s\S])*<\/span>)(\s*)(<img src="assets\/img\/aithan\.webp"[^>]*>)/, '$3$2$1'),
        'aithan : DÉMO pas en tête'],
    ['badge DÉMO d\'AITHAN sans icône', 'index.html',
        s => s.replace(/(<span class="badge">\s*)<svg[^>]*><use[^>]*><\/use><\/svg>(\s*DÉMO\s*<\/span>\s*<img src="assets\/img\/aithan\.webp")/, '$1$2'),
        'aithan : DÉMO sans l\'icône i-play'],
    ['badge DÉMO d\'AITHAN avec l\'icône EN LIGNE', 'index.html',
        s => s.replace(/(<span class="badge">\s*<svg[^>]*><use href="assets\/img\/icons\.svg#)i-play("(?:(?!<span)[\s\S])*<img src="assets\/img\/aithan\.webp")/, '$1i-live$2'),
        'aithan : DÉMO sans l\'icône i-play'],
    ['bouton de démo d\'AITHAN après l\'image', 'mesprojets.html',
        s => s.replace(/(<button type="button" class="play-demo"\s+data-video="assets\/video\/aithan\.mp4"(?:(?!<\/button>)[\s\S])*<\/button>)(\s*)(<img [^>]*>)/, '$3$2$1'),
        'aithan : DÉMO VIDÉO pas en tête'],
    ['icône du bouton de démo d\'AITHAN montrée aux lecteurs d\'écran', 'mesprojets.html',
        s => s.replace(/(data-video="assets\/video\/aithan\.mp4"[^>]*>\s*<svg class="icon") aria-hidden="true"/, '$1'),
        'aithan : DÉMO VIDÉO sans l\'icône i-play']
];
for (const [nom, page, defaut, attendu] of DEFAUTS_SUPERPOSITIONS) {
    test(`témoin des superpositions : ${nom}, est signalé`, () => {
        const src = readText(page), casse = defaut(src);
        assert.notEqual(casse, src, `le défaut doit modifier ${page}`);
        const ecarts = ecartsSuperpositions(parseHTML(casse), SUPERPOSITIONS[page]);
        assert.ok(ecarts.some(e => e.startsWith(attendu)), `attendu « ${attendu} », signalé : ${JSON.stringify(ecarts)}`);
    });
}
