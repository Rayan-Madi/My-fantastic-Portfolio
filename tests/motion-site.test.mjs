import { test, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createSiteServer } from '../tools/serve.mjs';
import { ouvrirEdge, SANS_EDGE } from './helpers/dedale-banc.mjs';

// Le site du worktree, chaque réponse retardée de 40 ms comme par un réseau, sur un port libre. C'est là que la
// transition était le plus souvent abandonnée à l'arrivée avant la règle en ligne du <head> de Projets (mesuré dans
// Edge : 3 arrivées sur 10 réussies, contre 6 sur 10 sans délai).
async function servirSite(slow = { prefix: '/', ms: 40 }) {
    const serveur = createSiteServer({ slow });
    await new Promise(r => serveur.listen(0, '127.0.0.1', r));
    return { base: `http://127.0.0.1:${serveur.address().port}/`, fermer: () => new Promise(r => { serveur.closeAllConnections(); serveur.close(r); }) };
}

// Posée avant tout script. À l'arrivée : dit si une transition a lieu, quelle fiche porte le nom, à combien de px du
// haut de la fenêtre elle est et où en est le défilement (lus une image plus tard, après le <head>). Au départ : quelles
// vignettes portent un nom (pagehide, après pageswap). Partout : toute promesse rejetée sans suite. sessionStorage
// s'écrit tout de suite et passe d'une page à l'autre : une erreur levée au départ, pendant pageswap, n'est pas perdue
// (le relevé du banc, par window.name, ne la rend qu'une navigation plus tard).
const SONDE_VT = `addEventListener('pagereveal', e => {
    sessionStorage.setItem('__vt', e.viewTransition ? 'oui' : 'non');
    requestAnimationFrame(() => {
        const fiche = document.querySelector('.project-media[style*="view-transition-name"]')?.closest('[id]');
        sessionStorage.setItem('__vtnom', fiche?.id ?? '');
        if (fiche) sessionStorage.setItem('__vtplace', JSON.stringify([fiche.getBoundingClientRect().top, scrollY]));
    });
});
addEventListener('pagehide', () => sessionStorage.setItem('__depart', [...document.querySelectorAll('.project-card[style*="view-transition-name"]')].map(c => c.dataset.project).join()));
addEventListener('unhandledrejection', e => sessionStorage.setItem('__rejets', (sessionStorage.getItem('__rejets') ?? '') + location.pathname + ' : ' + e.reason + ' | '));`;
let site, siteUiLent, edge, sonde;
// Montés devant le premier test qui tourne, pas dans before (voir dedale-fichiers.test.mjs).
beforeEach(async () => {
    if (SANS_EDGE) return;
    site ??= await servirSite();
    edge ??= await ouvrirEdge();
    sonde ??= await edge.page.send('Page.addScriptToEvaluateOnNewDocument', { source: SONDE_VT });
});
// Le serveur est arrêté même si la fermeture d'Edge échoue : resté à l'écoute, il gardait le processus du test en vie
// sans fin (vu sous charge : le listage des processus d'Edge sans réponse après 10 s, la suite jamais finie).
after(async () => { try { await edge?.fermer(); } finally { await site?.fermer(); await siteUiLent?.fermer(); } });
// Aucune erreur de page pendant un test, d'une page à l'autre.
afterEach(async () => { if (edge) assert.deepEqual(await edge.erreursNeuves(), [], 'erreurs de la page'); });
// [transition à l'arrivée, fiche nommée à l'arrivée, vignettes nommées au départ, promesses rejetées sans suite]
const vt = () => edge.ev(`['__vt', '__vtnom', '__depart', '__rejets'].map(k => sessionStorage.getItem(k))`);
const supporte = () => edge.ev(`CSS.supports('view-transition-name: a') && 'onpagereveal' in window`);
async function depuis(page, { reduit = false, vignette = null, largeur = 1440, base = site.base } = {}) {
    await edge.taille(largeur);
    await edge.reduit(reduit);
    await edge.souris(1, 1);
    await edge.aller(base + page, { dedale: false });
    await edge.ev(`sessionStorage.clear(); document.querySelector('[data-project="${vignette}"]')?.scrollIntoView({ block: 'center', behavior: 'instant' })`);
}
const VIGNETTES = ['sniper', 'aithan', 'femed', 'battle'];

