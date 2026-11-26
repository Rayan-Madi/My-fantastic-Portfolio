import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { PAGES, ROOT, loadPage, parseHTML, localRefs, byClass, hasClass, all, text, norm, readText } from './helpers/html.mjs';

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
        // Un badge caché, ni vu ni lu, ne compte pas.
        const badges = byClass(carte, 'badge').filter(b => !('hidden' in b.attrs) && b.attrs['aria-hidden'] !== 'true');
        if (badges.some(b => !hasClass(b, 'live')) !== aUneDemo(fiche)) ecarts.push(`${id} : badge DÉMO ≠ data-video`);
        if (badges.some(b => hasClass(b, 'live')) !== enLigne(fiche)) ecarts.push(`${id} : badge EN LIGNE ≠ fiche`);
    }
    return ecarts;
}

export function ligneAttendue(projets) {
    const fiches = byClass(projets, 'project-section');
    const n = fiches.length, d = fiches.filter(aUneDemo).length;
    // Pluriel au-delà de 1, comme en français (0 DÉMO, 1 PROJET).
    return `${n} PROJET${n > 1 ? 'S' : ''} · ${d} DÉMO${d > 1 ? 'S' : ''} VIDÉO · ${fiches.filter(enLigne).length} EN PRODUCTION`;
}

/* Témoins en mémoire : chaque écart que ecartsBadges sait voir, un par
   ligne, avec son message exact, et une paire cohérente qui n'en donne
   aucun. Un badge caché (hidden, ou aria-hidden : ni vu ni lu) ne compte
   pas. */
const carte = (id, badges = '') => `<a class="project-card" data-project="${id}"><div class="project-cover">${badges}</div></a>`;
const fiche = (id, corps = '') => `<article class="project-section" id="${id}"><div class="project-media">${corps}</div></article>`;
const DEMO = '<span class="badge">DÉMO</span>', LIVE = '<span class="badge live">EN LIGNE</span>';
const VIDEO = '<button type="button" class="play-demo" data-video="v.mp4">DÉMO VIDÉO</button>';
const FICHE_LIVE = '<span class="badge-live">EN LIGNE</span>';
const ECARTS = [
    ['vidéo sans badge DÉMO', carte('x'), fiche('x', VIDEO), ['x : badge DÉMO ≠ data-video']],
    ['badge DÉMO sur une carte dont la fiche n\'a pas de data-video', carte('x', DEMO), fiche('x'), ['x : badge DÉMO ≠ data-video']],
    ['EN LIGNE sur la carte et pas sur la fiche', carte('x', LIVE), fiche('x'), ['x : badge EN LIGNE ≠ fiche']],
    ['EN LIGNE sur la fiche et pas sur la carte', carte('x'), fiche('x', FICHE_LIVE), ['x : badge EN LIGNE ≠ fiche']],
    ['carte sans fiche', carte('y') + carte('x'), fiche('x'), ['y : pas de fiche']],
    ['badge DÉMO caché (hidden)', carte('x', '<span class="badge" hidden>DÉMO</span>'), fiche('x', VIDEO), ['x : badge DÉMO ≠ data-video']],
    ['badge EN LIGNE caché (aria-hidden)', carte('x', '<span class="badge live" aria-hidden="true">EN LIGNE</span>'), fiche('x', FICHE_LIVE), ['x : badge EN LIGNE ≠ fiche']],
    ['paire cohérente', carte('x', DEMO + LIVE), fiche('x', VIDEO + FICHE_LIVE), []]
];
for (const [nom, accueil, projets, attendu] of ECARTS) {
    test(`témoin des badges : ${nom}`, () => {
        assert.deepEqual(ecartsBadges(parseHTML(accueil), parseHTML(projets)), attendu);
    });
}

test('témoin : la ligne de comptage suit les fiches, nombre et accord', () => {
    const fiches = (...corps) => parseHTML(corps.map((c, i) => fiche(`f${i}`, c)).join(''));
    assert.equal(ligneAttendue(fiches(VIDEO)), '1 PROJET · 1 DÉMO VIDÉO · 0 EN PRODUCTION');
    assert.equal(ligneAttendue(fiches('', FICHE_LIVE)), '2 PROJETS · 0 DÉMO VIDÉO · 1 EN PRODUCTION');
    assert.equal(ligneAttendue(fiches(VIDEO, VIDEO + FICHE_LIVE, '')), '3 PROJETS · 2 DÉMOS VIDÉO · 1 EN PRODUCTION');
});

test('badges des vignettes = démos et sites en ligne des fiches', () => {
    assert.deepEqual(ecartsBadges(loadPage('index.html'), loadPage('mesprojets.html')), []);
});

test('ligne de comptage calculée depuis les fiches', () => {
    const projets = loadPage('mesprojets.html');
    assert.equal(norm(text(byClass(projets, 'count')[0])), ligneAttendue(projets));
});

