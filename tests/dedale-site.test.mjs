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
// (scroll-padding-top), ou entre le haut de son texte et cette place à 820 px et moins : arrêtée, c'est le
// défilement de l'étape fini (scrollend relevé dès avant les scripts de la page, la reprise défile pendant le
// chargement), la fiche apparue, plus aucune transition sur elle.
const ARRET = `(() => {
    const c = document.querySelector('.dedale-cible');
    if (!c || !window.__fin || c.matches('.reveal:not(.in)') || c.getAnimations().length) return null;
    // Fiche empilée (820 px et moins), c'est son texte qui s'arrête sous la barre (6.5, 03/12).
    const v = innerWidth <= 820 && c.querySelector('.project-body') || c;
    return { cible: c.id, ecart: Math.round((v.getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) * 10) / 10 };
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

/* Mode « bas » (03/12) : la bulle ne cache plus le texte que Dédale présente. Sur téléphone et tablette (fiche
   empilée, 820 px et moins), une fiche de Projets défile jusqu'à son texte (.project-body), pas jusqu'à son
   image : ses trois rubriques (Contexte, Mon rôle, Résultat) sont au-dessus de la bulle à l'arrivée. La page
   garde sous elle la place de la bulle : la dernière fiche n'est plus retenue par le bas de la page. */
async function etapeSite(page, nom, step, largeur, hauteur) {
    await neuf(page, largeur, hauteur);
    await edge.ev(`sessionStorage.setItem('dedale-tour', JSON.stringify({ step: ${step}, page: '${nom}', saut: 0 }))`);
    await edge.aller(site.base + page);
}
// Dédale rangé en bas pour la cible de l'étape, marche finie.
const enBas = sel => edge.attendre(`(() => { const r = document.querySelector('.dedale'); return r.dataset.mode === 'bas' && !r.hasAttribute('data-marche') && document.querySelector(${JSON.stringify(sel)}).classList.contains('dedale-cible'); })()`, `Dédale en bas pour ${sel}`);
// Textes de `sel` que la bulle recouvre à l'écran ; [] si aucun.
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
for (const [largeur, hauteur] of [[375, 812], [768, 1024]]) for (const [n, sel] of [[3, '#sniper'], [4, '#aithan'], [5, '#toutnight']]) {
    test(`site à ${largeur} × ${hauteur}, étape ${n + 1} : la fiche ${sel} défile jusqu'à son texte, sous la barre ; Contexte, Mon rôle et Résultat au-dessus de la bulle, contour sur la fiche entière`, { skip: SANS_EDGE }, async () => {
        await etapeSite('mesprojets.html', 'projets', n, largeur, hauteur);
        await enBas(sel);
        await edge.attendre(`(() => { const t = document.querySelector(${JSON.stringify(sel + ' .project-body')}).getBoundingClientRect().top, h = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop); return Math.abs(t - h) < 3; })()`, 'texte de la fiche sous la barre');
        assert.deepEqual(await edge.ev(sousLaBulle(sel + ' dl')), [], 'rubriques sous la bulle');
    });
}

test('site à 1366 × 768, étape 6 : Tout Night, dernière fiche, s\'arrête sous la barre comme les autres (la page garde sous elle la place de la bulle)', { skip: SANS_EDGE }, async () => {
    await etapeSite('mesprojets.html', 'projets', 5, 1366, 768);
    await enBas('#toutnight');
    await edge.attendre(`Math.abs(document.getElementById('toutnight').getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) < 3`, 'Tout Night sous la barre');
});

