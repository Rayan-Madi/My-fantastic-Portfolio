import { test, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createSiteServer } from '../tools/serve.mjs';
import { ouvrirEdge, SANS_EDGE } from './helpers/dedale-banc.mjs';
import { rgb, rgba, composer, contraste } from './helpers/couleurs.mjs';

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
// Le même site sans le Cache-Control: no-store que tools/serve.mjs pose sur chaque réponse : avec lui, Edge ne garde pas
// la page dans le cache d'historique (raison relevée : MainResourceHasCacheControlNoStore) et un retour la recharge.
async function servirAvecCache() {
    const traiter = createSiteServer().listeners('request')[0];
    const serveur = createServer((req, res) => {
        const ecrire = res.writeHead;
        res.writeHead = function (code, ...reste) {
            const tetes = reste.at(-1);
            if (tetes && typeof tetes === 'object') for (const k of Object.keys(tetes)) if (k.toLowerCase() === 'cache-control') delete tetes[k];
            return ecrire.call(this, code, ...reste);
        };
        return traiter(req, res);
    });
    await new Promise(r => serveur.listen(0, '127.0.0.1', r));
    return { base: `http://127.0.0.1:${serveur.address().port}/`, fermer: () => new Promise(r => { serveur.closeAllConnections(); serveur.close(r); }) };
}
let site, siteUiLent, siteCache, edge, sonde;
// Montés devant le premier test qui tourne, pas dans before (voir dedale-fichiers.test.mjs).
beforeEach(async () => {
    if (SANS_EDGE) return;
    site ??= await servirSite();
    edge ??= await ouvrirEdge();
    sonde ??= await edge.page.send('Page.addScriptToEvaluateOnNewDocument', { source: SONDE_VT });
});
// Le serveur est arrêté même si la fermeture d'Edge échoue : resté à l'écoute, il gardait le processus du test en vie
// sans fin (vu sous charge : le listage des processus d'Edge sans réponse après 10 s, la suite jamais finie).
after(async () => { try { await edge?.fermer(); } finally { await site?.fermer(); await siteUiLent?.fermer(); await siteCache?.fermer(); } });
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

// État « Envoyé » du formulaire (7.3), sur le vrai site. Formspree n'est jamais joint : sa requête est arrêtée par le
// protocole DevTools (Fetch.requestPaused) avant de partir et reçoit une réponse fabriquée ici.
const BOUTON = `document.querySelector('.submit-btn')`;
let formspreeArrete;
async function formulaire(largeur) {
    formspreeArrete ??= await edge.page.send('Fetch.enable', { patterns: [{ urlPattern: '*formspree*' }] });
    await depuis('contact.html', { largeur });
    // Champs remplis, bouton au milieu de la fenêtre, appels à fetch comptés dans la page.
    await edge.ev(`(() => {
        for (const [i, v] of [['name', 'Essai'], ['email', 'essai@exemple.com'], ['message', 'Essai du banc, jamais envoyé.']]) document.getElementById(i).value = v;
        ${BOUTON}.scrollIntoView({ block: 'center', behavior: 'instant' });
        const f = window.fetch;
        window.__requetes = 0;
        window.fetch = (...a) => { window.__requetes++; return f(...a); };
    })()`);
}
const repondre = p => edge.page.send('Fetch.fulfillRequest', {
    requestId: p.requestId, responseCode: 200,
    responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Content-Type', value: 'application/json' }],
    body: Buffer.from('{"ok":true}').toString('base64')
});
// [où est le focus, contour du focus clavier sur le bouton, libellé], lus deux images plus tard : Edge retire le focus
// d'un bouton désactivé au rendu suivant, pas dans la tâche qui le désactive (mesuré : 24 à 63 ms après l'envoi).
const FOCUS = `new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => {
    const a = document.activeElement, b = ${BOUTON};
    r([a === b ? 'bouton' : a.id || a.tagName, b.matches(':focus-visible'), b.querySelector('span').textContent]);
})))`;