// Écart d'une vidéo de démo (spec 4.4 : mp4 de 2 Mo au plus), null si aucun.
// `taille` remplace la taille lue sur le disque (témoins).
export function ecartVideo(chemin, taille = statSync(new URL(chemin.replace(/^\//, ''), ROOT)).size) {
    if (!/\.mp4$/.test(chemin)) return `${chemin} : pas un mp4`;
    return taille <= 2 * 1024 * 1024 ? null : `${chemin} : ${taille} octets (> 2 Mo)`;
}

/* Toutes les vidéos que les pages citent (data-video des boutons, mais
   aussi un <video src> ou un <source> d'aperçu futur, spec 7) : chaque
   référence locale qui finit en extension vidéo ou vise assets/video/.
   Une référence depuis la racine (« /assets/… ») se lit comme fileExists.
   Une piste de sous-titres (.vtt, data-captions) range ses fichiers à côté
   des vidéos mais n'en est pas une. */
const VIDEO_REF = /\.(mp4|webm|ogv|mov|m4v)$|^\/?assets\/video\//i;
export const estVideo = v => VIDEO_REF.test(v) && !/\.vtt$/i.test(v);
const videosDesPages = () => [...new Set(PAGES.flatMap(p => localRefs(loadPage(p)))
    .map(r => r.value.split(/[?#]/)[0]).filter(estVideo))];

test('témoin : sous-titres sous assets/video pas pris pour une vidéo, une vidéo sans extension si', () => {
    assert.deepEqual(['assets/video/aithan.vtt', 'assets/video/sniper.mp4', '/assets/video/clip', 'assets/img/a.mp4'].filter(estVideo),
        ['assets/video/sniper.mp4', '/assets/video/clip', 'assets/img/a.mp4']);
});

test('vidéos de démo : mp4 de 2 Mo au plus', () => {
    const videos = videosDesPages();
    assert.ok(videos.length > 0, 'aucune vidéo citée par les pages');
    assert.deepEqual(videos.map(v => ecartVideo(v)).filter(Boolean), []);
});

test('témoin : vidéo de 2 Mo plus un octet ou en .webm signalée, 2 Mo pile et chemin depuis la racine acceptés', () => {
    const DEUX_MO = 2 * 1024 * 1024;
    assert.equal(ecartVideo('assets/video/x.mp4', DEUX_MO + 1), `assets/video/x.mp4 : ${DEUX_MO + 1} octets (> 2 Mo)`);
    assert.equal(ecartVideo('assets/video/x.mp4', DEUX_MO), null);
    assert.equal(ecartVideo('assets/video/x.webm', 10), 'assets/video/x.webm : pas un mp4');
    assert.equal(ecartVideo('/assets/video/sniper.mp4'), null);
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
            // Après l'icône, seulement le mot : du texte, ou des <span> de texte
            // seul (« VIDÉO », masqué dans un cadre étroit, revue finale du lot 2).
            const [svg, ...reste] = elements(n), use = svg && elements(svg);
            const motSeul = reste.every(e => e.tag === 'span' && !elements(e).length);
            const iconeOk = svg?.tag === 'svg' && motSeul && hasClass(svg, 'icon') && svg.attrs['aria-hidden'] === 'true'
                && use.length === 1 && use[0].tag === 'use' && use[0].attrs.href === SPRITE + icone;
            if (!iconeOk) out.push(`${id} : ${mot} sans l'icône ${icone} décorative seule`);
            if (norm(text(n)) !== mot) out.push(`${id} : ${mot} écrit « ${norm(text(n))} »`);
            // Un bouton sans type est un bouton d'envoi : type="button" exigé.
            if (n.tag === 'button' && n.attrs.type !== 'button') out.push(`${id} : ${mot} sans type="button"`);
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
    ['bouton de démo d\'AITHAN sans type', 'mesprojets.html',
        s => s.replace(/<button type="button"(\s+class="play-demo"\s+data-video="assets\/video\/aithan\.mp4")/, '<button$1'),
        'aithan : DÉMO VIDÉO sans type="button"'],
    ['icône du bouton de démo d\'AITHAN montrée aux lecteurs d\'écran', 'mesprojets.html',
        s => s.replace(/(data-video="assets\/video\/aithan\.mp4"[^>]*>\s*<svg class="icon") aria-hidden="true"/, '$1'),
        'aithan : DÉMO VIDÉO sans l\'icône i-play'],
    ['seconde icône dans le mot du bouton de démo d\'AITHAN', 'mesprojets.html',
        s => s.replace(/(data-video="assets\/video\/aithan\.mp4"(?:(?!<\/button>)[\s\S])*<span class="play-demo-long">)VIDÉO/, '$1<svg class="icon" aria-hidden="true"></svg>VIDÉO'),
        'aithan : DÉMO VIDÉO sans l\'icône i-play'],
    ['image après le mot du bouton de démo d\'AITHAN', 'mesprojets.html',
        s => s.replace(/(data-video="assets\/video\/aithan\.mp4"(?:(?!<\/button>)[\s\S])*VIDÉO<\/span>)/, '$1<img src="x.webp" alt="">'),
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
