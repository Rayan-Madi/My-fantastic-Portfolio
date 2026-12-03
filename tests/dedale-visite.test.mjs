import { test, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { monterBanc, ouvrirEdge, ETAT, SANS_EDGE } from './helpers/dedale-banc.mjs';
import { scenario } from '../assets/js/bot/scenario.js';

const V = scenario.visite.map(e => e.texte);
let banc, edge;
// Montés devant le premier test qui tourne, pas dans before (voir dedale-fichiers.test.mjs).
beforeEach(async () => { if (SANS_EDGE) return; banc ??= await monterBanc(); edge ??= await ouvrirEdge(); });
after(async () => { await edge?.fermer(); await banc?.fermer(); });
// Aucune erreur de page pendant un test (exception, rejet, console.error, « ResizeObserver loop »), d'une page à l'autre.
afterEach(async () => { if (edge) assert.deepEqual(await edge.erreursNeuves(), [], 'erreurs de la page'); });
const etat = () => edge.ev(ETAT);
async function neuf(page = 'index.html', largeur = 1440, { reduit = false, hauteur } = {}) {
    await edge.taille(largeur, hauteur);
    await edge.reduit(reduit);
    await edge.souris(1, 1);
    await edge.aller(banc.base + page, { dedale: false });
    await edge.ev('localStorage.clear(), sessionStorage.clear()');
    await edge.aller(banc.base + page);
}
// Visite reprise à l'étape `step` (index 0 à 6) de la page, comme après un changement de page.
async function aEtape(page, step, largeur = 1440, options) {
    await neuf(page, largeur, options);
    await edge.ev(`sessionStorage.setItem('dedale-tour', JSON.stringify({ step: ${step}, page: document.body.dataset.page, saut: 0 }))`);
    await edge.aller(banc.base + page);
}
async function lancer(page = 'index.html', largeur = 1440) {
    await neuf(page, largeur);
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Visite guidée (1 min)');
}
// Dédale arrêté pour la cible dans le mode attendu : 'cote' (aligné sur le haut ou le bas de la cible, ou remonté le
// long d'elle, sa bulle dessous posée au bas de la fenêtre) ou 'bas'.
// Le mode est attendu, pas lu : jusqu'à scrollend, Dédale garde le mode de l'étape d'avant.
// Arrêté : la minuterie des jambes est passée ET la transition de la boîte est finie (la minuterie de 400 ms
// peut sonner avant la fin réelle de la transition) ; une mesure prise ensuite est celle de la place finale.
const pose = (sel, mode = 'cote') => edge.attendre(`(() => {
    const r = document.querySelector('.dedale'), boite = document.querySelector('.dedale-boite');
    if (r.hasAttribute('data-marche') || boite.getAnimations().length || r.dataset.mode !== ${JSON.stringify(mode)}) return null;
    if (r.dataset.mode === 'bas') return 'bas';
    const b = boite.getBoundingClientRect(), c = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();
    const remonte = r.hasAttribute('data-dessous') && Math.abs(innerHeight - 8 - r.querySelector('.dedale-bulle').getBoundingClientRect().bottom) < 2;
    return Math.abs(b.top - c.top) < 2 || Math.abs(b.bottom - c.bottom) < 2 || remonte ? 'cote' : null;
})()`, `Dédale arrêté pour ${sel}, mode ${mode}`);
// Sondes posées dans la page par un test, sans code de production : observateurs de taille vivants (__ro),
// instant de chaque marche lancée (__marches) et durée de chacune (__pas), fin du premier défilement (__fin),
// en ms depuis la pose des sondes (__t0).
const SONDES = `(() => {
    window.__ro = 0;
    window.ResizeObserver = class extends ResizeObserver {
        constructor(f) { super(f); this.vivant = true; window.__ro++; }
        disconnect() { if (this.vivant) window.__ro--; this.vivant = false; super.disconnect(); }
    };
    window.__marches = []; window.__pas = []; window.__t0 = performance.now();
    addEventListener('scrollend', () => { window.__fin ??= performance.now() - window.__t0; });
    const r = document.querySelector('.dedale');
    new MutationObserver(vus => {
        const t = performance.now() - window.__t0;
        for (const _ of vus) { if (r.hasAttribute('data-marche')) window.__marches.push(t); else if (window.__marches.length) window.__pas.push(t - window.__marches.at(-1)); }
    }).observe(r, { attributes: true, attributeFilter: ['data-marche'] });
})()`;
// Horloge de la page : `ms` écoulées depuis la pose des sondes (un horizon, pour constater qu'il ne s'est rien passé).
const passe = ms => edge.attendre(`performance.now() - window.__t0 > ${ms}`, `${ms} ms écoulées dans la page`);
// Geste au clavier et départ de la page, notés par la page qui part : délai entre les deux, sortie par le bord demandée ou non.
const DEPART = `addEventListener('keydown', () => { window.__geste = performance.now(); }, true);
    navigation.addEventListener('navigate', () => sessionStorage.setItem('__depart', JSON.stringify([Math.round(performance.now() - window.__geste), document.querySelector('.dedale').hasAttribute('data-sortie')])));`;
// Contour d'un goto sur #parcours : instant où il est posé, instant où il est retiré (ms de la page).
const CONTOUR = `window.__contour = []; new MutationObserver(() => { const p = document.getElementById('parcours'); if (p && p.classList.contains('dedale-cible') !== (window.__contour.length === 1)) window.__contour.push(performance.now()); }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });`;
// 6.7 : le contour d'un goto tient 3 s. Attente bornée sur son retrait, durée mesurée dans la page.
const contourTenu = async () => {
    const [pose, retire] = await edge.attendre(`window.__contour.length === 2 && window.__contour`, 'contour retiré');
    assert.ok(retire - pose >= 2500 && retire - pose <= 4500, `contour gardé 3 s (${Math.round(retire - pose)} ms)`);
};
// Rangé pour de bon : comme pour pose(), la minuterie des jambes est passée ET la transition de la boîte est finie.
const auRepos = `(() => { const r = document.querySelector('.dedale'); return r.dataset.mode === 'repos' && !r.hasAttribute('data-marche') && !r.querySelector('.dedale-boite').getAnimations().length; })()`;
const parcoursSousLaBarre = `(() => {
    const p = document.getElementById('parcours'), t = p.getBoundingClientRect().top, h = document.querySelector('header').getBoundingClientRect().bottom;
    return p.classList.contains('dedale-cible') && t >= h && t <= h + 24;
})()`;

// Les minuteries sans délai déjà posées dans la page (focus rendu après la fermeture de la lightbox) sont passées :
// une minuterie posée après elles sonne après elles. Attente d'un état, pas une pause.
const minuteriesPassees = () => edge.ev('new Promise(fin => setTimeout(() => setTimeout(fin)))');
const LIGHTBOX_OUVERTE = `document.getElementById('video-lightbox').open`;
// Échap sur la lightbox ouverte, attendu jusqu'à son événement close : l'attribut open tombe d'abord, close part dans
// une tâche suivante (parfois après les minuteries sans délai), et c'est lui qui rend le focus au bouton de la page.
// L'écouteur posé ici passe après ceux de la lightbox et de Dédale.
async function fermerLightbox() {
    await edge.ev(`window.__close = false; document.getElementById('video-lightbox').addEventListener('close', () => { window.__close = true; }, { once: true })`);
    await edge.touche('Escape');
    await edge.attendre('window.__close', 'événement close de la lightbox');
}
// Le visiteur fait défiler la page pendant une étape : nombre de fois où Dédale a été replacé (mode, côté ou marche
// réécrits) quand ce défilement finit. À côté d'une cible, il la suit sans JavaScript (6.5) : 0 attendu.
const replaceAuDefilement = (pas = 40) => edge.ev(`new Promise(fin => {
    let n = 0;
    new MutationObserver(vus => { n += vus.length; }).observe(document.querySelector('.dedale'), { attributes: true, attributeFilter: ['data-mode', 'data-dessous', 'data-marche'] });
    addEventListener('scrollend', () => requestAnimationFrame(() => fin(n)), { once: true });
    scrollBy({ top: ${pas}, behavior: 'instant' });
})`);

// Textes de la cible que la bulle recouvre à l'écran ; [] si aucun.
const sousLaBulle = sel => `(() => {
    const u = document.querySelector('.dedale-bulle').getBoundingClientRect(), pris = [], w = document.createTreeWalker(document.querySelector(${JSON.stringify(sel)}), NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
        const n = w.currentNode, g = document.createRange();
        if (!n.textContent.trim()) continue;
        g.selectNodeContents(n);
        if ([...g.getClientRects()].some(x => x.width && x.left < u.right && x.right > u.left && x.top < u.bottom && x.bottom > u.top)) pris.push(n.textContent.trim().slice(0, 40));
    }
    return pris;
})()`;
// Robot et bulle entiers dans la fenêtre, sous la barre.
const DANS_LA_FENETRE = `(() => {
    const h = document.querySelector('header').getBoundingClientRect().bottom;
    return ['.dedale-robot', '.dedale-bulle'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= h && r.bottom <= innerHeight; });
})()`;

test('visite à 1440 px : étape 1 tout de suite, puis marche de 400 ms jusqu\'au coin de la carte profil, bulle dans l\'écran sans cacher la cible', { skip: SANS_EDGE }, async () => {
    await neuf();
    // Durée de la marche (transition lue au moment où Dédale part), instants de la fin du défilement et du départ de Dédale.
    await edge.ev(`${SONDES}; window.__marche = []; new MutationObserver(() => { const r = document.querySelector('.dedale'); if (r.hasAttribute('data-marche')) __marche.push(getComputedStyle(r.querySelector('.dedale-boite')).transitionDuration); }).observe(document.querySelector('.dedale'), { attributes: true, attributeFilter: ['data-marche'] })`);
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Visite guidée (1 min)');
    const e = await etat();
    assert.deepEqual([e.etat, e.compteur, e.texte, e.choix, e.pied, e.cible, e.focus],
        ['visite', '1 / 7', V[0], ['Suivant'], 'Quitter la visite', ['profile-card'], 'Suivant']);
    assert.equal(await pose('.profile-card'), 'cote');
    assert.ok((await edge.ev('window.__marche')).includes('0.4s'), 'marche de 400 ms');
    const [fin, departs, pas, defile] = await edge.ev('[window.__fin ?? null, window.__marches, window.__pas, scrollY]');
    assert.ok(defile > 0 && fin !== null && departs.length === 1 && Math.abs(departs[0] - fin) < 100, `une seule marche, partie à scrollend, pas au repli de 600 ms (défilé de ${defile} px, fin à ${Math.round(fin)} ms, départs à ${departs.map(Math.round)} ms)`);
    // Les jambes s'arrêtent avec la marche (400 ms) : elles ne marchent pas sur place ensuite.
    assert.ok(pas.length === 1 && pas[0] >= 300 && pas[0] <= 1500, `jambes en marche 400 ms (${pas.map(Math.round)} ms)`);
    const g = await edge.ev(`(() => {
        const b = document.querySelector('.dedale-robot').getBoundingClientRect(), u = document.querySelector('.dedale-bulle').getBoundingClientRect();
        const w = document.querySelector('.hero .wrap'), bord = w.getBoundingClientRect().right - parseFloat(getComputedStyle(w).paddingRight);
        const h = document.querySelector('header').getBoundingClientRect().bottom, c = document.querySelector('.profile-card').getBoundingClientRect();
        return { marge: b.left >= bord && b.right <= document.documentElement.clientWidth, ecran: u.top >= h && u.bottom <= innerHeight, interieur: u.right <= b.left, cibleLibre: u.top >= c.bottom || u.right <= c.left };
    })()`);
    assert.deepEqual(g, { marge: true, ecran: true, interieur: true, cibleLibre: true });
});

test('→ : étape 2 (galaxie pleine largeur) en bas de l\'écran, étape 3 au parcours', { skip: SANS_EDGE }, async () => {
    await lancer();
    await pose('.profile-card');
    await edge.touche('ArrowRight');
    let e = await etat();
    assert.deepEqual([e.compteur, e.cible, e.focus], ['2 / 7', ['scene-band'], 'Suivant']);
    assert.equal(await pose('#scene-band', 'bas'), 'bas');
    const coin = `(() => { const b = document.querySelector('.dedale-robot').getBoundingClientRect(), u = document.querySelector('.dedale-bulle').getBoundingClientRect(), r = document.querySelector('.dedale');
        return [r.hasAttribute('data-dessous'), Math.round(innerWidth - b.right), Math.round(innerHeight - b.bottom), u.bottom <= b.top, u.right <= b.left, ...${DANS_LA_FENETRE}]; })()`;
    assert.deepEqual(await edge.ev(coin), [false, 8, 8, true, false, true, true], 'en bas à droite de la fenêtre, bulle au-dessus de lui');
    await edge.touche('ArrowRight');
    e = await etat();
    assert.deepEqual([e.compteur, e.choix, e.cible], ['3 / 7', ['Voir ses projets →'], ['parcours']]);
    assert.equal(await pose('#parcours'), 'cote');
    // Cible plus haute que l'écran : Dédale à son coin haut, sous la barre, bulle à sa gauche.
    const [dessous, , , , aGauche, robotVu, bulleVue] = await edge.ev(coin);
    assert.deepEqual([dessous, aGauche, robotVu, bulleVue], [false, true, true, true]);
    assert.equal(await edge.ev(`Math.abs(Math.round(document.querySelector('.dedale-robot').getBoundingClientRect().top - document.getElementById('parcours').getBoundingClientRect().top))`), 0);
});

test('changement de page : sortie par le bord, entrée sur Projets à l\'étape 4, focus sur Suivant', { skip: SANS_EDGE }, async () => {
    await aEtape('index.html', 2);
    await pose('#parcours');
    // Notée par la page de départ quand elle part (200 ms après le geste) : sortie demandée depuis le côté
    // de la cible, Dédale passé sous le bord droit, sans élargir la page.
    await edge.ev(`addEventListener('pagehide', () => { const r = document.querySelector('.dedale'), h = document.documentElement;
        sessionStorage.setItem('__sortie', JSON.stringify([r.hasAttribute('data-sortie'), r.dataset.mode, r.querySelector('.dedale-boite').getBoundingClientRect().left >= innerWidth, h.scrollWidth <= h.clientWidth])); }); ${DEPART}`);
    // Posée avant les scripts de la page d'arrivée : où est Dédale dès qu'il est construit.
    const ENTREE = `new MutationObserver((_, o) => { const b = document.querySelector('.dedale-boite'); if (!b) return; o.disconnect(); window.__entree = [b.getBoundingClientRect().left >= innerWidth, document.querySelector('.dedale').hasAttribute('data-marche')]; }).observe(document, { subtree: true, childList: true });`;
    const { identifier } = await edge.page.send('Page.addScriptToEvaluateOnNewDocument', { source: ENTREE });
    try {
        await edge.apresNavigation(() => edge.touche('Enter'));
    } finally {
        await edge.page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
    assert.deepEqual(JSON.parse(await edge.ev(`sessionStorage.getItem('__sortie')`)), [true, 'cote', true, true], 'sortie par le bord, sans défilement horizontal');
    // 6.5 : la sortie dure 200 ms au plus, puis la navigation part (ni tout de suite, ni après une attente).
    const [delai, sortie] = JSON.parse(await edge.ev(`sessionStorage.getItem('__depart')`));
    assert.ok(sortie && delai >= 150 && delai <= 900, `la navigation part 200 ms après le geste (${delai} ms, sortie demandée : ${sortie})`);
    assert.deepEqual(await edge.ev('window.__entree'), [true, true], 'entrée par le bord droit, en marchant');
    const e = await etat();
    assert.deepEqual([e.etat, e.compteur, e.choix, e.focus, e.cible], ['visite', '4 / 7', ['Voir la démo', 'Suivant'], 'Suivant', ['sniper']]);
    assert.equal(await pose('#sniper'), 'cote');
    assert.deepEqual(await edge.ev(DANS_LA_FENETRE), [true, true]);
});

test('« Voir la démo » : lightbox ouverte, Dédale effacé ; Échap la ferme, le focus revient à Suivant, la visite continue', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    // Dédale arrivé : pendant son entrée par le bord, sa bulle est hors de l'écran.
    await pose('#sniper');
    // Un écouteur inscrit après celui de Dédale rend le focus au bouton de démo, comme le fait la lightbox :
    // quel que soit l'ordre des scripts, le focus finit sur Suivant.
    await edge.ev(`document.getElementById('video-lightbox').addEventListener('close', () => document.querySelector('#sniper .play-demo').focus())`);
    await edge.clic('.dedale-choix > *', 'Voir la démo');
    await edge.attendre(`document.getElementById('video-lightbox').open`, 'lightbox ouverte');
    assert.equal(await edge.ev(`getComputedStyle(document.querySelector('.dedale')).display`), 'none');
    await edge.touche('Escape');
    await edge.attendre(`!document.getElementById('video-lightbox').open && document.activeElement.textContent === 'Suivant'`, 'focus rendu à Suivant');
    const e = await etat();
    assert.deepEqual([e.etat, e.compteur, e.efface], ['visite', '4 / 7', false]);
    // Démo suivante ouverte par le visiteur depuis la page, plus par Dédale : à la fermeture, le focus reste à la page.
    await edge.ev(`document.querySelector('#sniper .play-demo').click()`);
    await edge.attendre(LIGHTBOX_OUVERTE, 'lightbox rouverte depuis la page');
    await fermerLightbox();
    await minuteriesPassees();
    assert.equal(await edge.ev(`document.activeElement.className`), 'play-demo', 'le focus n\'est pas repris par Dédale');
});

test('« Voir la démo » à l\'étape AITHAN : c\'est la démo de la cible de l\'étape qui s\'ouvre, pas la première de la page', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 4);
    await pose('#aithan');
    await edge.clic('.dedale-choix > *', 'Voir la démo');
    await edge.attendre(LIGHTBOX_OUVERTE, 'lightbox ouverte');
    assert.deepEqual(await edge.ev(`[document.getElementById('video-lightbox-title').textContent, new URL(document.getElementById('video-lightbox-player').src).pathname]`),
        ['Démo AITHAN', '/assets/video/demo-aithan.mp4']);
    await edge.touche('Escape');
    await edge.attendre(`!${LIGHTBOX_OUVERTE} && document.activeElement.textContent === 'Suivant'`, 'focus rendu à Suivant');
});