// Revue de la tâche 11 : le bouton, désactivé le temps de l'envoi, perdait le focus et ne le retrouvait pas ; un
// visiteur au clavier se retrouvait sur <body>, sans contour, pendant « Envoi… », pendant « Envoyé » et après.
for (const clavier of [false, true]) {
    test(`site, formulaire : ${clavier ? 'Tab jusqu\'au bouton puis Entrée' : 'clic sur le bouton'}, le focus reste sur le bouton pendant l'envoi, pendant « Envoyé » et après ; le même geste refait pendant l'envoi ne renvoie rien`, { skip: SANS_EDGE }, async () => {
        await formulaire(1440);
        const geste = async () => { if (clavier) await edge.touche('Enter'); else await edge.clic('.submit-btn'); };
        if (clavier) { await edge.ev(`document.getElementById('message').focus()`); await edge.touche('Tab'); }
        const arretee = edge.page.once('Fetch.requestPaused');
        await geste();
        const requete = await arretee;
        assert.deepEqual(await edge.ev(FOCUS), ['bouton', clavier, 'Envoi…'], 'pendant l\'envoi');
        await geste();
        assert.deepEqual(await edge.ev(`[window.__requetes, ${BOUTON}.getAttribute('aria-disabled')]`), [1, 'true'], 'un seul envoi, bouton dit inactif');
        await repondre(requete);
        await edge.attendre(`${BOUTON}.classList.contains('ok')`, 'état « Envoyé »');
        assert.deepEqual(await edge.ev(FOCUS), ['bouton', clavier, 'Envoyé'], 'pendant « Envoyé »');
        await edge.attendre(`!${BOUTON}.classList.contains('ok')`, 'retour à « Envoyer »');
        assert.deepEqual(await edge.ev(FOCUS), ['bouton', clavier, 'Envoyer'], 'après');
        assert.deepEqual(await edge.ev(`[window.__requetes, ${BOUTON}.getAttribute('aria-disabled'), ${BOUTON}.disabled]`), [1, null, false]);
    });
}

// Revue finale du lot 4 : quand l'envoi échoue, le message donne l'adresse directe, seule issue du visiteur. Le lien
// prenait le bleu du navigateur, rgb(0, 0, 238), à 1,91:1 sur la carte sombre. Mesuré ici sur le vrai site, la requête
// vers Formspree arrêtée avant le réseau puis abandonnée : couleur calculée du lien, celle du message, soulignement, et
// contraste sur la carte (son fond en verre posé sur celui de la page), sans arrondi.
const ECHEC = `(() => {
    const s = document.getElementById('form-status'), a = s.querySelector('a');
    if (!s.classList.contains('err') || !a) return null;
    const c = e => getComputedStyle(e);
    return { texte: s.textContent, lien: c(a).color, message: c(s).color, souligne: c(a).textDecorationLine, carte: c(document.querySelector('.contact-form-card')).backgroundColor, page: c(document.body).backgroundColor, corps: parseFloat(c(a).fontSize) };
})()`;
for (const largeur of [1440, 375]) {
    test(`site à ${largeur} px, formulaire : envoi en échec, l'adresse de repli se lit (couleur du message, soulignée, 4,5:1 au moins sur la carte)`, { skip: SANS_EDGE }, async () => {
        await formulaire(largeur);
        const arretee = edge.page.once('Fetch.requestPaused');
        await edge.clic('.submit-btn');
        await edge.page.send('Fetch.failRequest', { requestId: (await arretee).requestId, errorReason: 'Failed' });
        const e = await edge.attendre(ECHEC, 'message d\'échec');
        // Le navigateur consigne l'échec de la requête dans la console : attendu ici, hors du relevé d'erreurs du banc.
        await edge.erreursNeuves();
        assert.equal(e.texte, 'L\'envoi a échoué. Écrivez-moi directement à madirayan75015@gmail.com.');
        assert.deepEqual([e.lien, e.souligne], [e.message, 'underline'], 'lien de la couleur du message, souligné');
        const r = contraste(rgb(e.lien), composer(rgba(e.carte), rgb(e.page)));
        assert.ok(r >= 4.5, `adresse de repli à ${r.toFixed(2)}:1 (${e.lien}, ${e.corps} px, sur ${e.carte} posé sur ${e.page})`);
    });
}

