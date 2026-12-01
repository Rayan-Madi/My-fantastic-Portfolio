import { test, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createSiteServer } from '../tools/serve.mjs';
import { ouvrirEdge, SANS_EDGE } from './helpers/dedale-banc.mjs';

// Le site du worktree, chaque réponse retardée de 40 ms comme par un réseau, sur un port libre. C'est là que la
// transition était le plus souvent abandonnée à l'arrivée avant la règle en ligne du <head> de Projets (mesuré dans
// Edge : 3 arrivées sur 10 réussies, contre 6 sur 10 sans délai).
async function servirSite() {
    const serveur = createSiteServer({ slow: { prefix: '/', ms: 40 } });
    await new Promise(r => serveur.listen(0, '127.0.0.1', r));
    return { base: `http://127.0.0.1:${serveur.address().port}/`, fermer: () => new Promise(r => { serveur.closeAllConnections(); serveur.close(r); }) };
}

// Posée avant tout script. À l'arrivée : dit si une transition a lieu, quelle fiche porte le nom et à combien de px
// elle est de sa place sous la barre (lus une image plus tard, après le <head>). Au départ : quelles vignettes portent
// un nom (pagehide, après pageswap). Partout : toute promesse rejetée sans suite. sessionStorage s'écrit tout de suite
// et passe d'une page à l'autre : une erreur levée au départ, pendant pageswap, n'est pas perdue (le relevé du banc,
// par window.name, ne la rend qu'une navigation plus tard).
const SONDE_VT = `addEventListener('pagereveal', e => {
    sessionStorage.setItem('__vt', e.viewTransition ? 'oui' : 'non');
    requestAnimationFrame(() => {
        const fiche = document.querySelector('.project-media[style*="view-transition-name"]')?.closest('[id]');
        sessionStorage.setItem('__vtnom', fiche?.id ?? '');
        if (fiche) sessionStorage.setItem('__vtecart', Math.round(fiche.getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)));
    });
});
addEventListener('pagehide', () => sessionStorage.setItem('__depart', [...document.querySelectorAll('.project-card[style*="view-transition-name"]')].map(c => c.dataset.project).join()));
addEventListener('unhandledrejection', e => sessionStorage.setItem('__rejets', (sessionStorage.getItem('__rejets') ?? '') + location.pathname + ' : ' + e.reason + ' | '));`;
let site, edge, sonde;
// Montés devant le premier test qui tourne, pas dans before (voir dedale-fichiers.test.mjs).
beforeEach(async () => {
    if (SANS_EDGE) return;
    site ??= await servirSite();
    edge ??= await ouvrirEdge();
    sonde ??= await edge.page.send('Page.addScriptToEvaluateOnNewDocument', { source: SONDE_VT });
});
// Le serveur est arrêté même si la fermeture d'Edge échoue : resté à l'écoute, il gardait le processus du test en vie
// sans fin (vu sous charge : le listage des processus d'Edge sans réponse après 10 s, la suite jamais finie).
after(async () => { try { await edge?.fermer(); } finally { await site?.fermer(); } });
// Aucune erreur de page pendant un test, d'une page à l'autre.
afterEach(async () => { if (edge) assert.deepEqual(await edge.erreursNeuves(), [], 'erreurs de la page'); });
// [transition à l'arrivée, fiche nommée à l'arrivée, vignettes nommées au départ, promesses rejetées sans suite]
const vt = () => edge.ev(`['__vt', '__vtnom', '__depart', '__rejets'].map(k => sessionStorage.getItem(k))`);
const supporte = () => edge.ev(`CSS.supports('view-transition-name: a') && 'onpagereveal' in window`);
async function depuis(page, { reduit = false, vignette = null, largeur = 1440 } = {}) {
    await edge.taille(largeur);
    await edge.reduit(reduit);
    await edge.souris(1, 1);
    await edge.aller(site.base + page, { dedale: false });
    await edge.ev(`sessionStorage.clear(); document.querySelector('[data-project="${vignette}"]')?.scrollIntoView({ block: 'center', behavior: 'instant' })`);
}
const VIGNETTES = ['sniper', 'aithan', 'femed', 'battle'];

// Cinq navigations par une vignette : la transition a lieu à chaque fois. Avec la règle @view-transition dans
// base.css seul, Edge l'abandonnait à l'arrivée plus d'une fois sur deux (« ViewTransition opt-in disabled », mesuré).
// La fiche est à sa place dès le premier rendu : sans cela la page s'affichait en haut, la vignette partait vers une
// image hors de l'écran, et la page ne défilait vers la fiche qu'après son chargement (mesuré : 1 608 px pour Battle of
// Roles à 1440 px, 2 671 px à 375 px).
for (const [id, largeur] of [...VIGNETTES.map(v => [v, 1440]), ['battle', 375]]) {
    test(`site à ${largeur} px : la vignette ${id} devient sa fiche (transition entre documents, nom proj sur elle seule puis sur l'image de sa fiche, déjà à sa place)`, { skip: SANS_EDGE }, async t => {
        await depuis('index.html', { vignette: id, largeur });
        if (!(await supporte())) return t.skip('transitions entre documents absentes de cet Edge');
        await edge.apresNavigation(() => edge.clic(`.project-card[data-project="${id}"]`));
        assert.deepEqual(await vt(), ['oui', id, id, null]);
        const ecart = Number(await edge.ev(`sessionStorage.getItem('__vtecart')`) ?? NaN);   // jamais relevé : NaN, le test tombe
        assert.ok(Math.abs(ecart) <= 2, `fiche à ${ecart} px de sa place sous la barre au premier rendu`);
        await edge.attendre(`document.querySelector('#${id} .project-media').style.viewTransitionName === ''`, 'nom rendu à la fin');
        assert.ok(await edge.ev(`document.getElementById('${id}').classList.contains('in')`));
        assert.equal((await vt())[3], null, 'aucune promesse rejetée sans suite pendant la transition');
    });
}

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