// Revue finale du lot 4 (B5) : Dédale, annoncé déplié (aria-expanded), se replie quand on l'active, visite comprise ;
// il prend le chemin de × : la visite s'arrête (avant, rien ne se fermait et le focus revenait à Suivant).
test('clic sur Dédale pendant la visite : la bulle se replie comme par ×, la visite s\'arrête, aria-expanded faux, focus sur Dédale', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    await pose('#sniper');
    await edge.ev(`document.querySelector('.dedale-x').focus()`);
    await edge.clic('.dedale-robot');
    const e = await etat();
    assert.deepEqual([e.etat, e.ouvert, e.expanded, e.visite, e.cible, e.focus], ['repos', false, 'false', null, [], 'Ouvrir le guide']);
    assert.equal(JSON.parse(e.prefs).dismissed, true);
});

test('fenêtre redimensionnée pendant la démo (Dédale effacé, mesures nulles) : replacé à la fermeture de la lightbox', { skip: SANS_EDGE }, async () => {
    // 1300 px : la marge ne suffit plus, Dédale passe en bas. 600 px de haut : la bulle ne tient plus sous la cible, Dédale
    // remonte le long d'elle. 400 px : la cible dépasse l'écran, il passe à son coin haut.
    for (const [largeur, hauteur, mode, dessous] of [[1300, 700, 'bas', false], [1440, 600, 'cote', true], [1440, 400, 'cote', false], [1440, 860, 'cote', true]]) {
        await aEtape('mesprojets.html', 3);
        assert.equal(await pose('#sniper'), 'cote');
        await edge.clic('.dedale-choix > *', 'Voir la démo');
        await edge.attendre(`document.getElementById('video-lightbox').open`, 'lightbox ouverte');
        // resize reçu par la page avant la fermeture : c'est lui qui replace, Dédale encore effacé.
        await edge.ev(`window.__resize = 0; addEventListener('resize', () => window.__resize++)`);
        await edge.taille(largeur, hauteur);
        await edge.attendre(`window.__resize > 0 && innerWidth === ${largeur} && innerHeight === ${hauteur}`, 'fenêtre redimensionnée');
        await edge.touche('Escape');
        await edge.attendre(`!document.getElementById('video-lightbox').open && document.activeElement.textContent === 'Suivant'`, 'lightbox fermée');
        assert.equal(await pose('#sniper', mode), mode, `${largeur} × ${hauteur}`);
        assert.deepEqual(await edge.ev(`[document.querySelector('.dedale').hasAttribute('data-dessous'), ...${DANS_LA_FENETRE}]`), [dessous, true, true], `${largeur} × ${hauteur}`);
    }
});

