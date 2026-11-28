import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { monterBanc, ouvrirEdge, ETAT, RECOUVREMENTS, SANS_EDGE } from './helpers/dedale-banc.mjs';
import { scenario } from '../assets/js/bot/scenario.js';

const BONJOUR = scenario.textes.bonjour;
const QUESTIONS = scenario.questions.map(q => q.question);
let banc, edge;
// Montés devant le premier test qui tourne, pas dans before : quand un filtre de nom ne garde
// aucun test du fichier, Node joue before mais jamais after, et Edge resterait ouvert.
beforeEach(async () => { if (SANS_EDGE) return; banc ??= await monterBanc(); edge ??= await ouvrirEdge(); });
after(async () => { await edge?.fermer(); await banc?.fermer(); });
const etat = () => edge.ev(ETAT);
// Page neuve : taille, mouvement normal, pointeur à l'écart, stockages vidés.
async function neuf(page = 'index.html', largeur = 1440, { reduit = false } = {}) {
    await edge.taille(largeur);
    await edge.reduit(reduit);
    await edge.souris(1, 1);
    await edge.aller(banc.base + page, { dedale: false });
    await edge.ev('localStorage.clear(), sessionStorage.clear()');
    await edge.aller(banc.base + page);
}
const affiche = () => edge.ev(`getComputedStyle(document.querySelector('.dedale')).display !== 'none'`);

// Clic de souris à un point de la fenêtre (le banc ne clique qu'au centre d'un élément).
async function clicA(x, y) {
    for (const type of ['mousePressed', 'mouseReleased']) await edge.page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
}

test('chargement : Dédale construit après load, feuille chargée, « Ouvrir le guide », marqueur « ! », région live vide', { skip: SANS_EDGE }, async () => {
    await neuf();
    const e = await etat();
    assert.deepEqual([e.etat, e.m, e.ouvert, e.expanded, e.mode], ['repos', '!', false, 'false', 'repos']);
    assert.deepEqual(await edge.ev(`(() => { const r = document.querySelector('.dedale-robot'), s = getComputedStyle(r), a = document.querySelector('.dedale-annonce'); return [r.tagName, r.getAttribute('aria-label'), s.width, s.height, a.getAttribute('aria-live'), a.textContent]; })()`),
        ['BUTTON', 'Ouvrir le guide', '56px', '64px', 'polite', '']);
    await edge.taille(375);
    assert.deepEqual(await edge.ev(`(() => { const s = getComputedStyle(document.querySelector('.dedale-robot')); return [s.width, s.height]; })()`), ['42px', '48px']);
    assert.deepEqual(await edge.erreurs(), []);
});

// Posée avant les scripts de la page : toute transition lancée dans Dédale depuis le chargement.
const TRANSITIONS = `window.__transitions = []; addEventListener('transitionrun', e => { if (e.target.closest?.('.dedale')) window.__transitions.push(e.target.getAttribute('class') + ' ' + e.propertyName); }, true);`;