test('site à 375 px : la visite range Dédale en bas, bulle dans l\'écran ; le menu mobile l\'efface, Échap le referme et Dédale revient', { skip: SANS_EDGE }, async () => {
    await neuf('index.html', 375);
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Visite guidée (1 min)');
    await edge.attendre(`document.querySelector('.dedale').dataset.mode === 'bas'`, 'en bas de l\'écran');
    const g = await edge.ev(`(() => { const u = document.querySelector('.dedale-bulle').getBoundingClientRect(), h = document.querySelector('header').getBoundingClientRect().bottom; return { ecran: u.top >= h && u.left >= 0 && u.right <= innerWidth && u.bottom <= innerHeight, horizontal: document.documentElement.scrollWidth <= document.documentElement.clientWidth }; })()`);
    assert.deepEqual(g, { ecran: true, horizontal: true });
    await edge.clic('#hamburger-icon');
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display === 'none'`, 'effacé, menu mobile ouvert');
    // Menu refermé au clavier : ni pointeur ni focus déplacé, seule la classe retirée le dit (MutationObserver).
    // Les relectures remises à plus tard par le clic sont d'abord laissées passer : elles ne doivent pas répondre à sa place.
    await edge.ev('new Promise(r => setTimeout(r, 150))');
    assert.equal(await edge.ev(`getComputedStyle(document.querySelector('.dedale')).display`), 'none', 'toujours effacé, menu ouvert');
    await edge.touche('Escape');
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display !== 'none'`, 'revenu, menu mobile refermé par Échap', 4000);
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

/* ─── Revue finale du lot 4 ───────────────────────────── */

// Décision du 07/10 : le « ! » disparaît dès que le visiteur a interagi avec Dédale. Menu ouvert, puis lien de la
// barre : la page suivante montrait encore le « ! » (dismissed n'était posé qu'à la fermeture de la bulle).
test('site : menu de Dédale ouvert, puis lien Projets de la barre : plus de « ! » sur la page suivante', { skip: SANS_EDGE }, async () => {
    await neuf('index.html');
    assert.equal((await etat()).m, '!');
    await edge.clic('.dedale-robot');
    assert.equal((await etat()).etat, 'menu');
    await edge.apresNavigation(() => edge.clic('.nav-links a', 'Projets'));
    const e = await etat();
    assert.deepEqual([await edge.ev('document.body.dataset.page'), e.etat, e.m], ['projets', 'repos', '']);
});

// Dédale à moitié rentré : sa boîte dépasse de 21 px à gauche du robot visible, vide et transparente. En bout de page
// (plus rien à faire défiler), elle couvrait la moitié droite du dernier lien du pied de page et avalait le toucher.
// Chaque point du lien, tous les 2 px, doit rendre le lien ; puis un vrai clic sur sa moitié droite.
const DERNIER_LIEN = `[...document.querySelectorAll('footer a')].at(-1)`;
const LIEN_LIBRE = `(() => {
    const a = ${DERNIER_LIEN}, r = a.getBoundingClientRect(), b = document.querySelector('.dedale-boite').getBoundingClientRect(), pris = [];
    for (let x = r.left + 1; x < r.right; x += 2) for (let y = r.top + 1; y < r.bottom; y += 2) if (!a.contains(document.elementFromPoint(x, y))) pris.push([Math.round(x), Math.round(y)]);
    return { lien: a.textContent.trim(), sousLaBoite: r.right > b.left && r.bottom > b.top && r.top < b.bottom, pris: pris.length, clic: [Math.min(r.right - 3, innerWidth - 1), r.top + r.height / 2] };
})()`;
for (const hauteur of [812, 667]) {
    test(`site à 375 × ${hauteur} px, bout de page : le dernier lien du pied de page se touche sur toute sa largeur, Dédale rentré à côté`, { skip: SANS_EDGE }, async () => {
        for (const [page, lien] of [['index.html', 'Contact'], ['mesprojets.html', 'Contact'], ['contact.html', 'GitHub']]) {
            await neuf(page, 375, hauteur);
            await edge.ev(`scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })`);
            await edge.attendre(`document.querySelector('.dedale').hasAttribute('data-rentre') && scrollY + innerHeight >= document.documentElement.scrollHeight - 1`, 'bout de page, Dédale rentré');
            const g = await edge.ev(LIEN_LIBRE);
            // Le contrôle n'est pas vide : le lien passe bien sous la boîte de Dédale.
            assert.deepEqual([g.lien, g.sousLaBoite, g.pris], [lien, true, 0], `${page} : ${JSON.stringify(g)}`);
            await edge.ev(`(() => { window.__clics = 0; ${DERNIER_LIEN}.addEventListener('click', e => { e.preventDefault(); window.__clics++; }); })()`);
            for (const type of ['mousePressed', 'mouseReleased']) await edge.page.send('Input.dispatchMouseEvent', { type, x: g.clic[0], y: g.clic[1], button: 'left', clickCount: 1 });
            assert.equal(await edge.ev('window.__clics'), 1, `${page} : clic sur la moitié droite du lien`);
            // Dédale se touche toujours : sa moitié visible ouvre le menu.
            await edge.clic('.dedale-robot');
            assert.equal((await etat()).etat, 'menu', page);
        }
    });
}

// Étape 7 sous 720 px (revue finale). Dédale s'efface quand un champ prend le focus (clavier virtuel). Au toucher ou
// au clic sur « Envoyer », le focus passait au bouton : Dédale revenait dans le geste, sa bulle, fixe en bas, se posait
// sur le bouton avant le relâchement, et le clic partait sur elle. Rien n'était envoyé, rien ne le disait. Au clavier,
// le bouton focalisé et le message « Message envoyé » restaient sous la bulle.
// Formspree n'est jamais joint : sa requête est arrêtée avant de partir (Fetch.requestPaused), la réponse est fabriquée ici.
let formspreeArrete;
const SOUS_DEDALE = sel => `(() => { const e = document.querySelector(${JSON.stringify(sel)}), r = e.getBoundingClientRect(); return !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })()`;
const EFFACE = `(getComputedStyle(document.querySelector('.dedale')).display === 'none')`;
async function etape7(largeur, hauteur) {
    formspreeArrete ??= await edge.page.send('Fetch.enable', { patterns: [{ urlPattern: '*formspree*' }] });
    await neuf('contact.html', largeur, hauteur);
    await edge.ev(`sessionStorage.setItem('dedale-tour', JSON.stringify({ step: 6, page: 'contact', saut: 0 }))`);
    await edge.aller(site.base + 'contact.html');
    await edge.attendre(`(() => { const p = ${POSE}; return p && p.mode === 'bas' && p.bulle; })()`, 'étape 7, Dédale rangé en bas, bulle ouverte');
    assert.equal((await etat()).compteur, '7 / 7');
    // Place de la bulle avant qu'elle s'efface : c'est là qu'elle revient.
    const bulle = await edge.ev(`(() => { const r = document.querySelector('.dedale-bulle').getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; })()`);
    // Le visiteur touche le premier champ : Dédale s'efface. Les trois champs remplis, appels à fetch comptés.
    await edge.clic('#name');
    await edge.attendre(EFFACE, 'effacé, champ focalisé');
    await edge.ev(`(() => {
        for (const [i, v] of [['name', 'Essai'], ['email', 'essai@exemple.com'], ['message', 'Essai du banc, jamais envoyé.']]) document.getElementById(i).value = v;
        const f = window.fetch;
        window.__requetes = 0;
        window.fetch = (...a) => { window.__requetes++; return f(...a); };
    })()`);
    await edge.clic('#message');
    assert.deepEqual(await edge.ev(`[document.activeElement.id, ${SOUS_DEDALE('.submit-btn')}]`), ['message', false], 'message focalisé, bouton d\'envoi à découvert');
    return bulle;
}
// Appui, 90 ms, relâchement, au centre du bouton : un clic de souris ou un toucher, pas deux événements collés.
async function appuyerSurEnvoyer(pendant = async () => {}) {
    const { x, y } = await edge.ev(`(() => { const r = document.querySelector('.submit-btn').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await edge.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await edge.pause(90);
    await pendant();
    await edge.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
// La requête arrêtée reçoit sa réponse ; false si rien n'est parti en 3 s.
async function envoiRecu(geste) {
    const arretee = edge.page.once('Fetch.requestPaused');
    await geste();
    const requete = await Promise.race([arretee, edge.pause(3000).then(() => null)]);
    if (requete) await edge.page.send('Fetch.fulfillRequest', {
        requestId: requete.requestId, responseCode: 200,
        responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Content-Type', value: 'application/json' }],
        body: Buffer.from('{"ok":true}').toString('base64')
    });
    return !!requete;
}
const ENVOYE = `(() => { const b = document.querySelector('.submit-btn'), s = document.getElementById('form-status'); return b.classList.contains('ok') && [window.__requetes, b.querySelector('span').textContent, s.textContent]; })()`;
const RECU = [1, 'Envoyé', 'Message envoyé. Je réponds sous 24 h.'];

for (const [largeur, hauteur] of [[375, 812], [375, 667], [700, 800]]) {
    test(`site à ${largeur} × ${hauteur} px, étape 7 : clic sur « Envoyer » après la saisie, le message part une fois, « Envoyé » et la confirmation se voient, Dédale revient quand le focus quitte le formulaire`, { skip: SANS_EDGE }, async () => {
        await etape7(largeur, hauteur);
        assert.equal(await envoiRecu(() => appuyerSurEnvoyer()), true, 'requête partie vers Formspree (arrêtée avant le réseau)');
        assert.deepEqual(await edge.attendre(ENVOYE, 'état « Envoyé »'), RECU);
        assert.deepEqual(await edge.ev(`[${EFFACE}, ${SOUS_DEDALE('.submit-btn')}, ${SOUS_DEDALE('#form-status')}]`), [true, false, false], 'bouton et confirmation à découvert');
        await edge.ev('document.activeElement.blur()');
        await edge.attendre(`!${EFFACE}`, 'Dédale revenu, focus sorti du formulaire');
        const e = await etat();
        assert.deepEqual([e.etat, e.compteur, e.ouvert], ['visite', '7 / 7', true], 'la visite continue');
    });

    test(`site à ${largeur} × ${hauteur} px, étape 7 au clavier : Tab jusqu'à « Envoyer », le bouton focalisé n'est pas sous la bulle ; Entrée envoie, la confirmation se voit`, { skip: SANS_EDGE }, async () => {
        await etape7(largeur, hauteur);
        await edge.touche('Tab');
        assert.deepEqual(await edge.ev(`[document.activeElement.className, ${EFFACE}, ${SOUS_DEDALE('.submit-btn')}]`), ['btn submit-btn', true, false], 'focus sur le bouton, à découvert');
        assert.equal(await envoiRecu(() => edge.touche('Enter')), true, 'requête partie vers Formspree (arrêtée avant le réseau)');
        assert.deepEqual(await edge.attendre(ENVOYE, 'état « Envoyé »'), RECU);
        assert.deepEqual(await edge.ev(`[${SOUS_DEDALE('.submit-btn')}, ${SOUS_DEDALE('#form-status')}]`), [false, false], 'bouton et confirmation à découvert');
    });
}

// Safari, et Firefox sur Mac, ne donnent pas le focus à un bouton cliqué : le champ le perd, le focus va à <body>.
// Rejoué ici dans Edge (mousedown : focus retiré, rien donné au bouton). Dédale ne revient pas pendant l'appui, même
// tenu plus longtemps que la minuterie de focusout : il revient une fois le clic livré.
test('site à 700 × 800 px, étape 7, bouton qui ne prend pas le focus au clic (Safari) : Dédale ne revient pas pendant l\'appui, le message part une fois', { skip: SANS_EDGE }, async () => {
    await etape7(700, 800);
    await edge.ev(`document.querySelector('.submit-btn').addEventListener('mousedown', e => { e.preventDefault(); document.activeElement.blur(); })`);
    let pendant;
    assert.equal(await envoiRecu(() => appuyerSurEnvoyer(async () => { pendant = await edge.ev(`new Promise(r => setTimeout(() => r([document.activeElement.tagName, ${EFFACE}]), 60))`); })), true, 'requête partie vers Formspree (arrêtée avant le réseau)');
    assert.deepEqual(pendant, ['BODY', true], 'pendant l\'appui : focus sur <body>, Dédale toujours effacé');
    assert.deepEqual(await edge.attendre(ENVOYE, 'état « Envoyé »'), RECU);
    await edge.attendre(`!${EFFACE}`, 'Dédale revenu une fois le clic livré');
});

// L'autre moitié de la même garde : l'appui fini, l'effacement est relu. Champ focalisé, clic de souris sur une zone
// vide de la page (rien de focalisable) : le focus va à <body> pendant l'appui, Dédale reste effacé, et rien d'autre
// que le relâchement ne le fait revenir (aucun focusin, aucune classe changée).
const ZONE_VIDE = `(() => {
    const h = document.querySelector('header').getBoundingClientRect().bottom;
    for (let y = Math.ceil(h) + 6; y < innerHeight - 6; y += 6) for (let x = 3; x < innerWidth; x += 6) {
        const e = document.elementFromPoint(x, y);
        if (e && !e.closest('a, button, form, label, input, textarea, header, .dedale, [tabindex]')) return { x, y };
    }
    return null;
})()`;
for (const [largeur, hauteur] of [[375, 812], [700, 800]]) {
    test(`site à ${largeur} × ${hauteur} px, étape 7 : champ focalisé, clic de souris sur une zone vide hors du formulaire, Dédale reste effacé pendant l'appui et revient au relâchement`, { skip: SANS_EDGE }, async () => {
        await etape7(largeur, hauteur);
        const p = await edge.ev(ZONE_VIDE);
        assert.ok(p, 'une zone vide à l\'écran');
        await edge.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p, button: 'left', clickCount: 1 });
        assert.deepEqual(await edge.ev(`new Promise(r => setTimeout(() => r([document.activeElement.tagName, ${EFFACE}]), 150))`), ['BODY', true], 'pendant l\'appui : focus sur <body>, Dédale toujours effacé');
        await edge.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p, button: 'left', clickCount: 1 });
        await edge.attendre(`!${EFFACE}`, 'Dédale revenu une fois le bouton de la souris relâché', 4000);
        const e = await etat();
        assert.deepEqual([e.etat, e.compteur, e.ouvert], ['visite', '7 / 7', true], 'la visite continue');
    });
}