test('fenêtre réduite en hauteur pendant une étape, la bulle ne tient plus sous la cible : cible entière à l\'écran, Dédale remonte le long d\'elle et sa bulle ne recouvre pas son texte ; cible qui dépasse l\'écran, il passe à son coin haut', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    assert.equal(await pose('#sniper'), 'cote');
    assert.deepEqual(await edge.ev(`[document.querySelector('.dedale').hasAttribute('data-dessous'), ...${DANS_LA_FENETRE}]`), [true, true, true]);
    await edge.ev(`window.__resize = 0; addEventListener('resize', () => window.__resize++)`);
    const reduire = async hauteur => {
        await edge.ev('window.__resize = 0');
        await edge.taille(1440, hauteur);
        await edge.attendre(`window.__resize > 0 && innerHeight === ${hauteur}`, 'fenêtre redimensionnée');
        assert.equal(await pose('#sniper'), 'cote');
    };
    // 600 px : le bas de la cible est encore à l'écran, la bulle ne tient plus dessous. Vu sur les vraies fiches
    // (tâche 8) : au coin haut, la bulle recouvrait le titre et le texte de la fiche.
    await reduire(600);
    const g = await edge.ev(`(() => {
        const b = document.querySelector('.dedale-robot').getBoundingClientRect(), u = document.querySelector('.dedale-bulle').getBoundingClientRect(), c = document.getElementById('sniper').getBoundingClientRect();
        return { cible: c.bottom <= innerHeight, dessous: document.querySelector('.dedale').hasAttribute('data-dessous'), leLong: b.top > c.top && b.bottom < c.bottom, bulleDessous: u.top >= b.bottom && u.right <= b.left,
            auBas: Math.round(innerHeight - u.bottom), texte: ${sousLaBulle('#sniper')}, fenetre: ${DANS_LA_FENETRE} };
    })()`);
    assert.deepEqual(g, { cible: true, dessous: true, leLong: true, bulleDessous: true, auBas: 8, texte: [], fenetre: [true, true] });
    // 400 px : la cible dépasse l'écran, Dédale passe à son coin haut, sa bulle à sa gauche.
    await reduire(400);
    assert.deepEqual(await edge.ev(`[document.getElementById('sniper').getBoundingClientRect().bottom > innerHeight, document.querySelector('.dedale').hasAttribute('data-dessous'), Math.abs(Math.round(document.querySelector('.dedale-robot').getBoundingClientRect().top - document.getElementById('sniper').getBoundingClientRect().top)), ...${DANS_LA_FENETRE}]`), [true, false, 0, true, true]);
});

test('la page bouge sous Dédale (cible agrandie, bloc inséré au-dessus) : il suit sa cible sans que la fenêtre change', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    assert.equal(await pose('#sniper'), 'cote');
    const ecart = `(() => { const b = document.querySelector('.dedale-boite').getBoundingClientRect(), c = document.getElementById('sniper').getBoundingClientRect(); return Math.abs(b.bottom - c.bottom) < 2 && Math.round(c.bottom + scrollY); })()`;
    // Bas de la cible dans la page : l'ancrage du défilement peut la garder en place à l'écran.
    const bas = await edge.ev(ecart);
    assert.ok(bas, 'aligné sur le bas de la cible');
    // Hauteur de page figée (comme sous un body en min-height) : seule la cible change de taille.
    // Deux images : le changement de hauteur de la page est signalé à Dédale avant que la cible ne bouge.
    const page = await edge.ev(`new Promise(fin => { document.body.style.minHeight = document.documentElement.scrollHeight + 500 + 'px'; requestAnimationFrame(() => requestAnimationFrame(() => fin(document.documentElement.scrollHeight))); })`);
    await edge.ev(`document.getElementById('sniper').style.minHeight = '480px'`);
    assert.equal(await edge.attendre(ecart, 'Dédale suit le bas de la cible agrandie'), bas + 60);
    assert.equal(await edge.ev(`document.documentElement.scrollHeight`), page, 'la page n’a pas changé de hauteur');
    // Hauteur de page libre : la cible est poussée sans changer de taille.
    await edge.ev(`document.body.style.minHeight = ''`);
    await edge.ev(`document.getElementById('sniper').insertAdjacentHTML('beforebegin', '<div style="height: 50px"></div>')`);
    assert.equal(await edge.attendre(ecart, 'Dédale suit la cible poussée vers le bas'), bas + 110);
    assert.deepEqual(await edge.ev(DANS_LA_FENETRE), [true, true]);
});

test('au repos, menu ouvert, fenêtre redimensionnée pendant une démo de la page : bulle replacée à la fermeture', { skip: SANS_EDGE }, async () => {
    await neuf('mesprojets.html');
    await edge.clic('.dedale-robot');
    assert.deepEqual(await edge.ev(DANS_LA_FENETRE), [true, true]);
    await edge.ev(`document.querySelector('#sniper .play-demo').click()`);
    await edge.attendre(`document.getElementById('video-lightbox').open`, 'lightbox ouverte');
    await edge.ev(`window.__resize = 0; addEventListener('resize', () => window.__resize++)`);
    await edge.taille(1440, 600);
    await edge.attendre(`window.__resize > 0 && innerHeight === 600`, 'fenêtre redimensionnée');
    await fermerLightbox();
    await edge.attendre(`!document.getElementById('video-lightbox').open && !document.querySelector('.dedale').hasAttribute('data-efface')`, 'lightbox fermée, Dédale réaffiché');
    // Démo lancée par la page, pas par Dédale : le focus reste au bouton de la page (un vol de focus différé aurait eu lieu).
    await minuteriesPassees();
    const e = await etat();
    assert.deepEqual([e.etat, e.ouvert, e.focus], ['menu', true, 'BUTTON']);
    assert.equal(await edge.ev(`document.activeElement.className`), 'play-demo');
    assert.deepEqual(await edge.ev(DANS_LA_FENETRE), [true, true]);
});

test('rechargement en pleine visite : reprise à la même étape', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 4);
    assert.deepEqual((await etat()).cible, ['aithan']);
    await edge.aller(banc.base + 'mesprojets.html');
    const e = await etat();
    assert.deepEqual([e.compteur, e.cible], ['5 / 7', ['aithan']]);
});

