import { test, beforeEach, afterEach, after } from 'node:test';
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
// Aucune erreur de page pendant un test (exception, rejet, console.error, « ResizeObserver loop »), d'une page à l'autre.
afterEach(async () => { if (edge) assert.deepEqual(await edge.erreursNeuves(), [], 'erreurs de la page'); });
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

// Posé avant les scripts de la page : chaque appel à requestIdleCallback, ses options, l'avancée du chargement.
const ESPION_OISIF = `window.__oisif = []; { const vrai = window.requestIdleCallback; window.requestIdleCallback = (f, options) => { window.__oisif.push({ options: options ?? null, page: document.readyState }); return vrai.call(window, f, options); }; }`;

test('chargement (6.2) : au repos, la page chargée, Dédale se confie une seule fois à requestIdleCallback, avec { timeout: 2000 } ; visite en cours ou goto en attente, jamais', { skip: SANS_EDGE }, async () => {
    const { identifier } = await edge.page.send('Page.addScriptToEvaluateOnNewDocument', { source: ESPION_OISIF });
    try {
        await neuf();
        assert.deepEqual(await edge.ev('window.__oisif'), [{ options: { timeout: 2000 }, page: 'complete' }], 'au repos');
        await edge.ev(`sessionStorage.setItem('dedale-tour', JSON.stringify({ step: 0, page: 'accueil', saut: 0 }))`);
        await edge.aller(banc.base + 'index.html');
        assert.deepEqual([await edge.ev('window.__oisif'), (await etat()).etat], [[], 'visite'], 'visite en cours');
        await edge.ev(`sessionStorage.clear(), sessionStorage.setItem('dedale-goto', JSON.stringify({ page: 'accueil', target: '#parcours' }))`);
        await edge.aller(banc.base + 'index.html');
        assert.deepEqual([await edge.ev('window.__oisif'), (await etat()).etat], [[], 'repos'], 'goto en attente');
    } finally {
        await edge.page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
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

// Le robot de 6.3, rectangle par rectangle, en pixels du sprite : [classe, groupes, x, y, largeur, hauteur, jeton de couleur].
const ROBOT = [
    ['dd-ant', 'dd-haut', 6, 0, 2, 2, 'accent'], ['', 'dd-haut', 6, 2, 2, 1, 'muted'], ['', 'dd-haut', 2, 3, 10, 6, 'muted'], ['dd-v', 'dd-haut', 3, 4, 8, 4, 'line'],
    ['', 'dd-haut dd-regard dd-yeux', 4, 5, 2, 2, 'cyan'], ['', 'dd-haut dd-regard dd-yeux', 8, 5, 2, 2, 'cyan'],
    ['', 'dd-haut', 6, 9, 2, 1, 'muted'], ['', 'dd-haut', 3, 10, 8, 4, 'muted'], ['dd-coeur', 'dd-haut', 6, 11, 2, 2, 'accent'], ['', 'dd-haut', 1, 10, 2, 3, 'muted'], ['', 'dd-haut', 11, 10, 2, 3, 'muted'],
    ['dd-jg', '', 4, 14, 2, 2, 'muted'], ['dd-jd', '', 8, 14, 2, 2, 'muted']
];
// Jetons du banc (ceux de base.css), puis des valeurs qui ne sont celles d'aucun jeton.
const TEINTES = { muted: 'rgb(139, 149, 163)', line: 'rgb(42, 48, 56)', cyan: 'rgb(53, 214, 232)', accent: 'rgb(245, 67, 111)' };
const AUTRES = { muted: 'rgb(10, 20, 30)', line: 'rgb(40, 50, 60)', cyan: 'rgb(70, 80, 90)', accent: 'rgb(100, 110, 120)' };
// Le sprite du robot tel qu'il est dessiné : chaque rectangle mesuré à l'écran, ramené à la grille de 14 × 16.
const SPRITE_VU = `(() => {
    const s = document.querySelector('.dedale-robot .dedale-sprite'), o = s.getBoundingClientRect(), u = o.width / 14, n = v => Math.round(v / u * 100) / 100;
    const groupes = r => { const g = []; for (let p = r.parentElement; p !== s; p = p.parentElement) g.unshift(p.getAttribute('class')); return g.join(' '); };
    return {
        vue: s.getAttribute('viewBox'), taille: [o.width, o.height], autres: s.querySelectorAll(':not(g, rect)').length,
        languette: document.querySelector('.dedale-languette .dedale-sprite').outerHTML === s.outerHTML,
        rects: [...s.querySelectorAll('rect')].map(r => { const b = r.getBoundingClientRect(); return [r.getAttribute('class') ?? '', groupes(r), n(b.left - o.left), n(b.top - o.top), n(b.width), n(b.height), getComputedStyle(r).fill]; })
    };
})()`;

test('sprite (6.3) : robot de 14 × 16 en rectangles nets, à l\'échelle 4 puis 3 sous 720 px ; corps, visière, yeux, antenne et cœur à la couleur de leur jeton, jamais écrite en dur', { skip: SANS_EDGE }, async () => {
    const attendu = teintes => ROBOT.map(r => [...r.slice(0, 6), teintes[r[6]]]);
    for (const [largeur, taille] of [[375, [42, 48]], [1440, [56, 64]]]) {
        // Mouvement réduit : ni balancement ni clignement ne déplacent un rectangle pendant la mesure.
        await neuf('index.html', largeur, { reduit: true });
        assert.deepEqual(await edge.ev(SPRITE_VU), { vue: '0 0 14 16', taille, autres: 0, languette: true, rects: attendu(TEINTES) }, `${largeur} px`);
    }
    // Dessins décoratifs, bords nets : marqueur, robot, robot de la languette.
    assert.deepEqual(await edge.ev(`[...document.querySelectorAll('.dedale svg')].map(e => [e.getAttribute('class'), e.getAttribute('aria-hidden'), getComputedStyle(e).shapeRendering])`),
        [['dedale-marqueur', 'true', 'crispedges'], ['dedale-sprite', 'true', 'crispedges'], ['dedale-sprite', 'true', 'crispedges']]);
    // L'accent change au lot 3 : chaque partie suit son jeton.
    await edge.ev(`for (const [nom, couleur] of Object.entries(${JSON.stringify(AUTRES)})) document.documentElement.style.setProperty('--' + nom, couleur)`);
    assert.deepEqual((await edge.ev(SPRITE_VU)).rects, attendu(AUTRES), 'jetons changés');
});

const JAUNE = 'rgb(245, 197, 66)';
const EXCLAMATION = ['1 0 2 4', '1 5 2 1'].map(r => `${r} ${JAUNE}`);
const INTERROGATION = ['1 0 2 1', '0 1 1 1', '3 1 1 2', '2 3 1 1', '2 5 1 1'].map(r => `${r} ${JAUNE}`);
// Le marqueur tel qu'il est dessiné : pour chacun de ses deux signes, null s'il n'est pas rendu,
// sinon ses rectangles mesurés à l'écran (x, y, largeur, hauteur sur la grille de 4 × 6) et leur couleur.
const MARQUEUR_VU = `(() => {
    const m = document.querySelector('.dedale-robot .dedale-marqueur'), o = m.getBoundingClientRect(), u = o.width / 4, n = v => Math.round(v / u * 100) / 100;
    const signe = g => g.getBoundingClientRect().width ? [...g.querySelectorAll('rect')].map(r => { const b = r.getBoundingClientRect(); return [n(b.left - o.left), n(b.top - o.top), n(b.width), n(b.height), getComputedStyle(r).fill].join(' '); }) : null;
    return { vue: m.getAttribute('viewBox'), groupes: [...m.children].map(g => g.getAttribute('class')), dessine: [...m.children].map(signe) };
})()`;

test('marqueur (6.1, 6.3, 6.4) : « ! » jaune dessiné au repos, caché tant que la bulle est ouverte, plus rien après un refus, « ? » jaune une fois la visite faite', { skip: SANS_EDGE }, async () => {
    const vu = () => edge.ev(MARQUEUR_VU), contrat = { vue: '0 0 4 6', groupes: ['dd-ex', 'dd-qu'] };
    for (const largeur of [375, 1440]) {
        await neuf('index.html', largeur);
        assert.deepEqual(await vu(), { ...contrat, dessine: [EXCLAMATION, null] }, `jamais ouvert, ${largeur} px`);
    }
    await edge.clic('.dedale-robot');
    assert.deepEqual([(await etat()).etat, (await vu()).dessine], ['menu', [null, null]], 'bulle ouverte');
    await edge.clic('.dedale-x');
    assert.deepEqual([(await etat()).etat, (await vu()).dessine], ['repos', [null, null]], 'refusé (dismissed)');
    await edge.ev(`localStorage.setItem('dedale', JSON.stringify({ v: 1, dismissed: true, done: true, hidden: false }))`);
    await edge.aller(banc.base + 'index.html');
    assert.deepEqual(await vu(), { ...contrat, dessine: [null, INTERROGATION] }, 'visite faite (done)');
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

test('bulle fermée moins de 100 ms après son ouverture : rien n\'est annoncé après coup, la région d\'annonce reste vide (6.6)', { skip: SANS_EDGE }, async () => {
    await neuf();
    const annonce = await edge.ev(`(async () => {
        const a = document.querySelector('.dedale-annonce'), ecrits = [];
        new MutationObserver(() => ecrits.push(a.textContent)).observe(a, { childList: true, characterData: true, subtree: true });
        document.querySelector('.dedale-robot').click();
        document.querySelector('.dedale-x').click();
        // Horizon : l'écriture différée de 100 ms aurait eu lieu.
        await new Promise(r => setTimeout(r, 250));
        return [document.querySelector('.dedale-bulle').hidden, ecrits.filter(Boolean), a.textContent];
    })()`);
    assert.deepEqual(annonce, [true, [], ''], 'bulle fermée, aucun texte écrit dans la région d\'annonce');
});

test('bulle fermée pendant que Dédale parle : l\'antenne s\'arrête aussitôt, data-parle ne reste pas sur une bulle cachée et son minuteur de 1,2 s est annulé (6.3)', { skip: SANS_EDGE }, async () => {
    await neuf();
    const vu = await edge.ev(`(() => {
        // Minuteurs de 1,2 s encore en attente : posés par setTimeout, retirés par clearTimeout.
        const attente = new Set(), poser = window.setTimeout.bind(window), oter = window.clearTimeout.bind(window);
        window.setTimeout = (f, ms, ...a) => { const id = poser(f, ms, ...a); if (ms === 1200) attente.add(id); return id; };
        window.clearTimeout = id => { attente.delete(id); oter(id); };
        try {
            const r = document.querySelector('.dedale'), ant = r.querySelector('.dedale-robot .dedale-sprite rect');
            document.querySelector('.dedale-robot').click();
            const pendant = [r.hasAttribute('data-parle'), attente.size];
            document.querySelector('.dedale-x').click();
            return { pendant, fermee: document.querySelector('.dedale-bulle').hidden, parle: r.hasAttribute('data-parle'), antenne: getComputedStyle(ant).animationName, minuteurs: attente.size };
        } finally {
            window.setTimeout = poser;
            window.clearTimeout = oter;
        }
    })()`);
    assert.deepEqual(vu, { pendant: [true, 1], fermee: true, parle: false, antenne: 'none', minuteurs: 0 });
});

// Dans la page : animations du robot au repos, puis clic, puis l'antenne pendant la parole. L'antenne est
// le premier rectangle du sprite, visé par sa place et non par sa classe.
const PARLER = `(() => {
    const robot = document.querySelector('.dedale-robot'), ant = robot.querySelector('.dedale-sprite rect'), nom = e => getComputedStyle(e).animationName;
    const repos = [ant, ...['.dd-haut', '.dd-yeux', '.dd-jg', '.dd-jd'].map(s => robot.querySelector(s))].map(nom);
    robot.click();
    const parle = document.querySelector('.dedale').hasAttribute('data-parle'), pendant = nom(ant), a = ant.getAnimations()[0];
    // Les deux images d'un cycle de 300 ms, lues au quart puis aux trois quarts.
    a?.pause();
    const images = a ? [75, 225].map(t => { a.currentTime = t; return getComputedStyle(ant).fill; }) : [];
    a?.play();
    return { repos, parle, pendant, images };
})()`;

test('parole (6.3, 6.6) : au repos seuls le balancement et le clignement tournent ; l\'antenne clignote tant que Dédale parle (accent, puis éteinte) et s\'arrête ensuite ; mouvement réduit, elle ne clignote pas', { skip: SANS_EDGE }, async () => {
    await neuf();
    assert.deepEqual(await edge.ev(PARLER), { repos: ['none', 'dd-balance', 'dd-cligne', 'none', 'none'], parle: true, pendant: 'dd-parle', images: [TEINTES.accent, TEINTES.line] });
    await edge.attendre(`!document.querySelector('.dedale').hasAttribute('data-parle')`, 'parole finie');
    assert.deepEqual(await edge.ev(`(() => { const s = getComputedStyle(document.querySelector('.dedale-robot .dedale-sprite rect')); return [s.animationName, s.fill]; })()`), ['none', TEINTES.accent], 'antenne arrêtée, à sa couleur');
    await neuf('index.html', 1440, { reduit: true });
    assert.deepEqual(await edge.ev(PARLER), { repos: ['none', 'none', 'none', 'none', 'none'], parle: true, pendant: 'none', images: [] }, 'mouvement réduit');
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

// Posé dans la page : tout changement dans Dédale (nœuds, texte, attributs), hors du dessin du robot
// (le regard y écrit), et le passage d'un geste jusqu'à la fenêtre, donc après Dédale.
const TEMOIN_RENDU = `(() => {
    window.__change = [];
    const ou = x => x.target.nodeType === 1 ? x.target : x.target.parentElement;
    new MutationObserver(l => window.__change.push(...l.filter(x => !ou(x)?.closest('svg')).map(x => [x.type, ou(x)?.getAttribute('class'), x.attributeName].filter(Boolean).join(' '))))
        .observe(document.querySelector('.dedale'), { subtree: true, childList: true, characterData: true, attributes: true });
    for (const type of ['keydown', 'click']) addEventListener(type, e => { window.__geste = e.code ?? type; });
})()`;

// Le clic sur Dédale bulle ouverte n'est plus un geste sans effet : il replie la bulle (revue finale, B5, test plus bas).
test('geste sans effet (→ hors d\'une visite) : la bulle n\'est pas redessinée, le focus reste sur son choix, rien n\'est annoncé une seconde fois (6.6)', { skip: SANS_EDGE }, async () => {
    const PARLE = `document.querySelector('.dedale').hasAttribute('data-parle')`, ANNONCE = `document.querySelector('.dedale-annonce').textContent`;
    // Après le geste, reçu par la page : état, focus, région d'annonce, antenne, et ce qui a changé dans Dédale.
    async function apres(geste, faire) {
        await edge.ev('window.__change.length = 0, window.__geste = null');
        await faire();
        await edge.attendre(`window.__geste === '${geste}'`, `${geste} reçu par la page`);
        const e = await etat();
        return { etat: e.etat, focus: e.focus, annonce: await edge.ev(ANNONCE), parle: await edge.ev(PARLE), change: await edge.ev('window.__change') };
    }
    await neuf();
    await edge.clic('.dedale-robot');
    // Texte annoncé, parole finie : plus aucune minuterie du premier affichage n'attend.
    await edge.attendre(`${ANNONCE} === ${JSON.stringify(BONJOUR)} && !${PARLE}`, 'menu annoncé, parole finie');
    await edge.ev(TEMOIN_RENDU);
    await edge.ev(`document.querySelectorAll('.dedale-choix > *')[1].focus()`);
    assert.deepEqual(await apres('ArrowRight', () => edge.touche('ArrowRight')),
        { etat: 'menu', focus: 'Une question précise', annonce: BONJOUR, parle: false, change: [] }, '→ dans le menu');
    await edge.clic('.dedale-choix > *', 'Une question précise');
    await edge.attendre(`document.querySelector('.dedale').dataset.etat === 'questions' && !${PARLE}`, 'questions affichées, parole finie');
    await edge.ev(`document.querySelectorAll('.dedale-choix > *')[2].focus()`);
    assert.deepEqual(await apres('ArrowRight', () => edge.touche('ArrowRight')),
        { etat: 'questions', focus: QUESTIONS[2], annonce: '', parle: false, change: [] }, '→ dans les questions');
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
            // Les deux étapes suivantes au clavier, chacune attendue à son compteur. À la souris, « Suivant » était
            // visé pendant que Dédale marche vers sa cible, sa bulle avec lui (bouton relevé 300 px plus haut une
            // demi-seconde après le lancement) : un clic mesuré puis envoyé pendant la marche tombe à côté. Suites
            // complètes des tâches 8 et 9 : resté à « 1 / 7 », ou « Suivant introuvable ou hors de l'écran ».
            for (const compteur of ['2 / 7', '3 / 7']) {
                await edge.touche('ArrowRight');
                await edge.attendre(`document.querySelector('.dedale-compteur').textContent === '${compteur}'`, `étape ${compteur}`);
            }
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

test('regard (6.3) : plusieurs pointermove dans la même image, une seule mise à jour demandée, vers la dernière position', { skip: SANS_EDGE }, async () => {
    await neuf();
    // Dans la page, d'un seul tenant : rien d'autre ne peut demander une image pendant un lot.
    const vu = await edge.ev(`(async () => {
        const r = document.querySelector('.dedale-robot').getBoundingClientRect(), regard = document.querySelector('.dedale-robot .dd-regard');
        const loin = [r.x - 200, r.y - 200], dessous = [r.x + r.width / 2, r.y + r.height / 3 + 100];
        const lot = points => { const avant = window.__raf; for (const [x, y] of points) dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y })); return window.__raf - avant; };
        const image = () => new Promise(fin => requestAnimationFrame(() => requestAnimationFrame(fin)));
        const demandes = [], regards = [];
        for (const points of [[loin, loin, loin, loin, dessous], [dessous, dessous, loin]]) {
            demandes.push(lot(points));
            await image();
            regards.push(regard.style.transform);
        }
        return { demandes, regards };
    })()`);
    assert.deepEqual(vu, { demandes: [1, 1], regards: ['translate(0px, 1px)', 'translate(-1px, -1px)'] });
});

test('regard (6.3) : sur un écran tactile (pointeur grossier), Dédale ne suit pas le pointeur et ne demande aucune image', { skip: SANS_EDGE }, async () => {
    await edge.page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    try {
        await neuf();
        assert.deepEqual(await edge.ev(`['fine', 'coarse'].map(p => matchMedia('(pointer: ' + p + ')').matches)`), [false, true], 'témoin : Edge déclare un pointeur grossier');
        // Sentinelle : le premier pointermove est arrivé (Dédale l'aurait reçu avant ce test), puis deux images ont passé.
        await edge.ev(`window.__vu = null; addEventListener('pointermove', () => { const demandes = window.__raf - window.__raf0; requestAnimationFrame(() => requestAnimationFrame(() => { window.__vu = { demandes, regard: document.querySelector('.dedale-robot .dd-regard').style.transform }; })); }, { once: true }); window.__raf0 = window.__raf`);
        const r = await edge.ev(`(() => { const r = document.querySelector('.dedale-robot').getBoundingClientRect(); return { x: r.x, y: r.y }; })()`);
        await edge.souris(r.x - 200, r.y - 200);
        assert.deepEqual(await edge.attendre('window.__vu', 'pointermove reçu, deux images passées'), { demandes: 0, regard: '' });
    } finally {
        await edge.page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
    await neuf();
    assert.equal(await edge.ev(`matchMedia('(pointer: fine)').matches`), true, 'pointeur fin rétabli pour les tests suivants');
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
            // À 1440 px, dans la gouttière de 64 px, contre son bord gauche (8 px restent à droite du sprite de 56 px) : au milieu de la
            // marge de 114 px (29 px), Dédale passait sur le relevé de la galaxie, posé sur la gouttière. Sinon la moitié du sprite
            // (56 ou 42 px) sous le bord droit.
            assert.equal(p.droite, { 375: -21, 768: -28, 1024: -28, 1440: 8 }[largeur], `${page} : place par rapport au bord droit`);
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

// Revue finale du lot 4 (B5) : Dédale s'annonce comme un bouton qui déplie la bulle (aria-expanded) ; bulle ouverte,
// l'activer de nouveau ne refermait rien, le focus repartait au premier choix. Il la replie désormais, comme × (même
// chemin : dismissed posé), et garde le focus : un bouton annoncé « développé » se replie.
test('Dédale activé bulle ouverte (souris ou Entrée) : la bulle se replie comme par ×, aria-expanded faux, focus gardé sur Dédale', { skip: SANS_EDGE }, async () => {
    const lu = async () => { const e = await etat(); return [e.etat, e.ouvert, e.expanded, e.focus]; };
    const ROBOT = `document.querySelector('.dedale-robot')`;
    await neuf();
    await edge.clic('.dedale-robot');
    assert.deepEqual(await lu(), ['menu', true, 'true', 'Visite guidée (1 min)'], 'ouvert');
    await edge.clic('.dedale-robot');
    assert.deepEqual(await lu(), ['repos', false, 'false', 'Ouvrir le guide'], 'menu, clic : replié');
    assert.equal(JSON.parse((await etat()).prefs).dismissed, true, 'dismissed posé, comme par ×');
    await edge.ev(`${ROBOT}.focus()`);
    await edge.touche('Enter');
    assert.deepEqual(await lu(), ['menu', true, 'true', 'Visite guidée (1 min)'], 'Entrée : ouvert');
    await edge.ev(`${ROBOT}.focus()`);
    await edge.touche('Enter');
    assert.deepEqual(await lu(), ['repos', false, 'false', 'Ouvrir le guide'], 'menu, Entrée : replié');
    await edge.clic('.dedale-robot');
    await edge.clic('.dedale-choix > *', 'Une question précise');
    await edge.clic('.dedale-choix > *', QUESTIONS[4]);
    assert.equal((await etat()).etat, 'reponse');
    await edge.clic('.dedale-robot');
    assert.deepEqual(await lu(), ['repos', false, 'false', 'Ouvrir le guide'], 'réponse, clic : replié');
});