test('chargement : Dédale est rangé d\'emblée, sans transition (à moitié rentré, il ne glisse pas sur le texte de la page)', { skip: SANS_EDGE }, async () => {
    const { identifier } = await edge.page.send('Page.addScriptToEvaluateOnNewDocument', { source: TRANSITIONS });
    try {
        for (const [largeur, rentre, transforme] of [[375, true, 'matrix(1, 0, 0, 1, 21, 0)'], [1024, true, 'matrix(1, 0, 0, 1, 28, 0)'], [1440, false, 'none']]) {
            await neuf('index.html', largeur);
            // Deux images plus tard : une transition lancée à la construction a émis transitionrun.
            const vu = await edge.ev(`new Promise(fin => requestAnimationFrame(() => requestAnimationFrame(() => fin({
                transitions: window.__transitions, rentre: document.querySelector('.dedale').hasAttribute('data-rentre'),
                transforme: getComputedStyle(document.querySelector('.dedale-robot')).transform, recouvre: ${RECOUVREMENTS}
            }))))`);
            assert.deepEqual(vu, { transitions: [], rentre, transforme, recouvre: [] }, `${largeur} px`);
        }
    } finally {
        await edge.page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
});

test('chargement (6.2) : au repos Dédale attend load ; visite en cours ou goto en attente, il est construit sans l\'attendre', { skip: SANS_EDGE }, async () => {
    await neuf();
    assert.equal(await edge.ev('window.__auLoad'), false, 'au repos : pas encore construit quand la page finit de charger');
    await edge.ev(`sessionStorage.setItem('dedale-tour', JSON.stringify({ step: 0, page: 'accueil', saut: 0 }))`);
    await edge.aller(banc.base + 'index.html');
    let e = await etat();
    assert.deepEqual([await edge.ev('window.__auLoad'), e.etat, e.compteur, await edge.ev(`[...document.querySelectorAll('.dedale-principal')].map(b => b.textContent)`)],
        [true, 'visite', '1 / 7', ['Suivant']], 'visite en cours, un seul bouton principal');
    await edge.ev(`sessionStorage.clear(), sessionStorage.setItem('dedale-goto', JSON.stringify({ page: 'accueil', target: '#parcours' }))`);
    await edge.aller(banc.base + 'index.html');
    e = await etat();
    assert.deepEqual([await edge.ev('window.__auLoad'), e.etat, await edge.ev(`sessionStorage.getItem('dedale-goto')`)], [true, 'repos', null], 'goto en attente, lu une fois');
});

test('sans requestIdleCallback (Safari) : Dédale se construit quand même, après load', { skip: SANS_EDGE }, async () => {
    const { identifier } = await edge.page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.requestIdleCallback = undefined;' });
    try {
        await neuf();
        assert.deepEqual([await edge.ev('typeof window.requestIdleCallback'), await edge.ev('window.__auLoad'), (await etat()).etat], ['undefined', false, 'repos']);
    } finally {
        await edge.page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
});

test('feuille introuvable : Dédale ne se construit pas, aucun robot sans style dans la page', { skip: SANS_EDGE }, async () => {
    // Les erreurs de chargement ne remontent pas : écoute en capture, posée avant les scripts de la page.
    const { identifier } = await edge.page.send('Page.addScriptToEvaluateOnNewDocument',
        { source: `addEventListener('error', e => { if (e.target?.tagName === 'LINK') window.__feuilleRatee = e.target.getAttribute('href'); }, true);` });
    await edge.page.send('Network.enable');
    try {
        await edge.page.send('Network.setBlockedURLs', { urls: ['*dedale.css'] });
        await edge.taille(1440);
        await edge.aller(banc.base + 'index.html', { dedale: false });
        const ratee = await edge.attendre('window.__feuilleRatee', 'chargement de la feuille refusé');
        assert.match(ratee, /assets\/css\/dedale\.css$/);
        assert.equal(await edge.ev(`!!document.querySelector('.dedale')`), false);
    } finally {
        await edge.page.send('Network.setBlockedURLs', { urls: [] });
        await edge.page.send('Network.disable');
        await edge.page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
});

test('sans data-page sur <body> : Dédale ne démarre pas et ne charge rien', { skip: SANS_EDGE }, async () => {
    await edge.taille(1440);
    await edge.aller(banc.base + 'sans-page.html', { dedale: false });
    await edge.pause(2500);
    assert.deepEqual(await edge.ev(`[!!document.querySelector('.dedale'), !!document.querySelector('link[href*="dedale.css"]')]`), [false, false]);
});

test('clic : menu ouvert, focus sur le premier choix, texte annoncé ~100 ms plus tard', { skip: SANS_EDGE }, async () => {
    await neuf();
    const annonce = await edge.ev(`(async () => {
        document.querySelector('.dedale-robot').click();
        const a = document.querySelector('.dedale-annonce'), aussitot = a.textContent, parle = document.querySelector('.dedale').hasAttribute('data-parle');
        await new Promise(r => setTimeout(r, 250));
        return [aussitot, a.textContent, parle];
    })()`);
    assert.deepEqual(annonce, ['', BONJOUR, true], 'région vide puis texte ; antenne qui clignote dès l\'ouverture');
    // La parole finie, l'antenne s'arrête : rien d'animé en plus au repos.
    await edge.attendre(`!document.querySelector('.dedale').hasAttribute('data-parle')`, 'antenne arrêtée après la parole');
    const e = await etat();
    assert.deepEqual([e.etat, e.ouvert, e.expanded, e.texte, e.choix, e.pied, e.focus],
        ['menu', true, 'true', BONJOUR, ['Visite guidée (1 min)', 'Une question précise', 'Non merci'], 'Masquer le guide', 'Visite guidée (1 min)']);
    assert.equal(await edge.ev(`document.querySelector('.dedale-x').getAttribute('aria-label')`), 'Fermer');
    // Bulle non modale, nommée, reliée à son bouton (6.6).
    assert.deepEqual(await edge.ev(`(() => { const b = document.querySelector('.dedale-bulle'); return [b.id, b.getAttribute('role'), b.getAttribute('aria-label'), b.getAttribute('aria-modal'), document.querySelector('.dedale-robot').getAttribute('aria-controls')]; })()`),
        ['dedale-bulle', 'dialog', 'Dédale', null, 'dedale-bulle']);
    // Témoin réel de la feuille (tâche 4) : hors de la vue mais rendue, sinon aria-live reste muet.
    assert.deepEqual(await edge.ev(`(() => { const a = document.querySelector('.dedale-annonce'), r = a.getBoundingClientRect(); return [a.getClientRects().length, r.width, r.height]; })()`), [1, 1, 1], 'région d\'annonce rendue, 1 × 1 px');
});

test('clavier : Entrée ouvre, Échap ferme sans preventDefault et rend le focus à Dédale ; dismissed mémorisé', { skip: SANS_EDGE }, async () => {
    await neuf();
    await edge.ev(`window.__echap = null; addEventListener('keydown', e => { if (e.code === 'Escape') window.__echap = e.defaultPrevented; }); document.querySelector('.dedale-robot').focus()`);
    await edge.touche('Enter');
    assert.equal((await etat()).etat, 'menu');
    await edge.attendre(`document.querySelector('.dedale-annonce').textContent === ${JSON.stringify(BONJOUR)}`, 'texte annoncé');
    await edge.touche('Escape');
    const e = await etat();
    assert.deepEqual([e.etat, e.ouvert, e.focus, e.m], ['repos', false, 'Ouvrir le guide', '']);
    assert.equal(await edge.ev(`document.querySelector('.dedale-annonce').textContent`), '', 'région d\'annonce vidée à la fermeture');
    assert.equal(await edge.ev('window.__echap'), false, 'Échap jamais annulé');
    assert.deepEqual(JSON.parse(e.prefs), { v: 1, dismissed: true, done: false, hidden: false });
    await edge.aller(banc.base + 'mesprojets.html');
    assert.equal((await etat()).m, '', 'mémorisé d\'une page à l\'autre');
});

// Témoin réel de la feuille (tâche 4) : la bulle rogne ce qui dépasse (overflow), la croix est dans son coin.
test('croix au clavier : son anneau de focus est entier, la bulle n\'en rogne aucun côté', { skip: SANS_EDGE }, async () => {
    for (const largeur of [1440, 375]) {
        await neuf('index.html', largeur);
        await edge.ev(`document.querySelector('.dedale-robot').focus()`);
        await edge.touche('Enter');
        await edge.touche('Tab', { shift: true });
        const vu = await edge.ev(`(() => {
            const x = document.querySelector('.dedale-x'), b = document.querySelector('.dedale-bulle'), c = getComputedStyle(x), cb = getComputedStyle(b);
            const r = x.getBoundingClientRect(), p = b.getBoundingClientRect(), dehors = parseFloat(c.outlineWidth) + parseFloat(c.outlineOffset);
            // Ce que la bulle laisse voir : l'intérieur de sa bordure.
            const dans = { haut: p.top + parseFloat(cb.borderTopWidth), droite: p.right - parseFloat(cb.borderRightWidth), bas: p.bottom - parseFloat(cb.borderBottomWidth), gauche: p.left + parseFloat(cb.borderLeftWidth) };
            return {
                focus: document.activeElement === x && x.matches(':focus-visible'), anneau: [c.outlineStyle, c.outlineWidth], rogne: cb.overflowY,
                coupe: [r.top - dehors < dans.haut && 'haut', r.right + dehors > dans.droite && 'droite', r.bottom + dehors > dans.bas && 'bas', r.left - dehors < dans.gauche && 'gauche'].filter(Boolean)
            };
        })()`);
        assert.deepEqual(vu, { focus: true, anneau: ['solid', '2px'], rogne: 'auto', coupe: [] }, `${largeur} px`);
    }
});

test('questions : six questions et Retour ; une réponse ; Retour, puis Retour au menu', { skip: SANS_EDGE }, async () => {
    await neuf();
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Une question précise');
    let e = await etat();
    assert.deepEqual([e.etat, e.texte, e.choix, e.focus], ['questions', '', [...QUESTIONS, 'Retour'], QUESTIONS[0]]);
    await edge.clic('.dedale-choix > *', 'Son projet le plus technique ?');
    e = await etat();
    assert.deepEqual([e.etat, e.texte, e.choix], ['reponse', 'Line : rendu 3D, IA des personnages et multijoueur, sans moteur de jeu.', ['Voir le projet', 'Retour']]);
    await edge.clic('.dedale-choix > *', 'Retour');
    assert.equal((await etat()).etat, 'questions');
    await edge.clic('.dedale-choix > *', 'Retour');
    assert.equal((await etat()).etat, 'menu');
});

// Témoins réels de la feuille (tâche 4) et de placerBulle : sans texte, le premier choix commence sous la croix ;
// la bulle tient entre la barre et le bas de l'écran, et défile à l'intérieur quand la fenêtre est basse.
for (const [largeur, hauteur, defile] of [[1280, 900, false], [375, 812, false], [844, 390, true]]) {
    test(`bulle des questions à ${largeur} × ${hauteur} px : dans la fenêtre, sous la barre ; la croix ne recouvre aucun choix et un clic au coin du premier choix lui arrive`, { skip: SANS_EDGE }, async () => {
        await neuf('index.html', largeur);
        await edge.taille(largeur, hauteur);
        await edge.clic('.dedale-robot');
        await edge.clic('.dedale-choix > *', 'Une question précise');
        const vu = await edge.ev(`(() => {
            const q = s => document.querySelector(s), x = q('.dedale-x').getBoundingClientRect(), p = q('.dedale-choix > *'), r = p.getBoundingClientRect();
            const bulle = q('.dedale-bulle'), b = bulle.getBoundingClientRect(), coin = [r.right - 6, r.top + 6];
            return {
                etat: q('.dedale').dataset.etat, premier: p.textContent, coin,
                auCoin: document.elementFromPoint(...coin) === p,
                sousLaCroix: [...document.querySelectorAll('.dedale-choix > *, .dedale-pied')].filter(e => { const c = e.getBoundingClientRect(); return c.left < x.right && c.right > x.left && c.top < x.bottom && c.bottom > x.top; }).map(e => e.textContent),
                dansLaFenetre: b.left >= 0 && b.right <= document.documentElement.clientWidth && b.bottom <= innerHeight,
                sousLaBarre: b.top >= q('header').getBoundingClientRect().bottom,
                defile: bulle.scrollHeight > bulle.clientHeight
            };
        })()`);
        const { coin, ...reste } = vu;
        assert.deepEqual(reste, { etat: 'questions', premier: QUESTIONS[0], auCoin: true, sousLaCroix: [], dansLaFenetre: true, sousLaBarre: true, defile });
        await clicA(...coin);
        const e = await etat();
        assert.deepEqual([e.etat, e.texte], ['reponse', scenario.questions[0].reponse], 'le clic au coin ouvre la réponse, il ne ferme pas la bulle');
        await edge.clic('.dedale-x');
        const f = await etat();
        assert.deepEqual([f.etat, f.ouvert, f.focus, JSON.parse(f.prefs)?.dismissed], ['repos', false, 'Ouvrir le guide', true], 'la croix ferme la bulle et rend le focus à Dédale');
    });
}

test('lien GitHub : nouvel onglet, noopener ; le CV : lien de téléchargement', { skip: SANS_EDGE }, async () => {
    await neuf();
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Une question précise');
    await edge.clic('.dedale-choix > *', 'Je peux voir son code ?');
    assert.deepEqual(await edge.ev(`(() => { const a = document.querySelector('.dedale-choix > a'); return [a.textContent, a.getAttribute('href'), a.target, a.rel]; })()`),
        ['Ouvrir GitHub', 'https://github.com/Rayan-Madi', '_blank', 'noopener']);
    await edge.clic('.dedale-choix > *', 'Retour');
    await edge.clic('.dedale-choix > *', 'Je veux son CV');
    assert.deepEqual(await edge.ev(`(() => { const a = document.querySelector('.dedale-choix > a'); return [a.textContent, a.getAttribute('href'), a.hasAttribute('download'), a.target]; })()`),
        ['Télécharger le CV (+1 XP)', 'assets/cv/Rayan-Madi-CV-alternance.pdf', true, '']);
});

test('touches hors de Dédale ignorées : Échap et → avec le focus dans la page', { skip: SANS_EDGE }, async () => {
    await neuf();
    await edge.clic('.dedale-robot');
    await edge.ev(`document.querySelector('.nav-links a').focus()`);
    await edge.touche('Escape');
    await edge.touche('ArrowRight');
    assert.equal((await etat()).etat, 'menu');
});

test('Masquer le guide : languette de 18 px au bord droit, mémorisé, rappel par la languette', { skip: SANS_EDGE }, async () => {
    await neuf();
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-pied');
    let e = await etat();
    assert.deepEqual([e.etat, e.masque, e.focus], ['masque', true, 'Afficher le guide']);
    assert.deepEqual(await edge.ev(`(() => { const b = document.querySelector('.dedale-languette'), r = b.getBoundingClientRect(), a = getComputedStyle(b, '::before'); return [b.hidden, document.documentElement.clientWidth - r.right, r.width - parseFloat(a.left)]; })()`),
        [false, 0, 18]);
    await edge.aller(banc.base + 'mesprojets.html');
    assert.equal((await etat()).etat, 'masque', 'mémorisé d\'une page à l\'autre');
    await edge.clic('.dedale-languette');
    e = await etat();
    assert.deepEqual([e.etat, e.masque, e.focus], ['repos', false, 'Ouvrir le guide']);
    assert.equal(JSON.parse(e.prefs).hidden, false);
});

// Témoin réel de la feuille (tâche 4). La zone attendue est calculée depuis la fenêtre, pas depuis la
// languette : 22 × 64 px collés au bord droit, à 14vh du bas (8 px sous 720 px).
for (const largeur of [1280, 375]) {
    test(`masqué à ${largeur} px : la languette est à sa place au bord droit, un clic en son centre l'atteint et ramène Dédale`, { skip: SANS_EDGE }, async () => {
        await neuf('index.html', largeur);
        await edge.clic('.dedale-robot');
        await edge.clic('.dedale-pied');
        assert.equal((await etat()).etat, 'masque');
        const vu = await edge.ev(`(() => {
            const b = document.querySelector('.dedale-languette'), r = b.getBoundingClientRect(), s = b.querySelector('.dedale-sprite').getBoundingClientRect();
            const l = document.documentElement.clientWidth, bas = ${largeur > 720 ? 'innerHeight * .14' : '8'}, centre = [l - 11, innerHeight - bas - 32];
            const touche = (x, y) => document.elementFromPoint(x, y)?.closest('.dedale-languette') === b;
            return {
                centre, position: getComputedStyle(b).position,
                boite: [r.width, r.height, l - r.right, Math.round(innerHeight - bas - r.bottom)],
                sprite: [s.left - r.left, s.top - r.top, s.width, s.height],
                atteinte: [touche(...centre), touche(l - 21, centre[1] - 31), touche(l - 1, centre[1] + 31)]
            };
        })()`);
        const { centre, ...reste } = vu;
        assert.deepEqual(reste, { position: 'fixed', boite: [22, 64, 0, 0], sprite: [6, 24, 14, 16], atteinte: [true, true, true] });
        await clicA(...centre);
        const e = await etat();
        assert.deepEqual([e.etat, e.masque, e.focus, JSON.parse(e.prefs).hidden], ['repos', false, 'Ouvrir le guide', false]);
        assert.equal(await edge.ev(`document.querySelector('.dedale-languette').hidden`), true);
    });
}

test('effacement : menu mobile ouvert, champ focalisé sous 720 px, lightbox ouverte', { skip: SANS_EDGE }, async () => {
    await neuf('contact.html', 1440);
    assert.equal(await affiche(), true);
    await edge.ev(`document.querySelector('.nav-links').classList.add('open')`);
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display === 'none'`, 'effacé, menu ouvert');
    await edge.ev(`document.querySelector('.nav-links').classList.remove('open')`);
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display !== 'none'`, 'revenu, menu fermé');
    await edge.ev(`document.getElementById('message').focus()`);
    assert.equal(await affiche(), true, 'champ focalisé sur ordinateur : visible');
    // Le champ garde le focus et la fenêtre passe sous 720 px (téléphone tourné) : aucun focusin ne le dira.
    await edge.taille(375);
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display === 'none'`, 'effacé quand la fenêtre passe sous 720 px, champ focalisé');
    await edge.ev(`document.activeElement.blur()`);
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display !== 'none'`, 'revenu, champ quitté');
    await edge.ev(`document.getElementById('name').focus()`);
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display === 'none'`, 'effacé sous 720 px, champ focalisé');
    await edge.taille(1440);
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display !== 'none'`, 'revenu quand la fenêtre repasse au-dessus de 720 px, champ focalisé');
    await neuf('mesprojets.html', 1440);
    await edge.ev(`document.getElementById('video-lightbox').showModal()`);
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display === 'none'`, 'effacé sous la lightbox');
    await edge.ev(`document.getElementById('video-lightbox').close()`);
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display !== 'none'`, 'revenu, lightbox fermée');
    // Tablette tournée pendant la démo : la fenêtre change alors que Dédale est effacé.
    await edge.taille(1024);
    await edge.attendre(`document.querySelector('.dedale').hasAttribute('data-rentre')`, 'à moitié rentré à 1024 px');
    await edge.ev(`document.getElementById('video-lightbox').showModal()`);
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display === 'none'`, 'effacé sous la lightbox, à 1024 px');
    await edge.ev(`window.__redim = 0; addEventListener('resize', () => window.__redim++)`);
    await edge.taille(768);
    await edge.attendre('window.__redim > 0', 'fenêtre passée à 768 px');
    await edge.ev(`document.getElementById('video-lightbox').close()`);
    await edge.attendre(`getComputedStyle(document.querySelector('.dedale')).display !== 'none'`, 'revenu, lightbox fermée, à 768 px');
    assert.deepEqual(await edge.ev(`[document.querySelector('.dedale').hasAttribute('data-rentre'), ${RECOUVREMENTS}]`), [true, []],
        'toujours à moitié rentré quand la fenêtre a changé pendant l\'effacement');
});

test('données de site bloquées : Dédale marche avec les valeurs par défaut et ne mémorise rien', { skip: SANS_EDGE }, async () => {
    const BLOQUE = `for (const nom of ['localStorage', 'sessionStorage']) Object.defineProperty(window, nom, { get() { throw new DOMException('Données de site bloquées', 'SecurityError'); } });`;
    const { identifier } = await edge.page.send('Page.addScriptToEvaluateOnNewDocument', { source: BLOQUE });
    try {
        await edge.taille(1440);
        await edge.aller(banc.base + 'index.html');
        await edge.clic('.dedale-robot');
        await edge.clic('.dedale-choix > *', 'Non merci');
        assert.equal(await edge.ev(`document.querySelector('.dedale').dataset.m`), '', 'en mémoire pour la page');
        await edge.aller(banc.base + 'index.html');
        assert.equal(await edge.ev(`document.querySelector('.dedale').dataset.m`), '!', 'rien de mémorisé');
        assert.deepEqual(await edge.erreurs(), []);
    } finally {
        await edge.page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
});

// Témoin réel de la feuille (tâche 4, white-space: pre-line) et du texte écrit par textContent.
test('stockage de session bloqué : à la dernière étape de la page, « La suite de la visite est sur la page Projets » commence une ligne, « Fermer » seul', { skip: SANS_EDGE }, async () => {
    const SUITE = 'La suite de la visite est sur la page Projets';
    for (const largeur of [1440, 375]) {
        await neuf('index.html', largeur);
        const { identifier } = await edge.page.send('Page.addScriptToEvaluateOnNewDocument',
            { source: `Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('Données de site bloquées', 'SecurityError'); } });` });
        try {
            await edge.aller(banc.base + 'index.html');
            await edge.clic('.dedale-robot');
            await edge.clic('.dedale-choix > *', 'Visite guidée (1 min)');
            await edge.clic('.dedale-choix > *', 'Suivant');
            await edge.clic('.dedale-choix > *', 'Suivant');
            const vu = await edge.ev(`(() => {
                const r = document.querySelector('.dedale'), n = r.querySelector('.dedale-texte').firstChild, t = n.data, i = t.indexOf(${JSON.stringify(SUITE)});
                const boite = (a, b) => { if (a < 0) return null; const g = document.createRange(); g.setStart(n, a); g.setEnd(n, b); return g.getClientRects()[0]; };
                // Le point qui finit le texte de l'étape, les deux premières lettres de la suite, la première lettre du texte.
                const point = boite(i - 2, i - 1), la = boite(i, i + 2), debut = boite(0, 1);
                return {
                    etat: r.dataset.etat, compteur: r.querySelector('.dedale-compteur').textContent, texte: t,
                    choix: [...r.querySelectorAll('.dedale-choix > *')].map(x => x.textContent),
                    ligneNeuve: !!point && la.top >= point.bottom - 1, debutDeLigne: !!la && Math.abs(la.left - debut.left) < 1
                };
            })()`);
            assert.deepEqual(vu, { etat: 'visite', compteur: '3 / 7', texte: `${scenario.visite[2].texte}\n${SUITE}`, choix: ['Fermer'], ligneNeuve: true, debutDeLigne: true }, `${largeur} px`);
            assert.deepEqual(await edge.erreurs(), []);
        } finally {
            await edge.page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
        }
    }
});

test('mouvement réduit : ni balancement, ni clignement, ni regard', { skip: SANS_EDGE }, async () => {
    await neuf('index.html', 1440, { reduit: true });
    assert.deepEqual(await edge.ev(`['.dd-haut', '.dd-yeux'].map(s => getComputedStyle(document.querySelector('.dedale-robot ' + s)).animationName)`), ['none', 'none']);
    await edge.souris(20, 20);
    await edge.pause(200);
    assert.equal(await edge.ev(`document.querySelector('.dedale-robot .dd-regard').style.transform`), '');
});

test('regard : les pupilles se décalent d\'un pixel vers le pointeur', { skip: SANS_EDGE }, async t => {
    await neuf();
    if (!(await edge.ev(`matchMedia('(pointer: fine)').matches`))) return t.skip('pointeur fin non émulé par Edge sans interface');
    const r = await edge.ev(`(() => { const r = document.querySelector('.dedale-robot').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    await edge.souris(r.x - 200, r.y - 200);
    await edge.attendre(`document.querySelector('.dedale-robot .dd-regard').style.transform === 'translate(-1px, -1px)'`, 'regard en haut à gauche');
    await edge.souris(r.x + r.w / 2, r.y + r.h / 3 + 100);
    await edge.attendre(`document.querySelector('.dedale-robot .dd-regard').style.transform === 'translate(0px, 1px)'`, 'regard vers le bas');
});