test('rechargement après « Suivant » : étape atteinte au clavier mémorisée, reprise au même endroit, focus sur Suivant',{ skip: SANS_EDGE }, async () => {
    await lancer();
    await pose('.profile-card');
    await edge.touche('ArrowRight');
    assert.equal((await etat()).compteur, '2 / 7');
    const charge = edge.page.once('Page.loadEventFired');
    await edge.page.send('Page.reload');
    await charge;
    await edge.attendre(`!!document.querySelector('.dedale-robot')`, 'Dédale après le rechargement');
    const e = await etat();
    assert.deepEqual([e.etat, e.compteur, e.cible, e.focus], ['visite', '2 / 7', ['scene-band'], 'Suivant']);
    assert.equal(await pose('#scene-band', 'bas'), 'bas');
});

test('Projets → Contact, étape 7 : → dans le formulaire bouge le curseur sans avancer ; Terminer, « Quête accomplie ! », puis « ? »', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 5);
    assert.deepEqual((await etat()).choix, ['Suivant →']);
    await edge.apresNavigation(() => edge.touche('Enter'));
    let e = await etat();
    assert.deepEqual([e.compteur, e.cible, e.choix, e.focus], ['7 / 7', ['contact-form-card'], ['Télécharger le CV (+1 XP)', 'Terminer'], 'Terminer']);
    await edge.ev(`(() => { const t = document.getElementById('message'); t.focus(); t.value = 'abc'; t.setSelectionRange(0, 0); })()`);
    await edge.touche('ArrowRight');
    assert.equal(await edge.ev(`document.getElementById('message').selectionStart`), 1, 'le curseur bouge');
    assert.equal((await etat()).compteur, '7 / 7', 'la visite n\'avance pas');
    await pose('.contact-form-card');
    await edge.clic('.dedale-choix > *', 'Terminer');
    e = await etat();
    assert.deepEqual([e.etat, e.texte, e.choix, e.visite, e.cible], ['fin', 'Quête accomplie !', ['Fermer'], null, []]);
    assert.equal(JSON.parse(e.prefs).done, true);
    await edge.clic('.dedale-choix > *', 'Fermer');
    e = await etat();
    assert.deepEqual([e.etat, e.m], ['repos', '?']);
    await edge.attendre(auRepos, 'retour au repos');
});

test('« +1 XP » : le CV affiche « +1 XP » sans changer d\'étape', { skip: SANS_EDGE }, async () => {
    await aEtape('contact.html', 6);
    await pose('.contact-form-card');
    // « +1 XP » ne reste que 0,9 s : il est relevé dans la page à son apparition, pas guetté d'ici. Sous charge, deux
    // lectures espacées de plus de 0,9 s ne le voyaient jamais (suite complète, revue de la tâche 9 : attente dépassée).
    await edge.ev(`window.__xp = []; new MutationObserver(vus => { for (const v of vus) for (const n of v.addedNodes) if (n.classList?.contains('dedale-xp')) window.__xp.push([n.textContent, n.getAttribute('aria-hidden')]); }).observe(document.querySelector('.dedale'), { subtree: true, childList: true })`);
    await edge.clic('.dedale-choix > *', 'Télécharger le CV (+1 XP)');
    assert.deepEqual(await edge.attendre(`window.__xp.length && window.__xp`, '« +1 XP » affiché'), [['+1 XP', 'true']]);
    assert.equal((await etat()).compteur, '7 / 7');
    // Retiré une fois son animation finie : les « +1 XP » ne s'empilent pas dans Dédale.
    await edge.attendre(`!document.querySelector('.dedale-xp')`, '« +1 XP » retiré');
});

test('visite lancée depuis Projets : « On commence par l\'accueil », puis étape 1 sur l\'accueil', { skip: SANS_EDGE }, async () => {
    await neuf('mesprojets.html');
    const charge = edge.page.once('Page.loadEventFired');
    const dit = await edge.ev(`(() => {
        document.querySelector('.dedale-robot').click();
        [...document.querySelectorAll('.dedale-choix > *')].find(b => b.textContent === 'Visite guidée (1 min)').click();
        return document.querySelector('.dedale-texte').textContent;
    })()`);
    assert.equal(dit, "On commence par l'accueil");
    await charge;
    await edge.attendre(`!!document.querySelector('.dedale-robot')`, 'Dédale sur l\'accueil');
    const e = await etat();
    assert.deepEqual([e.etat, e.compteur, e.cible], ['visite', '1 / 7', ['profile-card']]);
});

test('étape sautée : galaxie sans canevas rendu, compteur ajusté', { skip: SANS_EDGE }, async () => {
    await neuf();
    await edge.ev(`document.getElementById('scene').style.display = 'none'`);
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Visite guidée (1 min)');
    assert.equal((await etat()).compteur, '1 / 6');
    await edge.touche('ArrowRight');
    const e = await etat();
    assert.deepEqual([e.compteur, e.cible], ['2 / 6', ['parcours']]);
});

// Revue finale : seul le canevas non rendu avait un témoin. Les deux autres clauses de utilisable() (taille nulle,
// visibility: hidden) pouvaient être retirées de dedale.js, tous les tests verts : l'étape aurait montré du vide.
// La carte profil n'a pas de canevas : seule la clause visée peut la faire sauter.
for (const [nom, style] of [['de taille nulle (display: none)', `display = 'none'`], ['masquée (visibility: hidden)', `visibility = 'hidden'`]]) {
    test(`étape sautée : cible ${nom}, la visite commence à l'étape suivante, compteur ajusté`, { skip: SANS_EDGE }, async () => {
        await neuf();
        await edge.ev(`document.querySelector('.profile-card').style.${style}`);
        await edge.clic('.dedale-robot');
        await edge.clic('.dedale-choix > *', 'Visite guidée (1 min)');
        const e = await etat();
        assert.deepEqual([e.etat, e.compteur, e.cible, e.texte], ['visite', '1 / 6', ['scene-band'], V[1]]);
    });
}

// 6.7 : « Voir la démo » n'apparaît que si la fiche a un data-video. Le filtre de rendre() pouvait être retiré de
// dedale.js, tous les tests verts : le bouton serait resté, sans rien ouvrir.
test('« Voir la démo » : absent quand la fiche de l\'étape n\'a pas de démo, présent sinon', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    assert.deepEqual((await etat()).choix, ['Voir la démo', 'Suivant'], 'étape 4, fiche avec démo');
    await edge.ev(`document.querySelector('#aithan .play-demo').removeAttribute('data-video')`);
    await edge.touche('ArrowRight');
    const e = await etat();
    assert.deepEqual([e.compteur, e.choix, e.focus], ['5 / 7', ['Suivant'], 'Suivant'], 'étape 5, bouton de démo sans data-video');
});

test('375 px : Dédale en bas de l\'écran à chaque étape, bulle au-dessus de lui et dans l\'écran', { skip: SANS_EDGE }, async () => {
    await lancer('index.html', 375);
    for (const cible of ['.profile-card', '#scene-band', '#parcours']) {
        assert.equal(await pose(cible, 'bas'), 'bas', cible);
        const g = await edge.ev(`(() => {
            const u = document.querySelector('.dedale-bulle').getBoundingClientRect(), b = document.querySelector('.dedale-robot').getBoundingClientRect(), h = document.querySelector('header').getBoundingClientRect().bottom;
            return { dessus: u.bottom <= b.top, ecran: u.top >= h && u.left >= 0 && u.right <= innerWidth, horizontal: document.documentElement.scrollWidth <= document.documentElement.clientWidth };
        })()`);
        assert.deepEqual(g, { dessus: true, ecran: true, horizontal: true }, cible);
        if (cible !== '#parcours') await edge.touche('ArrowRight');
    }
});

/* Mode « bas » (03/12) : la bulle ne cache plus le texte que Dédale présente (fiches et formulaire sur les vraies pages :
   dedale-site.test.mjs). */
test('375 px, visite : deux boutons côte à côte dans la bulle ; le menu des questions garde ses choix les uns sous les autres', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3, 375);
    assert.equal(await pose('#sniper', 'bas'), 'bas');
    const hauts = () => edge.ev(`[...document.querySelectorAll('.dedale-choix > *')].map(b => Math.round(b.getBoundingClientRect().top))`);
    const v = await hauts();
    assert.equal(v.length, 2);
    assert.equal(v[0], v[1], 'Voir la démo et Suivant sur la même ligne');
    await neuf('index.html', 375);
    await edge.clic('.dedale-robot');
    const q = await hauts();
    assert.ok(q.length > 2 && new Set(q).size === q.length, 'choix du menu empilés');
});

// Boutons côte à côte : un libellé sur deux lignes ne laisse pas un mot seul en bas (« (+1 » puis « XP) »).
test('375 px, étape 7 : « Télécharger le CV (+1 XP) » passe à la ligne avant « (+1 XP) », pas au milieu', { skip: SANS_EDGE }, async () => {
    await aEtape('contact.html', 6, 375);
    assert.equal(await pose('.contact-form-card', 'bas'), 'bas');
    assert.deepEqual(await edge.ev(`(() => {
        const b = [...document.querySelectorAll('.dedale-choix > *')].find(x => x.textContent.startsWith('Télécharger')), n = b.firstChild, t = n.textContent;
        const haut = (i, j) => { const g = document.createRange(); g.setStart(n, i); g.setEnd(n, j); return Math.round(g.getClientRects()[0].top); };
        const i = t.indexOf('(+1');
        return { lignes: Math.round(b.getBoundingClientRect().height) > 44, memeLigne: haut(i, i + 1) === haut(t.length - 1, t.length), avantSeul: haut(0, 1) !== haut(i, i + 1) };
    })()`), { lignes: true, memeLigne: true, avantSeul: true });
});

