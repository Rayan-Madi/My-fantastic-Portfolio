import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { monterBanc, ouvrirEdge, ETAT, SANS_EDGE } from './helpers/dedale-banc.mjs';
import { scenario } from '../assets/js/bot/scenario.js';

const V = scenario.visite.map(e => e.texte);
let banc, edge;
// Montés devant le premier test qui tourne, pas dans before (voir dedale-fichiers.test.mjs).
beforeEach(async () => { if (SANS_EDGE) return; banc ??= await monterBanc(); edge ??= await ouvrirEdge(); });
after(async () => { await edge?.fermer(); await banc?.fermer(); });
const etat = () => edge.ev(ETAT);
async function neuf(page = 'index.html', largeur = 1440, { reduit = false } = {}) {
    await edge.taille(largeur);
    await edge.reduit(reduit);
    await edge.souris(1, 1);
    await edge.aller(banc.base + page, { dedale: false });
    await edge.ev('localStorage.clear(), sessionStorage.clear()');
    await edge.aller(banc.base + page);
}
// Visite reprise à l'étape `step` (index 0 à 6) de la page, comme après un changement de page.
async function aEtape(page, step, largeur = 1440) {
    await neuf(page, largeur);
    await edge.ev(`sessionStorage.setItem('dedale-tour', JSON.stringify({ step: ${step}, page: document.body.dataset.page, saut: 0 }))`);
    await edge.aller(banc.base + page);
}
async function lancer(page = 'index.html', largeur = 1440) {
    await neuf(page, largeur);
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Visite guidée (1 min)');
}
// Dédale arrêté pour la cible dans le mode attendu : 'cote' (aligné sur le haut ou le bas de la cible) ou 'bas'.
// Le mode est attendu, pas lu : jusqu'à scrollend, Dédale garde le mode de l'étape d'avant.
const pose = (sel, mode = 'cote') => edge.attendre(`(() => {
    const r = document.querySelector('.dedale');
    if (r.hasAttribute('data-marche') || r.dataset.mode !== ${JSON.stringify(mode)}) return null;
    if (r.dataset.mode === 'bas') return 'bas';
    const b = document.querySelector('.dedale-boite').getBoundingClientRect(), c = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();
    return Math.abs(b.top - c.top) < 2 || Math.abs(b.bottom - c.bottom) < 2 ? 'cote' : null;
})()`, `Dédale arrêté pour ${sel}, mode ${mode}`);
const auRepos = `(() => { const r = document.querySelector('.dedale'); return r.dataset.mode === 'repos' && !r.hasAttribute('data-marche'); })()`;
const parcoursSousLaBarre = `(() => {
    const p = document.getElementById('parcours'), t = p.getBoundingClientRect().top, h = document.querySelector('header').getBoundingClientRect().bottom;
    return p.classList.contains('dedale-cible') && t >= h && t <= h + 24;
})()`;

// Robot et bulle entiers dans la fenêtre, sous la barre.
const DANS_LA_FENETRE = `(() => {
    const h = document.querySelector('header').getBoundingClientRect().bottom;
    return ['.dedale-robot', '.dedale-bulle'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= h && r.bottom <= innerHeight; });
})()`;

test('visite à 1440 px : étape 1 tout de suite, puis marche de 400 ms jusqu\'au coin de la carte profil, bulle dans l\'écran sans cacher la cible', { skip: SANS_EDGE }, async () => {
    await neuf();
    // Durée de la marche, et instants de la fin du défilement et du départ de Dédale.
    await edge.ev(`window.__marche = []; addEventListener('scrollend', () => { window.__fin ??= performance.now(); }); new MutationObserver(() => { const r = document.querySelector('.dedale'); if (r?.hasAttribute('data-marche')) { window.__depart ??= performance.now(); __marche.push(getComputedStyle(r.querySelector('.dedale-boite')).transitionDuration); } }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-marche'] })`);
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Visite guidée (1 min)');
    const e = await etat();
    assert.deepEqual([e.etat, e.compteur, e.texte, e.choix, e.pied, e.cible, e.focus],
        ['visite', '1 / 7', V[0], ['Suivant'], 'Quitter la visite', ['profile-card'], 'Suivant']);
    assert.equal(await pose('.profile-card'), 'cote');
    assert.ok((await edge.ev('window.__marche')).includes('0.4s'), 'marche de 400 ms');
    const [fin, depart, defile] = await edge.ev('[window.__fin ?? null, window.__depart ?? null, scrollY]');
    assert.ok(defile > 0 && fin !== null && Math.abs(depart - fin) < 100, `la marche part à scrollend, pas au repli de 600 ms (défilé de ${defile} px, écart de ${Math.round(depart - fin)} ms)`);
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
    assert.equal(await edge.ev(`Math.round(document.querySelector('.dedale-robot').getBoundingClientRect().top - document.getElementById('parcours').getBoundingClientRect().top)`), 0);
});