// Au doigt (revue finale). Un toucher n'arrive pas comme un clic de souris : pointerdown et pointerup partent au
// lever du doigt, puis mousedown, le focus, mouseup et click, d'un seul tenant. La garde de l'appui est donc déjà
// levée quand le lien touché prend le focus : Dédale revenait dans focusin, entre mousedown et mouseup, sa bulle
// se posait sous le doigt et le clic partait sur <body>. Le lien ne s'ouvrait pas (mail, LinkedIn, GitHub, CV).
// Ici : écran tactile émulé (les touchers d'Edge sont ceux de Chrome sur Android), chaque lien hors du formulaire
// amené à la hauteur où la bulle revient, puis touché. Les liens ne sont pas suivis (preventDefault au clic).
const HORS_FORMULAIRE = `[...document.querySelectorAll('main a, footer a')].filter(a => !a.closest('form'))`;
const JOURNAL_DES_CLICS = `(() => {
    window.__clics = [];
    addEventListener('click', e => {
        const a = e.target.closest('a');
        if (a && !a.closest('.dedale')) e.preventDefault();
        window.__clics.push([a ? a.getAttribute('href') : e.target.tagName, ${EFFACE}]);
    }, true);
})()`;
const tactile = oui => edge.page.send('Emulation.setTouchEmulationEnabled', oui ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
async function toucher(x, y) {
    await edge.page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await edge.pause(70);
    await edge.page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const centre = sel => edge.ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
// Pour chaque lien : focus remis dans le formulaire (Dédale effacé), lien amené au milieu de la bulle, toucher.
// Rend, par lien, ce qui a reçu le clic, si Dédale était encore effacé à ce moment, et si le lien est sous lui ensuite.
async function toucherLesLiens(bulle, focus) {
    await edge.ev(JOURNAL_DES_CLICS);
    const vus = [], n = await edge.ev(`${HORS_FORMULAIRE}.length`);
    for (let i = 0; i < n; i++) {
        await edge.ev(`document.querySelector(${JSON.stringify(focus)}).focus({ preventScroll: true })`);
        await edge.attendre(EFFACE, 'effacé, focus dans le formulaire');
        const p = await edge.ev(`(() => {
            const a = ${HORS_FORMULAIRE}[${i}];
            scrollBy({ top: a.getBoundingClientRect().top + a.getBoundingClientRect().height / 2 - ${(bulle.top + bulle.bottom) / 2}, behavior: 'instant' });
            const r = a.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
            window.__clics.length = 0;
            return { lien: a.getAttribute('href'), x, y, libre: a.contains(document.elementFromPoint(x, y)) };
        })()`);
        assert.ok(p.libre, `${p.lien} : à découvert avant le toucher`);
        await toucher(p.x, p.y);
        const [[recu, efface]] = await edge.attendre('window.__clics.length && window.__clics', `clic du toucher sur ${p.lien}`, 4000);
        await edge.attendre(`!${EFFACE}`, 'Dédale revenu une fois le toucher fini', 4000);
        vus.push({ lien: p.lien, recu, efface, dessous: await edge.ev(`!!document.elementFromPoint(${p.x}, ${p.y})?.closest('.dedale')`) });
    }
    return vus;
}
const RECUS = vus => vus.map(v => [v.lien, v.recu, v.efface]);
const ATTENDUS = vus => vus.map(v => [v.lien, v.lien, true]);

for (const [largeur, hauteur] of [[375, 812], [360, 740]]) {
    test(`site à ${largeur} × ${hauteur} px, étape 7 au doigt : champ focalisé, chaque lien hors du formulaire reçoit son toucher là où la bulle revient, Dédale ne revient qu'après`, { skip: SANS_EDGE }, async () => {
        const bulle = await etape7(largeur, hauteur);
        await tactile(true);
        try {
            const vus = await toucherLesLiens(bulle, '#message');
            // Le contrôle n'est pas vide : la plupart des liens touchés sont bien sous Dédale une fois celui-ci revenu.
            assert.ok(vus.filter(v => v.dessous).length >= 4, `liens sous Dédale revenu : ${JSON.stringify(vus)}`);
            assert.deepEqual(RECUS(vus), ATTENDUS(vus), 'chaque toucher arrive au lien, Dédale encore effacé');
        } finally { await tactile(false); }
    });
}

test('site à 375 × 812 px, étape 7 au doigt : « Envoyer » touché, le message part une fois ; le focus reste sur le bouton, la page défile au doigt, puis chaque lien hors du formulaire reçoit son toucher', { skip: SANS_EDGE }, async () => {
    const bulle = await etape7(375, 812);
    await tactile(true);
    try {
        const b = await centre('.submit-btn');
        assert.equal(await envoiRecu(() => toucher(b.x, b.y)), true, 'requête partie vers Formspree (arrêtée avant le réseau)');
        assert.deepEqual(await edge.attendre(ENVOYE, 'état « Envoyé »'), RECU);
        assert.deepEqual(await edge.ev(`[document.activeElement.classList.contains('submit-btn'), ${EFFACE}]`), [true, true], 'focus resté sur le bouton, Dédale effacé');
        // Défilement au doigt : le pointeur est annulé, pas relâché.
        const y0 = await edge.ev('scrollY');
        await edge.page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 187, y: 600 }] });
        for (let y = 560; y >= 320; y -= 40) await edge.page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 187, y }] });
        await edge.page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await edge.attendre(`scrollY > ${y0}`, 'page défilée au doigt', 4000);
        assert.equal(await edge.ev(EFFACE), true, 'Dédale toujours effacé après le défilement');
        const vus = await toucherLesLiens(bulle, '.submit-btn');
        assert.ok(vus.filter(v => v.dessous).length >= 4, `liens sous Dédale revenu : ${JSON.stringify(vus)}`);
        assert.deepEqual(RECUS(vus), ATTENDUS(vus), 'chaque toucher arrive au lien, Dédale encore effacé');
    } finally { await tactile(false); }
});