/* Place réservée sous la page tant que Dédale est rangé en bas pendant une visite : la fin de la page (dernière
   fiche, formulaire) peut monter au-dessus de la bulle. Rien quand Dédale est à côté de la cible (1440 px), rien
   hors visite. */
const RESERVE = `parseFloat(getComputedStyle(document.body).paddingBottom)`;
test('1366 × 768, étape 6 : Tout Night, dernière fiche, est alignée sous la barre comme les autres ; place réservée retirée en quittant la visite', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 5, 1366, { hauteur: 768 });
    assert.equal(await pose('#toutnight', 'bas'), 'bas');
    await edge.attendre(`Math.abs(document.getElementById('toutnight').getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) < 3`, 'Tout Night sous la barre');
    assert.ok(await edge.ev(RESERVE) > 0, 'place réservée en visite, Dédale en bas');
    await edge.clic('.dedale-pied');
    await edge.attendre(`document.querySelector('.dedale').dataset.etat !== 'visite'`, 'visite quittée');
    assert.equal(await edge.ev(RESERVE), 0, 'place rendue hors visite');
});

test('1440 px, Dédale à côté de la cible : aucune place réservée sous la page', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 5, 1440);
    assert.equal(await pose('#toutnight'), 'cote');
    assert.equal(await edge.ev(RESERVE), 0);
});

test('Précédent pendant la visite : la page ne correspond plus à l\'étape, visite arrêtée, Dédale visible au repos', { skip: SANS_EDGE }, async () => {
    await aEtape('index.html', 2);
    // Edge 158 garde la page dans le cache d'historique malgré no-store (pageshow, sans load) ;
    // une page rechargée est admise aussi : dans les deux cas, Dédale a relu l'état.
    await edge.ev(`window.__ancienne = true; addEventListener('pageshow', e => { window.__retour = e.persisted; })`);
    await edge.apresNavigation(() => edge.touche('Enter'));
    assert.deepEqual((await etat()).cible, ['sniper']);
    // Différé : l'évaluation rend la main avant que la page ne parte.
    await edge.ev('setTimeout(() => history.back(), 0)');
    await edge.attendre(`document.body.dataset.page === 'accueil' && (window.__ancienne ? window.__retour === true : document.readyState === 'complete' && !!document.querySelector('.dedale-robot'))`, 'retour sur l\'accueil');
    const e = await etat();
    assert.deepEqual([e.etat, e.visite, e.efface, e.ouvert], ['repos', null, false, false]);
    assert.deepEqual(await edge.ev(`(() => { const r = document.querySelector('.dedale'); return [r.hasAttribute('data-sortie'), getComputedStyle(r).display]; })()`), [false, 'block']);
    await edge.attendre(auRepos, 'Dédale rangé');
    assert.equal((await edge.ev(DANS_LA_FENETRE))[0], true, 'robot dans la fenêtre');
});

// Témoin de l'attente « au repos » du test ci-dessus. Revenu du cache d'historique, Dédale regagne sa place de repos par
// une marche de 400 ms ; la minuterie des jambes peut sonner avant la fin réelle de la transition (page occupée), et
// le robot, mesuré à ce moment-là, était encore hors de la fenêtre (suite complète sous charge, revue de la tâche 9 :
// « robot dans la fenêtre, false !== true »). Ici la marche est tenue en pause : tant qu'elle dure, pas de repos.
test("attente « au repos » : minuterie des jambes passée mais boîte encore en marche, Dédale n'est pas dit au repos ; la marche finie, il l'est, dans la fenêtre", { skip: SANS_EDGE }, async () => {
    await aEtape('index.html', 2);
    await pose('#parcours');
    // Comme au retour du cache après un départ vers Projets : l'état est celui d'une autre page, la visite s'arrête.
    const tenues = await edge.ev(`(() => {
        sessionStorage.setItem('dedale-tour', JSON.stringify({ step: 3, page: 'projets', saut: 0 }));
        dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        const marches = document.querySelector('.dedale-boite').getAnimations();
        marches.forEach(a => a.pause());
        return marches.length;
    })()`);
    assert.ok(tenues >= 1, 'une marche est en cours, tenue en pause');
    await edge.attendre(`document.querySelector('.dedale').dataset.mode === 'repos' && !document.querySelector('.dedale').hasAttribute('data-marche')`, 'minuterie des jambes passée');
    assert.equal(await edge.ev(auRepos), false, 'marche en pause : Dédale pas encore au repos');
    await edge.ev(`document.querySelector('.dedale-boite').getAnimations().forEach(a => a.finish())`);
    await edge.attendre(auRepos, 'Dédale rangé');
    assert.equal((await edge.ev(DANS_LA_FENETRE))[0], true, 'robot dans la fenêtre');
});

test('cache d\'historique (pageshow persisted) : état relu ; visite arrêtée si la page ne correspond plus, reprise sinon', { skip: SANS_EDGE }, async () => {
    await aEtape('index.html', 2);
    await pose('#parcours');
    await edge.ev(`sessionStorage.setItem('dedale-tour', JSON.stringify({ step: 3, page: 'projets', saut: 0 })); document.querySelector('.dedale').dataset.sortie = ''; dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`);
    let e = await etat();
    assert.deepEqual([e.etat, e.visite, e.cible], ['repos', null, []]);
    assert.equal(await edge.ev(`document.querySelector('.dedale').hasAttribute('data-sortie')`), false);
    await edge.ev(`sessionStorage.setItem('dedale-tour', JSON.stringify({ step: 1, page: 'accueil', saut: 0 })); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`);
    e = await etat();
    assert.deepEqual([e.etat, e.compteur, e.cible], ['visite', '2 / 7', ['scene-band']]);
});

test('cache d\'historique à la même étape (le cas d\'un vrai retour : étape en mémoire et étape mémorisée égales) : contour, place à côté de la cible et focus rétablis', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    assert.equal(await pose('#sniper'), 'cote');
    // dedale-tour laissé tel quel : la page revient du cache à l'étape où elle l'a quittée.
    await edge.ev(`${SONDES}; new MutationObserver(() => { if (document.querySelector('.dedale').dataset.mode === 'cote') window.__place ??= performance.now() - window.__t0; }).observe(document.querySelector('.dedale'), { attributes: true, attributeFilter: ['data-mode'] });
        dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`);
    const e = await etat();
    assert.deepEqual([e.etat, e.compteur, e.cible, e.focus], ['visite', '4 / 7', ['sniper'], 'Suivant']);
    assert.equal(await pose('#sniper'), 'cote');
    // La cible est déjà sous la barre : rien ne défile, aucun scrollend ; le repli de 600 ms place Dédale (6.5).
    const [fin, place] = await edge.ev('[window.__fin ?? null, window.__place]');
    assert.ok(fin === null && place >= 400 && place <= 1500, `placé par le repli de 600 ms (scrollend : ${fin}, placé à ${Math.round(place)} ms)`);
    // Le repli passé sans défilement, plus rien n'attend scrollend : quand le visiteur fait défiler la page,
    // Dédale suit sa cible sans être replacé.
    assert.equal(await replaceAuDefilement(), 0, 'aucun replacement au défilement du visiteur');
});

test('long défilement (cible à 4000 px) : le repli de 600 ms lance la marche avant la fin du défilement ; à scrollend, Dédale et sa bulle sont replacés pour de bon, avec un seul observateur', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    assert.equal(await pose('#sniper'), 'cote');
    await edge.ev(`document.getElementById('aithan').style.marginTop = '4000px'; ${SONDES}`);
    await edge.touche('ArrowRight');
    await edge.attendre('window.__fin', 'fin du défilement');
    assert.equal(await pose('#aithan'), 'cote');
    const [fin, departs, ro] = await edge.ev('[window.__fin, window.__marches, window.__ro]');
    // Sans cela le test ne dit rien : sous une charge extrême le repli peut sonner après scrollend (relancer avant de conclure).
    assert.ok(departs.length > 0 && departs[0] < fin, `le repli a lancé la marche avant scrollend (départs à ${departs.map(Math.round)} ms, fin du défilement à ${Math.round(fin)} ms)`);
    // Au repli la cible est encore trop basse pour la bulle (coin haut) ; à scrollend la place a changé (coin bas) :
    // Dédale y va en marchant, il n'y est pas posé d'un coup.
    assert.equal(departs.length, 2, `une marche au repli, une autre à scrollend vers la bonne place (départs à ${departs.map(Math.round)} ms)`);
    // Comme après un défilement court : la bulle tient sous la cible, Dédale est à son coin bas.
    const g = await edge.ev(`(() => {
        const b = document.querySelector('.dedale-robot').getBoundingClientRect(), u = document.querySelector('.dedale-bulle').getBoundingClientRect(), c = document.getElementById('aithan').getBoundingClientRect();
        return { dessous: document.querySelector('.dedale').hasAttribute('data-dessous'), coinBas: Math.abs(b.bottom - c.bottom) < 2, sousLaCible: u.top >= c.bottom, fenetre: ${DANS_LA_FENETRE} };
    })()`);
    assert.deepEqual(g, { dessous: true, coinBas: true, sousLaCible: true, fenetre: [true, true] });
    assert.equal(ro, 1, 'un seul observateur de taille vivant');
});