// Zone de clic (base motion design, section 0 : 44 × 44 px au moins, plus grande que l'élément visible si besoin).
// Le bouton garde la hauteur des .btn du site ; sa zone est sondée de haut en bas, pointeur ailleurs, puis éprouvée
// par un vrai clic 2 px au-dessus de son bord (le clic est retenu : rien n'est envoyé).
const ZONE = `(() => {
    const b = ${BOUTON}, r = b.getBoundingClientRect(), x = r.left + r.width / 2;
    let haut = null, bas = null;
    for (let y = r.top - 12; y <= r.bottom + 12; y += .25) if (b.contains(document.elementFromPoint(x, y))) { haut ??= y; bas = y; }
    return { hauteurs: [...new Set([...document.querySelectorAll('.btn')].map(e => e.getBoundingClientRect().height))], largeur: r.width, zone: bas - haut + .25, x, auDessus: r.top - 2 };
})()`;
for (const largeur of [1440, 375]) {
    test(`site à ${largeur} px, formulaire : le bouton d'envoi se clique sur 44 px de haut au moins, à la taille visible des autres boutons`, { skip: SANS_EDGE }, async () => {
        await formulaire(largeur);
        const { hauteurs, largeur: l, zone, x, auDessus } = await edge.ev(ZONE);
        assert.equal(hauteurs.length, 1, `une seule hauteur de bouton sur la page : ${hauteurs}`);
        assert.ok(zone >= 44 && l >= 44, `zone de clic de ${l} × ${zone} px (bouton visible : ${hauteurs[0]} px de haut)`);
        await edge.ev(`(() => { window.__clics = 0; ${BOUTON}.addEventListener('click', e => { e.preventDefault(); window.__clics++; }); })()`);
        for (const type of ['mousePressed', 'mouseReleased']) await edge.page.send('Input.dispatchMouseEvent', { type, x, y: auDessus, button: 'left', clickCount: 1 });
        assert.deepEqual(await edge.ev(`[window.__clics, window.__requetes]`), [1, 0], 'clic 2 px au-dessus du bord : reçu par le bouton');
    });
}

// Revue finale du lot 4 (C5) : à la sortie, l'aperçu n'était que retiré de la page ; son téléchargement continuait
// quelques secondes (mesuré à 60 Ko/s : 168 Ko reçus après la sortie). L'élément retiré est gardé ici par une sonde :
// arrêté, sans source, son chargement remis à zéro (networkState NETWORK_EMPTY : plus aucune requête en cours).
const GARDE_APERCU = `(() => { window.__apercus = []; new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => n.matches?.('video.project-preview') && window.__apercus.push(n)))).observe(document.body, { subtree: true, childList: true }); })()`;
test('site : sortie du survol, l\'aperçu retiré est arrêté et son téléchargement coupé', { skip: SANS_EDGE }, async t => {
    await depuis('index.html', { vignette: 'battle' });
    if (!(await edge.ev(SURVOL_FIN))) return t.skip('survol fin non émulé par Edge sans interface');
    await edge.ev(GARDE_APERCU);
    await survoler('battle');
    await edge.attendre(`!!${APERCU} && !${APERCU}.paused && ${APERCU}.networkState !== HTMLMediaElement.NETWORK_EMPTY`, 'aperçu en lecture, chargé par le réseau');
    await edge.souris(1, 1);
    await edge.attendre(`!document.querySelector('video.project-preview')`, 'aperçu retiré');
    assert.deepEqual(await edge.ev(`(() => { const v = window.__apercus[0]; return [window.__apercus.length, v.isConnected, v.paused, v.getAttribute('src'), v.networkState === HTMLMediaElement.NETWORK_EMPTY, v.readyState]; })()`),
        [1, false, true, null, true, 0]);
});