test('au repos : aucune boucle requestAnimationFrame ni setInterval', { skip: SANS_EDGE }, async () => {
    await neuf();
    await edge.ev('window.__raf = 0, window.__intervalles = 0');
    await edge.pause(1500);
    assert.deepEqual(await edge.ev('[window.__raf, window.__intervalles]'), [0, 0]);
});

for (const largeur of [375, 768, 1024, 1440]) {
    test(`repos à ${largeur} px : dans la marge droite, tiers bas (ou en bas), ne recouvre aucun texte, pas de défilement horizontal`, { skip: SANS_EDGE }, async () => {
        for (const page of ['index.html', 'mesprojets.html', 'contact.html']) {
            await neuf(page, largeur);
            const h = await edge.ev('document.documentElement.scrollHeight');
            for (let y = 0; y < h; y += 300) {
                await edge.ev(`scrollTo({ top: ${y}, behavior: 'instant' })`);
                assert.deepEqual(await edge.ev(RECOUVREMENTS), [], `${page}, ${largeur} px, défilé à ${y} px`);
            }
            assert.ok(await edge.ev('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), `${page} : défilement horizontal`);
            const p = await edge.ev(`(() => { const r = document.querySelector('.dedale-robot').getBoundingClientRect(), m = document.querySelector('.dedale-marqueur').getBoundingClientRect(); return { haut: m.top, bas: innerHeight - r.bottom, h: innerHeight, rentre: document.querySelector('.dedale').hasAttribute('data-rentre'), droite: Math.round(document.documentElement.clientWidth - r.right), marqueur: m.width > 0 && m.left >= 0 && m.right <= innerWidth && m.bottom <= r.top }; })()`);
            if (largeur > 720) assert.ok(p.haut >= p.h * 2 / 3, `${page} : tiers bas (${p.haut} sur ${p.h})`);
            else assert.ok(p.bas <= 12, `${page} : en bas de l'écran`);
            // Marge de la colonne : 114 px à 1440, la gouttière (22 à 46 px) en dessous.
            assert.equal(p.rentre, largeur !== 1440, `${page} : à moitié rentré`);
            // Au milieu de la marge de 114 px à 1440 px ; sinon la moitié du sprite (56 ou 42 px) sous le bord droit.
            assert.equal(p.droite, { 375: -21, 768: -28, 1024: -28, 1440: 29 }[largeur], `${page} : place par rapport au bord droit`);
            // Témoin réel de la feuille (tâche 4) : rentré ou non, le marqueur reste entier à l'écran.
            assert.ok(p.marqueur, `${page} : marqueur entier dans la fenêtre, au-dessus du robot`);
        }
    });
}

test('à moitié rentré (1024 px) : ressort au survol et au focus clavier', { skip: SANS_EDGE }, async () => {
    await neuf('index.html', 1024);
    const transforme = `getComputedStyle(document.querySelector('.dedale-robot')).transform`;
    assert.notEqual(await edge.ev(transforme), 'none');
    const c = await edge.ev(`(() => { const r = document.querySelector('.dedale-robot').getBoundingClientRect(); return { x: r.left + 4, y: r.top + r.height / 2 }; })()`);
    await edge.souris(c.x, c.y);
    await edge.attendre(`${transforme} === 'none'`, 'ressorti au survol');
    await edge.souris(1, 1);
    await edge.attendre(`${transforme} !== 'none'`, 'rentré quand le pointeur s\'en va');
    await edge.ev(`document.querySelectorAll('.nav-links a')[2].focus()`);
    await edge.touche('Tab');
    assert.equal((await etat()).focus, 'Ouvrir le guide');
    await edge.attendre(`${transforme} === 'none'`, 'ressorti au focus clavier');
});