// Sondes d'un défilement suivi par le repli puis par scrollend (à poser après SONDES) : transitions de la boîte seule
// (pas celles du robot) lancées et coupées (__trans), place et décalage de la bulle écrits au départ de chaque marche
// puis après scrollend (__places, __bulles), instant où les jambes s'arrêtent (__arret).
const TRACE = `(() => {
    window.__trans = { transitionrun: 0, transitioncancel: 0 }; window.__places = []; window.__bulles = [];
    const r = document.querySelector('.dedale'), boite = r.querySelector('.dedale-boite');
    const noter = () => { window.__places.push([boite.style.left, boite.style.top, r.hasAttribute('data-dessous')].join()); window.__bulles.push(r.style.getPropertyValue('--bulle-y')); };
    for (const t in window.__trans) boite.addEventListener(t, e => { if (e.target === boite) window.__trans[t]++; });
    // Minuterie : l'écouteur de Dédale, inscrit après celui-ci, a replacé avant la lecture.
    addEventListener('scrollend', () => setTimeout(noter));
    new MutationObserver(() => { if (r.hasAttribute('data-marche')) noter(); else window.__arret = performance.now() - window.__t0; }).observe(r, { attributes: true, attributeFilter: ['data-marche'] });
})()`;

test('scrollend reçu en pleine marche lancée par le repli, vers la même place : la marche de 400 ms n\'est ni coupée ni relancée', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    assert.equal(await pose('#sniper'), 'cote');
    // Cible plus haute que l'écran, à 8000 px : sa place (coin haut) ne dépend pas du défilement, et le vrai scrollend
    // arrive bien après le repli. Deux images après le départ, un scrollend est distribué à la page : l'instant ne doit
    // rien à la durée du défilement. État noté juste avant : transition de la boîte en cours, défilement pas fini.
    await edge.ev(`Object.assign(document.getElementById('aithan').style, { marginTop: '8000px', minHeight: '1200px' }); ${SONDES}; ${TRACE};
        new MutationObserver((_, o) => { o.disconnect(); requestAnimationFrame(() => requestAnimationFrame(() => {
            window.__vol = [document.querySelector('.dedale-boite').getAnimations().length, window.__fin ?? null];
            dispatchEvent(new Event('scrollend'));
        })); }).observe(document.querySelector('.dedale'), { attributes: true, attributeFilter: ['data-marche'] })`);
    await edge.touche('ArrowRight');
    await edge.attendre('window.__vol', 'scrollend distribué');
    assert.equal(await pose('#aithan'), 'cote');
    const [vol, departs, arret, trans, places] = await edge.ev('[window.__vol, window.__marches, window.__arret, window.__trans, window.__places]');
    const releve = `départs à ${departs.map(Math.round)} ms, jambes arrêtées à ${Math.round(arret)} ms`;
    // Sans cela le test ne dit rien (relancer avant de conclure) : marche finie ou défilement fini avant les deux images.
    assert.deepEqual(vol, [1, null], 'scrollend distribué en pleine marche, avant la fin du défilement');
    assert.ok(places.length > 1 && new Set(places).size === 1, `même place au repli et à scrollend (${places.join(' ; ')})`);
    // Une seule pose de data-marche : la minuterie des jambes, armée avec elle, n'a pas été relancée à scrollend.
    assert.equal(departs.length, 1, `une seule marche (${releve})`);
    assert.deepEqual(trans, { transitionrun: 1, transitioncancel: 0 }, `transition de la boîte lancée une fois, jamais coupée (${releve})`);
    assert.ok(arret - departs[0] >= 300 && arret - departs[0] <= 1500, `jambes en marche 400 ms depuis le premier départ (${releve})`);
});

test('défilement moyen (cible à 1700 px) : scrollend arrive pendant la marche lancée par le repli, vers la même place ; une seule marche de 400 ms, jamais coupée', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    assert.equal(await pose('#sniper'), 'cote');
    await edge.ev(`document.getElementById('aithan').style.marginTop = '1700px'; ${SONDES}; ${TRACE}`);
    await edge.touche('ArrowRight');
    await edge.attendre('window.__fin', 'fin du défilement');
    assert.equal(await pose('#aithan'), 'cote');
    const [fin, departs, arret, trans, places] = await edge.ev('[window.__fin, window.__marches, window.__arret, window.__trans, window.__places]');
    const releve = `départs à ${departs.map(Math.round)} ms, fin du défilement à ${Math.round(fin)} ms, jambes arrêtées à ${Math.round(arret)} ms`;
    // Le même cas avec le vrai scrollend, qui tombe d'ordinaire vers 800 ms, en pleine marche. Sous une charge extrême
    // le repli peut sonner après scrollend (relancer avant de conclure) ; scrollend peut aussi arriver une fois la marche
    // finie : le test reste juste, c'est alors le témoin d'au-dessus qui tient le cas.
    assert.ok(departs.length > 0 && departs[0] < fin, `le repli a lancé la marche avant scrollend (${releve})`);
    assert.ok(places.length > 1 && new Set(places).size === 1, `même place au repli et à scrollend (${places.join(' ; ')})`);
    // Une seule pose de data-marche : la minuterie des jambes, armée avec elle, n'a pas été relancée à scrollend.
    assert.equal(departs.length, 1, `une seule marche (${releve})`);
    assert.deepEqual(trans, { transitionrun: 1, transitioncancel: 0 }, `transition de la boîte lancée une fois, jamais coupée (${releve})`);
    assert.ok(arret - departs[0] >= 300 && arret - departs[0] <= 1500, `jambes en marche 400 ms depuis le premier départ (${releve})`);
    assert.deepEqual(await edge.ev(`[document.querySelector('.dedale').hasAttribute('data-dessous'), ...${DANS_LA_FENETRE}]`), [true, true, true]);
});

test('défilement moyen, colonne décalée de côté pendant la marche (sans changer de taille) : à scrollend la place a changé, Dédale repart vers elle en marchant', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    assert.equal(await pose('#sniper'), 'cote');
    // Deux images après le premier départ (l'observateur de taille a déjà fait son premier rapport), la colonne glisse
    // vers la gauche : ni la cible ni la page ne changent de taille, aucun observateur ne le voit.
    await edge.ev(`document.getElementById('aithan').style.marginTop = '1700px'; ${SONDES}; ${TRACE};
        new MutationObserver((_, o) => { o.disconnect(); requestAnimationFrame(() => requestAnimationFrame(() => { document.getElementById('aithan').closest('.wrap').style.marginRight = '80px'; })); }).observe(document.querySelector('.dedale'), { attributes: true, attributeFilter: ['data-marche'] })`);
    await edge.touche('ArrowRight');
    await edge.attendre('window.__fin', 'fin du défilement');
    assert.equal(await pose('#aithan'), 'cote');
    const [fin, departs, places] = await edge.ev('[window.__fin, window.__marches, window.__places]');
    assert.ok(departs.length > 0 && departs[0] < fin, `le repli a lancé la marche avant scrollend (départs à ${departs.map(Math.round)} ms, fin du défilement à ${Math.round(fin)} ms)`);
    const [x0, y0] = places[0].split(','), [x1, y1] = places.at(-1).split(',');
    assert.ok(x0 !== x1 && y0 === y1, `place décalée de côté seulement (${places.join(' ; ')})`);
    assert.equal(departs.length, 2, `une marche au repli, une autre à scrollend vers la place décalée (départs à ${departs.map(Math.round)} ms)`);
    // Arrivé : au milieu de la marge droite de la colonne décalée.
    assert.deepEqual(await edge.ev(`(() => {
        const b = document.querySelector('.dedale-robot').getBoundingClientRect(), w = document.getElementById('aithan').closest('.wrap');
        const bord = w.getBoundingClientRect().right - parseFloat(getComputedStyle(w).paddingRight);
        return [Math.abs(b.left - bord - (document.documentElement.clientWidth - b.right)) <= 1, ...${DANS_LA_FENETRE}];
    })()`), [true, true, true]);
});