// Une vignette cliquée : la transition a lieu, la fiche est à sa place dès le premier rendu et n'en bouge plus.
// Sa place est celle où la page s'arrête une fois chargée : sous la barre telle que ui.js la mesure (--header-h, d'où
// scroll-padding-top), lue ici après le chargement. Comparée à la marge du moment, une fiche posée sous la hauteur par
// défaut (64 px) passait : à 1440 px la barre fait 61 px, et la page remontait de 3 px juste après la transition
// (revue de la tâche 9 : 16 arrivées sur 20, toutes celles où ui.js n'avait pas encore tourné au premier rendu).
// Edge peut abandonner lui-même la transition à l'arrivée quand la page d'arrivée s'est déjà montrée avant que la
// transition commence (« Page already revealed », raison kPageAlreadyRevealed de Chromium) : pagereveal ne reçoit alors
// aucune transition, la page s'affiche comme sans transition, et Edge rejette une promesse qu'aucun script n'a jamais
// vue. Vu une fois, à la première navigation d'un Edge tout juste lancé, suite complète en cours (revue de la tâche 9) ;
// ni un processeur occupé ni un document servi en deux morceaux ne le reproduisent (12 et 14 arrivées, toutes bonnes).
// Ce cas-là, et lui seul, est rejoué une fois : une seconde fois, ou tout autre abandon, fait tomber le test.
const DEJA_MONTREE = /^\/mesprojets\.html : InvalidStateError: [^|]*Page already revealed \| $/;
async function vignetteDevientFiche(t, id, largeur, base) {
    for (let essai = 1; ; essai++) {
        await depuis('index.html', { vignette: id, largeur, base });
        if (!(await supporte())) return t.skip('transitions entre documents absentes de cet Edge');
        await edge.apresNavigation(() => edge.clic(`.project-card[data-project="${id}"]`));
        const lu = await vt();
        if (essai > 1 || lu[0] !== 'non' || !DEJA_MONTREE.test(lu[3] ?? '')) break;
        // Le même rejet, relevé aussi par le banc : lu ici, il ne compte pas comme une erreur de la page.
        assert.deepEqual((await edge.erreursNeuves()).filter(e => !/Page already revealed/.test(e)), [], 'aucune autre erreur de la page');
        t.diagnostic(`vignette ${id} à ${largeur} px : transition abandonnée par Edge avant pagereveal (« Page already revealed »), navigation rejouée une fois`);
    }
    assert.deepEqual(await vt(), ['oui', id, id, null]);
    // Chargement fini (apresNavigation) : ui.js a publié la hauteur de la barre, la marge est la bonne.
    const [haut, y] = JSON.parse(await edge.ev(`sessionStorage.getItem('__vtplace')`) ?? '[null, null]');   // jamais relevés : le test tombe
    const marge = await edge.ev(`parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)`);
    assert.ok(typeof haut === 'number' && Math.abs(haut - marge) <= 1, `au premier rendu la fiche est à ${haut} px du haut de la fenêtre, sa place est à ${marge} px (barre mesurée par ui.js, plus 12 px)`);
    await edge.attendre(`document.querySelector('#${id} .project-media').style.viewTransitionName === ''`, 'nom rendu à la fin');
    assert.ok(await edge.ev(`document.getElementById('${id}').classList.contains('in')`));
    assert.equal(await edge.ev('scrollY'), y, 'aucun défilement de la page depuis le premier rendu');
    assert.equal((await vt())[3], null, 'aucune promesse rejetée sans suite pendant la transition');
}

// Cinq navigations par une vignette : la transition a lieu à chaque fois. Avec la règle @view-transition dans
// base.css seul, Edge l'abandonnait à l'arrivée plus d'une fois sur deux (« ViewTransition opt-in disabled », mesuré).
// La fiche est à sa place dès le premier rendu : sans cela la page s'affichait en haut, la vignette partait vers une
// image hors de l'écran, et la page ne défilait vers la fiche qu'après son chargement (mesuré : 1 608 px pour Battle of
// Roles à 1440 px, 2 671 px à 375 px).
for (const [id, largeur] of [...VIGNETTES.map(v => [v, 1440]), ['battle', 375]]) {
    test(`site à ${largeur} px : la vignette ${id} devient sa fiche (transition entre documents, nom proj sur elle seule puis sur l'image de sa fiche, déjà à sa place)`, { skip: SANS_EDGE }, t => vignetteDevientFiche(t, id, largeur, site.base));
}

// Le cas sûr du défaut ci-dessus : ui.js retardé de 300 ms, il n'a jamais tourné au premier rendu (il est en fin de
// page, la fiche attendue par <link rel="expect"> est déjà analysée). Sans retard, c'est une affaire de hasard.
test('site à 1440 px, ui.js en retard : la vignette aithan devient sa fiche, posée dès le premier rendu sous la barre mesurée (61 px), pas sous la hauteur par défaut', { skip: SANS_EDGE }, async t => {
    siteUiLent ??= await servirSite({ prefix: '/assets/js/ui.js', ms: 300 });
    await vignetteDevientFiche(t, 'aithan', 1440, siteUiLent.base);
});