// Revue finale du lot 4 (E-08) : vignette survolée puis cliquée, retour par le bouton Précédent : la page revenue du
// cache d'historique gardait l'aperçu sur la vignette, en lecture, jusqu'au prochain mouvement du pointeur. Vrai retour
// (pageshow persisted, site servi sans no-store), pointeur laissé sur la vignette.
test('site : vignette survolée puis cliquée, retour par Précédent depuis le cache d\'historique, plus d\'aperçu sur la vignette', { skip: SANS_EDGE }, async t => {
    siteCache ??= await servirAvecCache();
    await depuis('index.html', { vignette: 'battle', base: siteCache.base });
    if (!(await edge.ev(SURVOL_FIN))) return t.skip('survol fin non émulé par Edge sans interface');
    await survoler('battle');
    await edge.attendre(`!!${APERCU} && !${APERCU}.paused`, 'aperçu en lecture');
    await edge.ev(`window.__ancienne = true; addEventListener('pageshow', e => { window.__retour = e.persisted; })`);
    await edge.apresNavigation(() => edge.clic('.project-card[data-project="battle"]'));
    await edge.ev('setTimeout(() => history.back(), 0)');
    await edge.attendre(`document.body.dataset.page === 'accueil' && document.readyState === 'complete'`, 'retour sur l\'accueil');
    assert.deepEqual(await edge.ev('[window.__ancienne ?? null, window.__retour ?? null]'), [true, true], 'page rendue par le cache d\'historique (pageshow persisted)');
    assert.equal(await edge.ev(`document.querySelectorAll('video.project-preview').length`), 0);
});

// Revue finale du lot 4 (C4) : le bouton d'envoi changeait de largeur avec son libellé (106,5 px au repos, 102,4 pendant
// « Envoi… », 101,9 pendant « Envoyé ») : son bord droit bougeait à l'envoi, à « Envoyé », puis au retour d'« Envoyer ».
// Il garde sa largeur de repos d'un bout à l'autre ; au repos, rien ne change.
const BORDS = `(() => { const r = ${BOUTON}.getBoundingClientRect(); return { libelle: ${BOUTON}.querySelector('span').textContent, gauche: r.left, droite: r.right, largeur: r.width, minimum: getComputedStyle(${BOUTON}.querySelector('span')).minWidth }; })()`;
for (const largeur of [1440, 375]) {
    test(`site à ${largeur} px, formulaire : le bouton garde sa largeur de repos pendant « Envoi… » et « Envoyé », son bord droit ne bouge pas`, { skip: SANS_EDGE }, async () => {
        await formulaire(largeur);
        const repos = await edge.ev(BORDS);
        assert.equal(repos.libelle, 'Envoyer');
        const arretee = edge.page.once('Fetch.requestPaused');
        await edge.clic('.submit-btn');
        const requete = await arretee;
        const envoi = await edge.ev(BORDS);
        await repondre(requete);
        await edge.attendre(`${BOUTON}.classList.contains('ok')`, 'état « Envoyé »');
        const envoye = await edge.ev(BORDS);
        await edge.attendre(`!${BOUTON}.classList.contains('ok')`, 'retour à « Envoyer »');
        const apres = await edge.ev(BORDS);
        assert.deepEqual([envoi.libelle, envoye.libelle, apres.libelle], ['Envoi…', 'Envoyé', 'Envoyer']);
        for (const [quand, e] of [['Envoi…', envoi], ['Envoyé', envoye], ['après', apres]]) {
            assert.deepEqual([e.gauche, e.droite, e.largeur], [repos.gauche, repos.droite, repos.largeur], `${quand} : ${e.largeur} px pour ${repos.largeur} au repos`);
        }
        assert.deepEqual([repos.minimum, apres.minimum], ['auto', 'auto'], 'au repos, aucune largeur minimale posée sur le libellé');
    });
}
