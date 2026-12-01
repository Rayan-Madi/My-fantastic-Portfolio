import { test, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { servirSite, ouvrirEdge, ETAT, RECOUVREMENTS, SANS_EDGE } from './helpers/dedale-banc.mjs';

let site, edge;
// Montés devant le premier test qui tourne, pas dans before (voir dedale-fichiers.test.mjs).
beforeEach(async () => { if (SANS_EDGE) return; site ??= await servirSite(); edge ??= await ouvrirEdge(); });
after(async () => { await edge?.fermer(); await site?.fermer(); });
// Aucune erreur de page pendant un test, d'une page à l'autre.
afterEach(async () => { if (edge) assert.deepEqual(await edge.erreursNeuves(), [], 'erreurs de la page'); });
const etat = () => edge.ev(ETAT);
const PAGES = ['index.html', 'mesprojets.html', 'contact.html'];
async function neuf(page, largeur = 1440, hauteur) {
    await edge.taille(largeur, hauteur);
    await edge.reduit(false);
    await edge.souris(1, 1);
    await edge.aller(site.base + page, { dedale: false });
    await edge.ev('localStorage.clear(), sessionStorage.clear()');
    await edge.aller(site.base + page);
}

// Relevé technique de la galaxie (#hud-r, « TRIS … CALLS … / 60 FPS ») : texte fixe, bord droit sur la gouttière, écrit
// par la scène à chaque image. « sans » : retiré par la feuille (820 px et moins) ou jamais écrit (sans WebGL, canevas retiré).
const HUD = `(() => {
    const h = document.getElementById('hud-r');
    if (getComputedStyle(h).display === 'none' || getComputedStyle(document.getElementById('scene')).display === 'none') return 'sans';
    return h.textContent.trim() ? 'écrit' : null;
})()`;
// Le relevé amené à la hauteur de Dédale, si le défilement le permet : dit s'il y est (même bande horizontale).
const HUD_DEVANT_DEDALE = `(() => {
    const h = () => document.getElementById('hud-r').getBoundingClientRect(), r = () => document.querySelector('.dedale-robot').getBoundingClientRect();
    scrollBy({ top: h().top - r().top, behavior: 'instant' });
    return h().top < r().bottom && h().bottom > r().top;
})()`;

// Les quatre largeurs du plan à la hauteur du banc (900 px, 812 sous 768), puis des fenêtres de portable : à 900 px de
// haut, le relevé de la galaxie reste au-dessus de Dédale, à 800 px il est à sa hauteur dès le premier écran (1440 × 800 :
// robot de 624 à 688 px, relevé de 631 à 663 px), à 730 px après 3 px de défilement.
for (const [largeur, hauteur] of [[375], [768], [1024], [1440], [1440, 800], [1366, 768], [1536, 730]]) {
    test(`site à ${largeur}${hauteur ? ` × ${hauteur}` : ''} px : Dédale au repos ne recouvre aucun texte, sans défilement horizontal ni erreur`, { skip: SANS_EDGE }, async () => {
        for (const page of PAGES) {
            await neuf(page, largeur, hauteur);
            const accueil = page === 'index.html', ou = `${page}, ${largeur} px`;
            let hud = 'sans';
            if (accueil) {
                // La scène ne dessine, et n'écrit son relevé, que bandeau à l'écran.
                await edge.ev(`document.getElementById('scene-band').scrollIntoView({ behavior: 'instant' })`);
                hud = await edge.attendre(HUD, 'relevé de la galaxie écrit, ou galaxie sans relevé');
            }
            const { h, vh } = await edge.ev('({ h: document.documentElement.scrollHeight, vh: innerHeight })');
            for (let y = 0; y < h; y += Math.round(vh / 2)) {
                await edge.ev(`scrollTo({ top: ${y}, behavior: 'instant' })`);
                assert.deepEqual(await edge.ev(RECOUVREMENTS), [], `${ou}, à ${y} px`);
            }
            if (hud === 'écrit') {
                const devant = await edge.ev(HUD_DEVANT_DEDALE);
                // Fenêtres de portable : le relevé passe bien à la hauteur de Dédale, le contrôle n'est pas vide.
                if (hauteur) assert.ok(devant, `${ou} : relevé de la galaxie jamais à la hauteur de Dédale`);
                assert.deepEqual(await edge.ev(RECOUVREMENTS), [], `${ou}, relevé de la galaxie à la hauteur de Dédale`);
            }
            assert.ok(await edge.ev('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), `${page} : défilement horizontal`);
            assert.deepEqual(await edge.erreurs(), [], page);
        }
    });
}

test('site : visite complète au clavier sur les trois pages, démo fermée par Échap, → dans le formulaire', { skip: SANS_EDGE }, async () => {
    await neuf('index.html');
    const galaxie = await edge.ev(`getComputedStyle(document.getElementById('scene')).display !== 'none'`);
    const total = galaxie ? 7 : 6;
    let n = 0;
    const etape = async cible => {
        n++;
        const e = await etat();
        assert.deepEqual([e.etat, e.compteur, e.cible], ['visite', `${n} / ${total}`, [cible]], cible);
    };
    await edge.ev(`document.querySelector('.dedale-robot').focus()`);
    await edge.touche('Enter');                                   // menu
    await edge.touche('Enter');                                   // « Visite guidée (1 min) »
    await etape('profile-card');
    if (galaxie) { await edge.touche('ArrowRight'); await etape('scene-band'); }
    await edge.touche('ArrowRight');
    await etape('parcours');
    await edge.apresNavigation(() => edge.touche('Enter'));       // « Voir ses projets → »
    await etape('sniper');
    assert.equal((await etat()).focus, 'Suivant');
    await edge.touche('Tab', { shift: true });
    assert.equal((await etat()).focus, 'Voir la démo');
    await edge.touche('Enter');
    await edge.attendre(`document.getElementById('video-lightbox').open`, 'lightbox ouverte');
    await edge.touche('Escape');
    await edge.attendre(`!document.getElementById('video-lightbox').open && document.activeElement.textContent === 'Suivant'`, 'focus rendu à Suivant');
    await edge.touche('ArrowRight');
    await etape('aithan');
    await edge.touche('ArrowRight');
    await etape('toutnight');
    await edge.apresNavigation(() => edge.touche('Enter'));       // « Suivant → »
    await etape('contact-form-card');
    await edge.ev(`(() => { const t = document.getElementById('message'); t.focus(); t.value = 'abc'; t.setSelectionRange(0, 0); })()`);
    await edge.touche('ArrowRight');
    assert.equal(await edge.ev(`document.getElementById('message').selectionStart`), 1, 'le curseur bouge');
    assert.equal((await etat()).compteur, `${total} / ${total}`, 'la visite n\'avance pas');
    await edge.ev(`document.querySelector('.dedale-principal').focus()`);
    await edge.touche('Enter');                                   // « Terminer »
    let e = await etat();
    assert.deepEqual([e.etat, e.texte], ['fin', 'Quête accomplie !']);
    await edge.touche('Enter');                                   // « Fermer »
    e = await etat();
    assert.deepEqual([e.etat, e.m, e.focus], ['repos', '?', 'Ouvrir le guide']);
    assert.deepEqual(await edge.erreurs(), []);
});

test('site : rechargement en pleine visite, puis Précédent qui arrête la visite', { skip: SANS_EDGE }, async () => {
    await neuf('index.html');
    await edge.ev(`sessionStorage.setItem('dedale-tour', JSON.stringify({ step: 2, page: 'accueil', saut: 0 }))`);
    await edge.aller(site.base + 'index.html');
    assert.deepEqual((await etat()).cible, ['parcours'], 'reprise au rechargement');
    // Edge garde la page dans le cache d'historique malgré no-store (pageshow, sans load) ;
    // une page rechargée est admise aussi : dans les deux cas, Dédale a relu l'état.
    await edge.ev(`window.__ancienne = true; addEventListener('pageshow', e => { window.__retour = e.persisted; })`);
    await edge.apresNavigation(() => edge.touche('Enter'));
    assert.deepEqual((await etat()).cible, ['sniper']);
    // Différé : l'évaluation rend la main avant que la page ne parte.
    await edge.ev('setTimeout(() => history.back(), 0)');
    await edge.attendre(`document.body.dataset.page === 'accueil' && (window.__ancienne ? window.__retour === true : document.readyState === 'complete' && !!document.querySelector('.dedale-robot'))`, 'retour sur l\'accueil');
    const e = await etat();
    assert.deepEqual([e.etat, e.visite, e.efface], ['repos', null, false]);
    assert.equal(await edge.ev(`getComputedStyle(document.querySelector('.dedale-robot')).visibility`), 'visible');
});

// Dédale arrêté à une étape, la page arrêtée elle aussi (cible sous la barre, ou page au bout de son défilement) :
// robot et bulle entiers dans la fenêtre sous la barre, textes de la cible que la bulle recouvre. null tant qu'il bouge.
const POSE = `(() => {
    const r = document.querySelector('.dedale'), c = document.querySelector('.dedale-cible');
    if (!c || r.dataset.etat !== 'visite' || r.dataset.mode === 'repos' || r.hasAttribute('data-marche') || r.querySelector('.dedale-boite').getAnimations().length) return null;
    const h = document.querySelector('header').getBoundingClientRect().bottom, t = c.getBoundingClientRect().top;
    if (!(t >= h && t <= h + 24) && scrollY + innerHeight < document.documentElement.scrollHeight - 2) return null;
    const u = r.querySelector('.dedale-bulle').getBoundingClientRect(), dans = x => x.width > 0 && x.left >= 0 && x.right <= innerWidth && x.top >= h && x.bottom <= innerHeight;
    const texte = [], w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
        const n = w.currentNode, g = document.createRange();
        if (!n.textContent.trim()) continue;
        g.selectNodeContents(n);
        if ([...g.getClientRects()].some(x => x.width && x.left < u.right && x.right > u.left && x.top < u.bottom && x.bottom > u.top)) texte.push(n.textContent.trim().slice(0, 40));
    }
    return { cible: c.id || c.classList[0], mode: r.dataset.mode, robot: dans(r.querySelector('.dedale-robot').getBoundingClientRect()), bulle: dans(u), texte };
})()`;

// 1536 × 730 : la fenêtre d'un portable courant. Les fiches y tiennent, pas la bulle sous elles : au coin haut, la bulle
// recouvrait le titre et le texte de la fiche (étapes 4 et 6). Reprise au rechargement : la page charge encore quand
// Dédale demande le défilement ; quand le repli de 600 ms sonnait avant son premier pas, la bulle restait hors de
// l'écran (une ou deux reprises sur quarante : le témoin sûr de ce cas est dans dedale-visite.test.mjs).
test('site à 1536 × 730 : visite reprise à chaque étape, Dédale et sa bulle dans la fenêtre sous la barre, la bulle ne recouvre aucun texte de la cible', { skip: SANS_EDGE }, async () => {
    const etapes = [['index.html', 'accueil', 0], ['index.html', 'accueil', 1], ['index.html', 'accueil', 2], ['mesprojets.html', 'projets', 3], ['mesprojets.html', 'projets', 4], ['mesprojets.html', 'projets', 5], ['contact.html', 'contact', 6]];
    const cibles = [];
    for (const [fichier, page, step] of etapes) {
        await edge.taille(1536, 730);
        await edge.aller(site.base + fichier, { dedale: false });
        await edge.ev(`localStorage.clear(), sessionStorage.clear(), sessionStorage.setItem('dedale-tour', JSON.stringify({ step: ${step}, page: '${page}', saut: 0 }))`);
        await edge.aller(site.base + fichier);
        // Attente bornée de la bonne place ; si elle ne vient pas, la mesure du moment dit pourquoi.
        const bon = `(() => { const p = ${POSE}; return p && p.robot && p.bulle && !p.texte.length && p; })()`;
        const vu = await edge.attendre(bon, 'Dédale en place').catch(() => edge.ev(POSE));
        assert.deepEqual({ robot: vu?.robot, bulle: vu?.bulle, texte: vu?.texte }, { robot: true, bulle: true, texte: [] }, `étape ${step + 1} (${fichier}) : ${JSON.stringify(vu)}`);
        cibles.push(`${vu.cible} ${vu.mode}`);
    }
    // À côté de chaque cible (marge de 162 px), sauf la galaxie, pleine largeur ; sans WebGL elle est sautée, le parcours la remplace.
    const galaxie = cibles[1] !== cibles[2];
    assert.deepEqual(cibles, ['profile-card cote', galaxie ? 'scene-band bas' : 'parcours cote', 'parcours cote', 'sniper cote', 'aithan cote', 'toutnight cote', 'contact-form-card cote']);
});

// #aithan et #toutnight portent .reveal : 9 px plus bas tant qu'elles ne sont pas apparues, puis une remontée de
// 500 ms. Le défilement de Dédale, mesuré avec ce décalage ou en pleine remontée, les laissait jusqu'à 9 px trop
// haut : le haut du contour passait sous la barre. Écart entre le haut de la cible arrêtée et la place réservée
// (scroll-padding-top) : arrêtée, c'est le défilement de l'étape fini (scrollend relevé dès avant les scripts de
// la page, la reprise défile pendant le chargement), la fiche apparue, plus aucune transition sur elle.
const ARRET = `(() => {
    const c = document.querySelector('.dedale-cible');
    if (!c || !window.__fin || c.matches('.reveal:not(.in)') || c.getAnimations().length) return null;
    return { cible: c.id, ecart: Math.round((c.getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) * 10) / 10 };
})()`;
async function arrets(largeur, hauteur, step, cibles) {
    const { identifier } = await edge.page.send('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('scrollend', () => { window.__fin = true; });` });
    try {
        await edge.taille(largeur, hauteur);
        await edge.reduit(false);
        await edge.aller(site.base + 'mesprojets.html', { dedale: false });
        await edge.ev(`localStorage.clear(), sessionStorage.clear(), sessionStorage.setItem('dedale-tour', JSON.stringify({ step: ${step}, page: 'projets', saut: 0 }))`);
        await edge.aller(site.base + 'mesprojets.html');
        const vues = [];
        for (const cible of cibles) {
            if (vues.length) {
                await edge.ev('window.__fin = false');
                await edge.touche('ArrowRight');
            }
            vues.push(await edge.attendre(`(() => { const a = ${ARRET}; return a && a.cible === '${cible}' && a; })()`, `#${cible} arrêtée`));
        }
        assert.deepEqual(vues.map(v => [v.cible, Math.abs(v.ecart) <= 2]), cibles.map(c => [c, true]), JSON.stringify(vues));
    } finally {
        await edge.page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
}

// #sniper ne porte pas .reveal : il dit où la place réservée se trouve. Les deux fiches suivantes sont hors de l'écran.
for (const [largeur, hauteur] of [[375, 812], [1440, 600]]) {
    test(`site à ${largeur} × ${hauteur} : étapes 4, 5 et 6 au clavier, chaque fiche s'arrête à la place réservée sous la barre, à 2 px près`, { skip: SANS_EDGE }, () => arrets(largeur, hauteur, 3, ['sniper', 'aithan', 'toutnight']));
}

// À 1440 × 900, #aithan est à l'écran dès le chargement : elle apparaît (remontée lancée) au moment où Dédale la vise.
test('site à 1440 × 900 : visite reprise à l\'étape 5, la fiche en train d\'apparaître s\'arrête à la place réservée, à 2 px près', { skip: SANS_EDGE }, () => arrets(1440, 900, 4, ['aithan']));

test('site : Masquer le guide, rechargement, retour par la languette', { skip: SANS_EDGE }, async () => {
    await neuf('mesprojets.html');
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-pied');
    await edge.aller(site.base + 'mesprojets.html');
    assert.equal((await etat()).etat, 'masque');
    await edge.clic('.dedale-languette');
    assert.equal((await etat()).etat, 'repos');
});

test('site à 375 px : la visite range Dédale en bas, bulle dans l\'écran ; le menu mobile l\'efface', { skip: SANS_EDGE }, async () => {
    await neuf('index.html', 375);
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Visite guidée (1 min)');
    await edge.attendre(`document.querySelector('.dedale').dataset.mode === 'bas'`, 'en bas de l\'écran');
    const g = await edge.ev(`(() => { const u = document.querySelector('.dedale-bulle').getBoundingClientRect(), h = document.querySelector('header').getBoundingClientRect().bottom; return { ecran: u.top >= h && u.left >= 0 && u.right <= innerWidth && u.bottom <= innerHeight, horizontal: document.documentElement.scrollWidth <= document.documentElement.clientWidth }; })()`);
    assert.deepEqual(g, { ecran: true, horizontal: true });
    await edge.clic('#hamburger-icon');
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display === 'none'`, 'effacé, menu mobile ouvert');
});

test('site : « Que fait-il en ce moment ? » depuis Projets, l\'accueil s\'ouvre sur le Parcours, contour', { skip: SANS_EDGE }, async () => {
    await neuf('mesprojets.html');
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Une question précise');
    await edge.clic('.dedale-choix > *', 'Que fait-il en ce moment ?');
    await edge.apresNavigation(() => edge.clic('.dedale-choix > *', 'Voir le parcours'));
    await edge.attendre(`(() => { const p = document.getElementById('parcours'), t = p.getBoundingClientRect().top, h = document.querySelector('header').getBoundingClientRect().bottom; return p.classList.contains('dedale-cible') && t >= h && t <= h + 24; })()`, 'Parcours sous la barre, avec son contour');
    assert.equal((await etat()).etat, 'repos');
});