test('long défilement (cible à 8000 px) vers une cible plus haute que l\'écran : même place au repli et à scrollend, Dédale ne remarche pas, sa bulle est replacée à scrollend', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    assert.equal(await pose('#sniper'), 'cote');
    await edge.ev(`Object.assign(document.getElementById('aithan').style, { marginTop: '8000px', minHeight: '1200px' }); ${SONDES}; ${TRACE}`);
    await edge.touche('ArrowRight');
    await edge.attendre('window.__fin', 'fin du défilement');
    assert.equal(await pose('#aithan'), 'cote');
    const [fin, departs, places, bulles] = await edge.ev('[window.__fin, window.__marches, window.__places, window.__bulles]');
    assert.ok(departs.length > 0 && departs[0] < fin, `le repli a lancé la marche avant scrollend (départs à ${departs.map(Math.round)} ms, fin du défilement à ${Math.round(fin)} ms)`);
    assert.ok(places.length > 1 && new Set(places).size === 1 && places[0].endsWith('false'), `même place au repli et à scrollend, au coin haut de la cible (${places.join(' ; ')})`);
    assert.equal(departs.length, 1, `une seule marche (départs à ${departs.map(Math.round)} ms)`);
    // Au repli la cible est encore loin sous l'écran : la bulle y est remontée dans l'écran. Arrivée, elle revient à côté de Dédale.
    assert.ok(parseFloat(bulles[0]) < -100 && bulles.at(-1) === '0px', `bulle décalée au repli, replacée à scrollend (--bulle-y : ${bulles.join(' ; ')})`);
    assert.deepEqual(await edge.ev(`[Math.abs(Math.round(document.querySelector('.dedale-robot').getBoundingClientRect().top - document.getElementById('aithan').getBoundingClientRect().top)), ...${DANS_LA_FENETRE}]`), [0, true, true]);
});

// Vu sur les vraies pages (tâche 8) : visite reprise pendant que la page charge, le fil est occupé (Three.js), le
// défilement doux demandé par Dédale ne fait son premier pas qu'après le repli de 600 ms. Ici il est retardé de 700 ms.
const DEFILEMENT_DOUX_RETARDE = `(() => {
    const natif = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (o) {
        if (o?.behavior !== 'smooth') return natif.call(this, o);
        setTimeout(() => { window.__doux = performance.now() - window.__t0; natif.call(this, o); }, 700);
    };
})()`;

test('repli de 600 ms sonné avant le premier pas du défilement (fil de la page occupé) : la cible n\'est pas en place, scrollend reste attendu ; à la fin du défilement, Dédale et sa bulle sont replacés pour de bon, dans la fenêtre', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    assert.equal(await pose('#sniper'), 'cote');
    // Cible loin sous l'écran et plus haute que lui : Dédale à son coin haut, bulle bornée par la fenêtre du moment.
    await edge.ev(`Object.assign(document.getElementById('aithan').style, { marginTop: '1500px', minHeight: '1200px' }); ${SONDES}; ${DEFILEMENT_DOUX_RETARDE}`);
    await edge.touche('ArrowRight');
    await edge.attendre('window.__doux', 'défilement doux parti');
    const sousLaBarre = `(() => { const t = document.getElementById('aithan').getBoundingClientRect().top, h = document.querySelector('header').getBoundingClientRect().bottom; return t >= h && t <= h + 24; })()`;
    await edge.attendre(`window.__fin && ${sousLaBarre}`, 'fin du défilement, cible sous la barre');
    assert.equal(await pose('#aithan'), 'cote');
    const [doux, departs] = await edge.ev('[window.__doux, window.__marches]');
    // Sans cela le test ne dit rien : le repli doit avoir sonné avant le défilement doux.
    assert.ok(departs.length > 0 && departs[0] < doux, `le repli a placé Dédale avant le premier pas du défilement (départs à ${departs.map(Math.round)} ms, défilement doux à ${Math.round(doux)} ms)`);
    assert.deepEqual(await edge.ev(`[Math.abs(Math.round(document.querySelector('.dedale-robot').getBoundingClientRect().top - document.getElementById('aithan').getBoundingClientRect().top)), ...${DANS_LA_FENETRE}]`), [0, true, true], 'Dédale au coin haut de la cible, lui et sa bulle dans la fenêtre');
    // scrollend reçu, son écoute est retirée : le défilement du visiteur ne replace rien (6.5).
    assert.equal(await replaceAuDefilement(), 0, 'aucun replacement au défilement du visiteur');
});

test('repli sans défilement possible (cible au-dessus de la bande réservée en haut de page ; cible retenue par le bas de la page) : rien ne défilera, l\'écoute de scrollend est retirée et le défilement du visiteur ne replace rien', { skip: SANS_EDGE }, async () => {
    // Contact à 500 px de haut, bande réservée portée à 120 px : la carte est plus haut que cette bande, la page tout en haut ne peut pas remonter.
    await aEtape('contact.html', 6, 1440);
    await edge.taille(1440, 500);
    await edge.ev(`document.documentElement.style.scrollPaddingTop = '120px'; scrollTo({ top: 0, behavior: 'instant' })`);
    await edge.attendre('scrollY === 0', 'page en haut');
    await edge.ev(`${SONDES}; dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`);
    await passe(700);
    await edge.attendre(`!document.querySelector('.dedale').hasAttribute('data-marche') && document.querySelector('.dedale').dataset.mode !== 'repos'`, 'Dédale placé par le repli');
    assert.deepEqual(await edge.ev(`(() => { const t = document.querySelector('.contact-form-card').getBoundingClientRect().top; return [scrollY, t < parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop), document.documentElement.scrollHeight > innerHeight + 40, window.__fin ?? null]; })()`), [0, true, true, null], 'page en haut, cible au-dessus de la bande réservée, page qui peut défiler, aucun scrollend');
    assert.equal(await replaceAuDefilement(), 0, 'haut de page : aucun replacement au défilement du visiteur');
    // Dernière fiche de Projets : le bas de la page l'arrête avant la barre.
    await aEtape('mesprojets.html', 5);
    assert.equal(await pose('#toutnight'), 'cote');
    await edge.ev(`${SONDES}; dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`);
    await passe(700);
    assert.equal(await pose('#toutnight'), 'cote');
    assert.deepEqual(await edge.ev(`(() => { const t = document.getElementById('toutnight').getBoundingClientRect().top; return [t > parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) + 2, scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 1, window.__fin ?? null]; })()`), [true, true, null], 'cible plus bas que la bande réservée, page au bout, aucun scrollend');
    assert.equal(await replaceAuDefilement(-40), 0, 'bas de page : aucun replacement au défilement du visiteur');
});

test('visite lancée, quittée puis relancée dans le même geste : une seule marche en attente, un seul observateur, coupé quand la visite s\'arrête', { skip: SANS_EDGE }, async () => {
    await neuf();
    await edge.ev(`(() => {
        ${SONDES};
        const clic = t => [...document.querySelectorAll('.dedale-choix > *')].find(b => b.textContent === t).click();
        document.querySelector('.dedale-robot').click(); clic('Visite guidée (1 min)');
        document.querySelector('.dedale-pied').click();
        document.querySelector('.dedale-robot').click(); clic('Visite guidée (1 min)');
    })()`);
    assert.equal(await pose('.profile-card'), 'cote');
    assert.deepEqual(await edge.ev('[window.__marches.length, window.__ro]'), [1, 1], 'une marche, un observateur');
    // La marche de la visite quittée n'attend plus scrollend : le défilement du visiteur ne replace rien.
    assert.equal(await replaceAuDefilement(), 0, 'aucun replacement au défilement du visiteur');
    await edge.clic('.dedale-pied');
    await edge.attendre(auRepos, 'retour au repos');
    assert.equal(await edge.ev('window.__ro'), 0, 'observateur coupé');
});

test('visite quittée, ou étape suivante demandée, pendant le défilement : la marche en attente est abandonnée', { skip: SANS_EDGE }, async () => {
    await neuf();
    const gestes = suite => edge.ev(`(() => {
        window.__marches = []; window.__fin = undefined; window.__t0 = performance.now();
        document.querySelector('.dedale-robot').click();
        [...document.querySelectorAll('.dedale-choix > *')].find(b => b.textContent === 'Visite guidée (1 min)').click();
        document.querySelector(${JSON.stringify(suite)}).click();
    })()`);
    await edge.ev(SONDES);
    await gestes('.dedale-pied');
    // Horizon : le défilement lancé pour l'étape 1 est fini, le repli de 600 ms et une marche de 400 ms seraient passés.
    await passe(1200);
    let e = await etat();
    assert.deepEqual([e.etat, e.mode, e.ouvert, e.cible, e.focus], ['repos', 'repos', false, [], 'Ouvrir le guide']);
    assert.deepEqual(await edge.ev(`[window.__fin > 0, window.__marches.length, window.__ro, document.querySelector('.dedale').hasAttribute('data-dessous'), getComputedStyle(document.querySelector('.dedale-boite')).position]`),
        [true, 0, 0, false, 'fixed'], 'la page a défilé, Dédale n\'a pas bougé du repos');
    // Étape 2 demandée avant la fin du défilement vers l'étape 1 : une seule marche, vers la galaxie.
    await gestes('.dedale-principal');
    await passe(1200);
    assert.equal(await pose('#scene-band', 'bas'), 'bas');
    e = await etat();
    assert.deepEqual([e.compteur, e.cible, e.focus], ['2 / 7', ['scene-band'], 'Suivant']);
    assert.deepEqual(await edge.ev('[window.__marches.length, window.__ro]'), [1, 1]);
});