// Revue finale du lot 4 (A-4) : « Voir les projets » vise l'en-tête de Projets (.page-head, choix 4 du plan), qui prend
// toute la largeur et commence sous la barre. Son contour de 3 s (2 px, décalé de 4 px vers l'extérieur) n'avait que
// son côté bas à l'écran : le haut sous la barre, la gauche et la droite hors de la fenêtre. Ici, le cadre dessiné
// (contour de la cible, ou cadre de son bloc de titre) : ses quatre côtés de 2 px entiers dans la fenêtre, sous la
// barre, sans toucher un texte de l'en-tête ; la page arrive toujours au même endroit (en-tête sous la barre).
const CADRES = `(() => {
    const c = document.querySelector('.dedale-cible');
    if (!c) return null;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    const rgb = (() => { const e = document.createElement('i'); e.style.color = accent; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; })();
    const cadres = [];
    const s = getComputedStyle(c);
    if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && s.outlineColor === rgb) {
        const r = c.getBoundingClientRect(), o = parseFloat(s.outlineOffset), w = parseFloat(s.outlineWidth);
        cadres.push({ l: r.left - o - w, t: r.top - o - w, r: r.right + o + w, b: r.bottom + o + w, w });
    }
    for (const e of c.querySelectorAll('*')) {
        const p = getComputedStyle(e, '::before');
        if (p.content === 'none' || p.borderTopStyle !== 'solid' || p.borderTopColor !== rgb) continue;
        const r = e.getBoundingClientRect(), v = k => parseFloat(p[k]);
        cadres.push({ l: r.left + v('left'), t: r.top + v('top'), r: r.right - v('right'), b: r.bottom - v('bottom'), w: v('borderTopWidth') });
    }
    const h = document.querySelector('header').getBoundingClientRect().bottom, l = document.documentElement.clientWidth;
    const textes = [], w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) if (w.currentNode.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(w.currentNode); textes.push(...g.getClientRects()); }
    return cadres.map(f => {
        const cotes = { haut: [f.l, f.t, f.r, f.t + f.w], bas: [f.l, f.b - f.w, f.r, f.b], gauche: [f.l, f.t, f.l + f.w, f.b], droite: [f.r - f.w, f.t, f.r, f.b] };
        return Object.fromEntries(Object.entries(cotes).map(([k, [x1, y1, x2, y2]]) => [k,
            x1 >= 0 && x2 <= l && y1 >= h && y2 <= innerHeight ? (textes.some(t => t.left < x2 && t.right > x1 && t.top < y2 && t.bottom > y1) ? 'sur un texte' : 'visible') : 'hors de la fenêtre ou sous la barre']));
    });
})()`;
for (const [depuis, largeur] of [['mesprojets.html', 1440], ['mesprojets.html', 375], ['contact.html', 1440], ['contact.html', 375]]) {
    test(`site à ${largeur} px : « Voir les projets » depuis ${depuis}, le cadre de 3 s de l'en-tête de Projets se voit sur ses quatre côtés`, { skip: SANS_EDGE }, async () => {
        await neuf(depuis, largeur);
        if (depuis === 'mesprojets.html') await edge.ev(`scrollTo({ top: 1500, behavior: 'instant' })`);
        await edge.clic('.dedale-robot');
        await edge.clic('.dedale-choix > *', 'Une question précise');
        await edge.clic('.dedale-choix > *', 'Quelles technos maîtrise-t-il ?');
        const geste = () => edge.clic('.dedale-choix > *', 'Voir les projets');
        if (depuis === 'mesprojets.html') await geste(); else await edge.apresNavigation(geste);
        await edge.attendre(`(() => { const p = document.querySelector('.page-head'), h = document.querySelector('header').getBoundingClientRect().bottom; return p.classList.contains('dedale-cible') && Math.abs(p.getBoundingClientRect().top - h) < 1; })()`, 'en-tête de Projets sous la barre, avec son cadre');
        assert.deepEqual(await edge.ev(CADRES), [{ haut: 'visible', bas: 'visible', gauche: 'visible', droite: 'visible' }]);
        assert.equal(await edge.ev('scrollY'), 0, 'arrivée inchangée : l\'en-tête est en haut de la page');
    });
}