test('changement de page : sortie par le bord, entrée sur Projets à l\'étape 4, focus sur Suivant', { skip: SANS_EDGE }, async () => {
    await aEtape('index.html', 2);
    await pose('#parcours');
    // Notée par la page de départ quand elle part (200 ms après le geste) : sortie demandée depuis le côté
    // de la cible, Dédale passé sous le bord droit, sans élargir la page.
    await edge.ev(`addEventListener('pagehide', () => { const r = document.querySelector('.dedale'), h = document.documentElement;
        sessionStorage.setItem('__sortie', JSON.stringify([r.hasAttribute('data-sortie'), r.dataset.mode, r.querySelector('.dedale-boite').getBoundingClientRect().left >= innerWidth, h.scrollWidth <= h.clientWidth])); })`);
    // Posée avant les scripts de la page d'arrivée : où est Dédale dès qu'il est construit.
    const ENTREE = `new MutationObserver((_, o) => { const b = document.querySelector('.dedale-boite'); if (!b) return; o.disconnect(); window.__entree = [b.getBoundingClientRect().left >= innerWidth, document.querySelector('.dedale').hasAttribute('data-marche')]; }).observe(document, { subtree: true, childList: true });`;
    const { identifier } = await edge.page.send('Page.addScriptToEvaluateOnNewDocument', { source: ENTREE });
    try {
        await edge.apresNavigation(() => edge.touche('Enter'));
    } finally {
        await edge.page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
    assert.deepEqual(JSON.parse(await edge.ev(`sessionStorage.getItem('__sortie')`)), [true, 'cote', true, true], 'sortie par le bord, sans défilement horizontal');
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
});

test('fenêtre redimensionnée pendant la démo (Dédale effacé, mesures nulles) : replacé à la fermeture de la lightbox', { skip: SANS_EDGE }, async () => {
    // 1300 px : la marge ne suffit plus, Dédale passe en bas. 600 px de haut : la bulle ne tient plus sous la cible.
    for (const [largeur, hauteur, mode, dessous] of [[1300, 700, 'bas', false], [1440, 600, 'cote', false], [1440, 860, 'cote', true]]) {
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

test('fenêtre réduite en hauteur pendant une étape : la bulle ne tient plus sous la cible, Dédale passe à son coin haut', { skip: SANS_EDGE }, async () => {
    await aEtape('mesprojets.html', 3);
    assert.equal(await pose('#sniper'), 'cote');
    assert.deepEqual(await edge.ev(`[document.querySelector('.dedale').hasAttribute('data-dessous'), ...${DANS_LA_FENETRE}]`), [true, true, true]);
    await edge.ev(`window.__resize = 0; addEventListener('resize', () => window.__resize++)`);
    await edge.taille(1440, 600);
    await edge.attendre(`window.__resize > 0 && innerHeight === 600`, 'fenêtre redimensionnée');
    assert.equal(await pose('#sniper'), 'cote');
    assert.deepEqual(await edge.ev(`[document.querySelector('.dedale').hasAttribute('data-dessous'), ...${DANS_LA_FENETRE}]`), [false, true, true]);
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
    await edge.touche('Escape');
    await edge.attendre(`!document.getElementById('video-lightbox').open && !document.querySelector('.dedale').hasAttribute('data-efface')`, 'lightbox fermée, Dédale réaffiché');
    // Démo lancée par la page, pas par Dédale : le focus reste au bouton de la page (100 ms laissés à un vol de focus).
    await edge.pause(100);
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
    await edge.clic('.dedale-choix > *', 'Télécharger le CV (+1 XP)');
    await edge.attendre(`document.querySelector('.dedale-xp')?.textContent === '+1 XP'`, '« +1 XP » affiché');
    assert.equal(await edge.ev(`document.querySelector('.dedale-xp').getAttribute('aria-hidden')`), 'true');
    assert.equal((await etat()).compteur, '7 / 7');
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
    await edge.ev(`dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`);
    const e = await etat();
    assert.deepEqual([e.etat, e.compteur, e.cible, e.focus], ['visite', '4 / 7', ['sniper'], 'Suivant']);
    assert.equal(await pose('#sniper'), 'cote');
});

test('question : goto vers une autre page, ouverte défilée sur la cible, contour 3 s, Dédale au repos', { skip: SANS_EDGE }, async () => {
    await neuf('mesprojets.html');
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Une question précise');
    await edge.clic('.dedale-choix > *', 'Que fait-il en ce moment ?');
    // Hors visite, Dédale ne sort pas par le bord : la trace survit à la navigation.
    await edge.ev(`new MutationObserver(() => { if (document.querySelector('.dedale').hasAttribute('data-sortie')) sessionStorage.setItem('__sortie', '1'); }).observe(document.querySelector('.dedale'), { attributes: true })`);
    await edge.apresNavigation(() => edge.clic('.dedale-choix > *', 'Voir le parcours'));
    await edge.attendre(parcoursSousLaBarre, 'parcours sous la barre, avec son contour');
    const e = await etat();
    assert.deepEqual([e.etat, e.mode, e.ouvert], ['repos', 'repos', false]);
    assert.deepEqual(await edge.ev(`[sessionStorage.getItem('dedale-goto'), sessionStorage.getItem('__sortie')]`), [null, null], 'clé effacée à la lecture, aucune sortie');
    await edge.pause(3300);
    assert.equal(await edge.ev(`document.getElementById('parcours').classList.contains('dedale-cible')`), false, 'contour retiré après 3 s');
});

test('question : goto sur la page courante, défilement et contour, Dédale au repos', { skip: SANS_EDGE }, async () => {
    await neuf('index.html');
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Une question précise');
    await edge.clic('.dedale-choix > *', 'A-t-il déjà travaillé en entreprise ?');
    await edge.clic('.dedale-choix > *', 'Voir le parcours');
    await edge.attendre(parcoursSousLaBarre, 'parcours sous la barre, avec son contour');
    const e = await etat();
    assert.deepEqual([e.etat, e.mode, e.ouvert], ['repos', 'repos', false]);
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