test('question : goto vers une autre page, ouverte défilée sur la cible, contour 3 s, Dédale au repos', { skip: SANS_EDGE }, async () => {
    await neuf('mesprojets.html');
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Une question précise');
    await edge.clic('.dedale-choix > *', 'Que fait-il en ce moment ?');
    // Hors visite, Dédale ne sort pas par le bord : la trace survit à la navigation.
    await edge.ev(`new MutationObserver(() => { if (document.querySelector('.dedale').hasAttribute('data-sortie')) sessionStorage.setItem('__sortie', '1'); }).observe(document.querySelector('.dedale'), { attributes: true })`);
    // Posée avant les scripts de la page d'arrivée : le contour y est mis dès que Dédale se construit.
    const { identifier } = await edge.page.send('Page.addScriptToEvaluateOnNewDocument', { source: CONTOUR });
    try {
        await edge.apresNavigation(() => edge.clic('.dedale-choix > *', 'Voir le parcours'));
    } finally {
        await edge.page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
    await edge.attendre(parcoursSousLaBarre, 'parcours sous la barre, avec son contour');
    const e = await etat();
    assert.deepEqual([e.etat, e.mode, e.ouvert], ['repos', 'repos', false]);
    assert.deepEqual(await edge.ev(`[sessionStorage.getItem('dedale-goto'), sessionStorage.getItem('__sortie')]`), [null, null], 'clé effacée à la lecture, aucune sortie');
    await contourTenu();
    assert.equal(await edge.ev(`document.getElementById('parcours').classList.contains('dedale-cible')`), false, 'contour retiré après 3 s');
});

test('question : goto sur la page courante, défilement et contour, Dédale au repos', { skip: SANS_EDGE }, async () => {
    await neuf('index.html');
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Une question précise');
    await edge.clic('.dedale-choix > *', 'A-t-il déjà travaillé en entreprise ?');
    await edge.ev(CONTOUR);
    await edge.clic('.dedale-choix > *', 'Voir le parcours');
    await edge.attendre(parcoursSousLaBarre, 'parcours sous la barre, avec son contour');
    const e = await etat();
    assert.deepEqual([e.etat, e.mode, e.ouvert], ['repos', 'repos', false]);
    await contourTenu();
    assert.deepEqual((await etat()).cible, [], 'contour retiré après 3 s');
});

test('mouvement réduit : placement instantané, sans marche ni transition, défilement immédiat', { skip: SANS_EDGE }, async () => {
    await neuf('index.html', 1440, { reduit: true });
    const r = await edge.ev(`(() => {
        document.querySelector('.dedale-robot').click();
        [...document.querySelectorAll('.dedale-choix > *')].find(b => b.textContent === 'Visite guidée (1 min)').click();
        const d = document.querySelector('.dedale');
        return [d.dataset.mode, d.hasAttribute('data-marche'), document.querySelector('.dedale-boite').style.transform, Math.round(document.querySelector('.profile-card').getBoundingClientRect().top)];
    })()`);
    assert.deepEqual(r, ['cote', false, '', 76], 'en place dans le même geste, cible sous la barre (64 + 12 px)');
});

test('mouvement réduit, changement de page : pas de sortie par le bord, la navigation part dans le geste ; sur Projets, Dédale est en place sans marche', { skip: SANS_EDGE }, async () => {
    await aEtape('index.html', 2, 1440, { reduit: true });
    assert.equal(await pose('#parcours'), 'cote');
    await edge.ev(DEPART);
    await edge.apresNavigation(() => edge.touche('Enter'));
    const [delai, sortie] = JSON.parse(await edge.ev(`sessionStorage.getItem('__depart')`));
    assert.ok(!sortie && delai < 150, `navigation partie dans le geste, sans sortie (${delai} ms, sortie demandée : ${sortie})`);
    const e = await etat();
    assert.deepEqual([e.etat, e.compteur, e.cible, e.focus], ['visite', '4 / 7', ['sniper'], 'Suivant']);
    assert.equal(await pose('#sniper'), 'cote');
    assert.deepEqual(await edge.ev(`[document.querySelector('.dedale').hasAttribute('data-marche'), document.querySelector('.dedale-boite').style.transform]`), [false, '']);
});

test('stockage de session bloqué : à l\'étape 3, la bulle dit où est la suite et propose Fermer', { skip: SANS_EDGE }, async () => {
    const BLOQUE = `Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('Données de site bloquées', 'SecurityError'); } });`;
    const { identifier } = await edge.page.send('Page.addScriptToEvaluateOnNewDocument', { source: BLOQUE });
    try {
        await edge.taille(1440);
        await edge.reduit(false);
        await edge.aller(banc.base + 'index.html', { dedale: false });
        await edge.ev('localStorage.clear()');
        await edge.aller(banc.base + 'index.html');
        await edge.clic('.dedale-robot');
        await edge.clic('.dedale-choix > *', 'Visite guidée (1 min)');
        await edge.touche('ArrowRight');
        await edge.touche('ArrowRight');
        assert.deepEqual(await edge.ev(`[document.querySelector('.dedale-texte').textContent, [...document.querySelectorAll('.dedale-choix > *')].map(b => b.textContent)]`),
            [`${V[2]}\nLa suite de la visite est sur la page Projets`, ['Fermer']]);
        assert.deepEqual(await edge.erreurs(), []);
    } finally {
        await edge.page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
});

test('après la visite, au repos : aucune boucle requestAnimationFrame ni setInterval', { skip: SANS_EDGE }, async () => {
    await lancer();
    await pose('.profile-card');
    await edge.clic('.dedale-pied');
    await edge.attendre(auRepos, 'retour au repos après Quitter la visite');
    const e = await etat();
    assert.deepEqual([e.etat, e.ouvert, e.cible, e.visite, e.focus, JSON.parse(e.prefs).dismissed], ['repos', false, [], null, 'Ouvrir le guide', true]);
    await edge.ev('window.__raf = 0, window.__intervalles = 0');
    await edge.pause(1500);
    assert.deepEqual(await edge.ev('[window.__raf, window.__intervalles]'), [0, 0]);
});

// Revue finale du lot 4 (E-07) : → tenue enfoncée, chaque répétition automatique du clavier faisait une étape de plus,
// changement de page compris. Ici un vrai appui puis une répétition (autoRepeat du protocole DevTools, e.repeat vrai
// dans la page), reçus par la page avant la lecture du compteur.
test('→ tenue enfoncée : la répétition automatique ne fait pas avancer la visite, un appui fait une étape', { skip: SANS_EDGE }, async () => {
    await aEtape('index.html', 0);
    await pose('.profile-card');
    await edge.ev(`window.__appuis = []; addEventListener('keydown', e => window.__appuis.push(e.repeat))`);
    assert.equal((await etat()).focus, 'Suivant');
    const base = { code: 'ArrowRight', key: 'ArrowRight', windowsVirtualKeyCode: 39 };
    await edge.page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base });
    await edge.page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, autoRepeat: true });
    await edge.page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    await edge.attendre(`window.__appuis.length === 2`, 'appui et répétition reçus par la page');
    assert.deepEqual(await edge.ev('window.__appuis'), [false, true]);
    const e = await etat();
    assert.deepEqual([e.etat, e.compteur, e.texte, e.focus], ['visite', '2 / 7', V[1], 'Suivant']);
});

// Revue finale du lot 4 (E-06) : valeurs du stockage de session retouchées à la main. Une cible de goto qui n'est pas
// un sélecteur (« <<< », 5) levait hors de init() : rejet sans suite dans la console, et le robot gardait son
// transition:none en ligne pour toute la vie de la page. Une étape écrite en texte donnait « 11 / 7 », un saut hors
// de 0..étape un compteur négatif. Chaque valeur est absorbée comme les autres : Dédale construit normalement.
test('stockage de session retouché à la main (goto vers un faux sélecteur, étape en texte, saut hors bornes) : aucune erreur, Dédale construit normalement', { skip: SANS_EDGE }, async () => {
    const cas = [
        ['dedale-goto', { page: 'accueil', target: '<<<' }, 'repos', ''],
        ['dedale-goto', { page: 'accueil', target: 5 }, 'repos', ''],
        ['dedale-tour', { step: '1', page: 'accueil' }, 'repos', ''],
        ['dedale-tour', { step: 1, page: 'accueil', saut: 50 }, 'visite', '2 / 7'],
        ['dedale-tour', { step: 1, page: 'accueil', saut: -3 }, 'visite', '2 / 7']
    ];
    for (const [cle, valeur, attendu, compteur] of cas) {
        const ou = `${cle} = ${JSON.stringify(valeur)}`;
        await neuf();
        await edge.ev(`sessionStorage.setItem(${JSON.stringify(cle)}, ${JSON.stringify(JSON.stringify(valeur))})`);
        await edge.aller(banc.base + 'index.html');
        // Construit : init() est allé jusqu'au bout (sa dernière ligne rend sa transition au robot).
        await edge.attendre(`document.querySelector('.dedale-robot').style.transition === ''`, `${ou} : init() fini`);
        assert.deepEqual(await edge.erreursNeuves(), [], `${ou} : aucune erreur`);
        const e = await etat();
        assert.deepEqual([e.etat, e.compteur, e.visite, JSON.parse(e.prefs ?? '{}').done ?? false], [attendu, compteur, attendu === 'visite' ? e.visite : null, false], ou);
    }
});