// Toute autre navigation part sans transition, de chaque page vers les deux autres, sans erreur dans la console
// (une transition sautée ou abandonnée rejette sa promesse ready : mesuré sur les trois pages).
for (const [page, vers] of [['index.html', 'mesprojets.html'], ['index.html', 'contact.html'], ['mesprojets.html', 'index.html'], ['mesprojets.html', 'contact.html'], ['contact.html', 'index.html'], ['contact.html', 'mesprojets.html']]) {
    test(`site : de ${page} à ${vers} par le menu, ni transition ni erreur`, { skip: SANS_EDGE }, async t => {
        await depuis(page);
        if (!(await supporte())) return t.skip('transitions entre documents absentes de cet Edge');
        await edge.apresNavigation(() => edge.clic(`.nav-links a[href="${vers}"]`));
        assert.deepEqual(await vt(), ['non', '', '', null]);
    });
}

test('site : une fiche ouverte sans passer par sa vignette (lien de la galaxie) ne transforme rien', { skip: SANS_EDGE }, async t => {
    await depuis('index.html', { vignette: 'aithan' });
    if (!(await supporte())) return t.skip('transitions entre documents absentes de cet Edge');
    await edge.apresNavigation(() => edge.ev(`location.assign('mesprojets.html#aithan')`));
    assert.deepEqual(await vt(), ['non', '', '', null]);
});

test('site : mouvement réduit, aucune transition', { skip: SANS_EDGE }, async t => {
    await depuis('index.html', { reduit: true, vignette: 'aithan' });
    if (!(await supporte())) return t.skip('transitions entre documents absentes de cet Edge');
    await edge.apresNavigation(() => edge.clic('.project-card[data-project="aithan"]'));
    assert.deepEqual(await vt(), ['non', '', '', null]);
});

// Aperçu vidéo au survol (7.2). Le pointeur est amené au centre de la vignette par le protocole DevTools.
const SURVOL_FIN = `matchMedia('(hover: hover) and (pointer: fine)').matches`;
const APERCU = `document.querySelector('[data-project="battle"] video.project-preview')`;
async function survoler(id) {
    const c = await edge.ev(`(() => { const r = document.querySelector('[data-project="${id}"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await edge.souris(c.x, c.y);
}

test('site : survol de la vignette Battle of Roles, aperçu vidéo muet en lecture, sous le titre et le badge, retiré à la sortie', { skip: SANS_EDGE }, async t => {
    await depuis('index.html', { vignette: 'battle' });
    if (!(await edge.ev(SURVOL_FIN))) return t.skip('survol fin non émulé par Edge sans interface');
    await survoler('battle');
    await edge.attendre(`(() => { const v = ${APERCU}; return !!v && v.muted && v.loop && v.getAttribute('src') === 'assets/video/battle-of-roles.mp4'; })()`, 'aperçu posé');
    await edge.attendre(`!${APERCU}.paused && ${APERCU}.currentTime > 0`, 'aperçu en lecture');
    assert.deepEqual(await edge.ev(`(() => {
        const c = document.querySelector('[data-project="battle"]'), a = c.querySelector('.project-cover').getBoundingClientRect(), v = ${APERCU}.getBoundingClientRect();
        const dessus = e => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); };
        return [[v.x - a.x, v.y - a.y, v.width - a.width, v.height - a.height].every(n => Math.abs(n) < 1), dessus(c.querySelector('.project-title h3')), dessus(c.querySelector('.badge'))];
    })()`), [true, true, true], 'la vidéo couvre l\'image ; le titre et le badge restent dessus');
    await edge.souris(1, 1);
    await edge.attendre(`!document.querySelector('video.project-preview')`, 'aperçu retiré');
});

test('site : mouvement réduit, survol sans aperçu', { skip: SANS_EDGE }, async t => {
    await depuis('index.html', { reduit: true, vignette: 'battle' });
    if (!(await edge.ev(SURVOL_FIN))) return t.skip('survol fin non émulé par Edge sans interface');
    await survoler('battle');
    await edge.attendre(`document.querySelector('[data-project="battle"]').matches(':hover')`, 'vignette survolée');
    // Minuterie posée dans la page une fois la vignette survolée : elle sonne après celle de l'aperçu (150 ms), jamais avant.
    assert.equal(await edge.ev(`new Promise(r => setTimeout(() => r(document.querySelectorAll('video.project-preview').length), 400))`), 0);
});
