// Banc d'essai de Dédale dans Edge sans interface (lot 4). Phase A : pages
// factices aux cibles du scénario, servies avec les vrais fichiers de Dédale,
// sans le balisage du site. Phase B : le site lui-même. Gestes de confiance
// par le protocole DevTools (clavier, souris) et sondes d'état dans la page.
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSiteServer } from '../../tools/serve.mjs';
import { EDGE, launch, evaluer } from '../../tools/capture.mjs';
import { fermerSousCharge, prendreTour } from './edge-charge.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const SANS_EDGE = !existsSync(EDGE) && 'Edge absent';

const TEXTE = 'Texte de remplissage qui court sur toute la largeur de la colonne. '.repeat(12);
// Jetons de base.css et géométrie du site (colonne de 1340 px, gouttière, barre collante),
// avec ce que la feuille de Dédale attend de base.css : border-box partout, anneau de focus du site.
const STYLE = `:root { --bg: #14171c; --surface: #1c2027; --line: #2a3038; --line-2: #3a424e; --text: #e6e9ee; --muted: #8b95a3; --accent: #f5436f; --cyan: #35d6e8; --ease: cubic-bezier(.22, .8, .3, 1); --header-h: 64px; --gut: clamp(22px, 4.5vw, 64px); --sans: system-ui, sans-serif; --mono: monospace; }
*, *::before, *::after { box-sizing: border-box; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
html { scroll-padding-top: calc(var(--header-h) + 12px); }
body { margin: 0; background: var(--bg); color: var(--text); font: 15px/1.6 var(--sans); }
header { position: sticky; top: 0; z-index: 30; height: 64px; background: var(--bg); }
.nav-links { display: flex; gap: 20px; margin: 0; padding: 20px var(--gut); list-style: none; }
.wrap { max-width: 1340px; margin: 0 auto; padding: 0 var(--gut); }
.profile-card { height: 280px; margin: 0 0 40px; border: 1px solid var(--line); }
.scene-band { height: 360px; background: #0e1116; }
#scene { display: block; width: 100%; height: 100%; }
#parcours { min-height: 1200px; }
.project-section { min-height: 420px; margin: 0 0 40px; }
.contact-form-card { min-height: 520px; margin: 0 0 40px; }
.video-lightbox:not([open]) { display: none; }`;
const LIGHTBOX = '<dialog class="video-lightbox" id="video-lightbox" aria-labelledby="video-lightbox-title"><div class="video-lightbox-backdrop" data-close></div><div class="video-lightbox-inner"><button type="button" class="video-lightbox-close" data-close aria-label="Fermer la vidéo">×</button><p class="video-lightbox-title" id="video-lightbox-title"></p><video id="video-lightbox-player" controls playsinline preload="none"></video></div></dialog><script src="assets/js/video-lightbox.js"></script>';
// Une démo par fiche, fichier et titre distincts : la démo ouverte dit de quelle fiche elle vient.
const demo = (fichier, titre) => `<div class="project-media"><button type="button" class="play-demo" data-video="assets/video/${fichier}.mp4" data-title="${titre}">DÉMO</button></div>`;

function pageFactice(nom, corps, fin = '') {
    return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${nom || 'sans page'}</title><style>${STYLE}</style></head>`
        + `<body${nom ? ` data-page="${nom}"` : ''}><header><nav class="navbar"><ul class="nav-links"><li><a href="index.html">Accueil</a></li><li><a href="mesprojets.html">Projets</a></li><li><a href="contact.html">Contact</a></li></ul></nav></header>`
        + `<main>${corps}</main><footer><div class="wrap"><p>Pied de page</p></div></footer>${fin}<script type="module" src="assets/js/bot/dedale.js" async></script></body></html>`;
}

export const FACTICES = {
    'index.html': pageFactice('accueil', `<div class="hero"><div class="wrap"><h1>Accueil</h1><p>${TEXTE}</p><div class="profile-card"><p>Carte profil</p></div></div></div><div class="scene-band" id="scene-band"><canvas id="scene"></canvas></div><div class="wrap"><section id="parcours"><h2>Parcours</h2><p>${TEXTE}</p></section></div>`),
    'mesprojets.html': pageFactice('projets', `<div class="page-head" id="page-head"><div class="wrap"><h1>Projets</h1></div></div><div class="wrap"><article class="project-section" id="sniper">${demo('demo', 'Démo Line')}<p>${TEXTE}</p></article><article class="project-section" id="aithan">${demo('demo-aithan', 'Démo AITHAN')}<p>${TEXTE}</p></article><article class="project-section" id="femed"><p>${TEXTE}</p></article><article class="project-section" id="toutnight"><p>${TEXTE}</p></article></div>`, LIGHTBOX),
    'contact.html': pageFactice('contact', `<div class="wrap"><div class="contact-form-card"><h1>Contact</h1><form><label for="name">Nom</label><input id="name" name="name"><label for="message">Message</label><textarea id="message" name="message" rows="5"></textarea></form></div><p>${TEXTE}</p></div>`),
    'sans-page.html': pageFactice('', `<div class="wrap"><p>${TEXTE}</p></div>`)
};

async function servir(racine) {
    const serveur = createSiteServer({ root: racine });
    await new Promise(r => serveur.listen(0, '127.0.0.1', r));
    return {
        base: `http://127.0.0.1:${serveur.address().port}/`,
        fermer: () => new Promise(r => { serveur.closeAllConnections(); serveur.close(r); })
    };
}

/** Pages factices et vrais fichiers de Dédale dans un dossier temporaire, servis sur un port libre. */
export async function monterBanc() {
    const dir = mkdtempSync(join(tmpdir(), 'dedale-'));
    const copier = (src, dest = src) => {
        mkdirSync(dirname(join(dir, dest)), { recursive: true });
        cpSync(join(ROOT, src), join(dir, dest), { recursive: true });
    };
    copier('assets/js/bot');
    copier('assets/css/dedale.css');
    copier('assets/js/video-lightbox.js');
    copier('assets/video/battle-of-roles.mp4', 'assets/video/demo.mp4');
    copier('assets/video/battle-of-roles.mp4', 'assets/video/demo-aithan.mp4');
    for (const [nom, html] of Object.entries(FACTICES)) writeFileSync(join(dir, nom), html);
    const s = await servir(dir);
    return { base: s.base, async fermer() { await s.fermer(); rmSync(dir, { recursive: true, force: true, maxRetries: 10 }); } };
}

/** Le site du worktree (phase B). */
export const servirSite = () => servir(ROOT);

// Posée avant tout script de chaque page : erreurs, compteurs de
// requestAnimationFrame et setInterval (aucune boucle au repos, 6.2),
// et présence de Dédale à la fin du chargement.
// Les erreurs suivent la visite d'une page à l'autre : chacune est recopiée dans
// window.name, qui survit à la navigation, dès qu'elle arrive (à pagehide il est
// trop tard, la page suivante a déjà reçu son nom). Une erreur levée avant de
// quitter une page reste donc lisible sur la suivante ; seule une erreur levée
// après l'appel qui lance la navigation, dans la même tâche, se perd (mesuré).
const SONDE = `(() => {
    let erreurs = [];
    try { erreurs = JSON.parse(window.name).erreursDuBanc ?? []; } catch { /* rien d'une page d'avant */ }
    window.__erreurs = erreurs;
    const noter = texte => { erreurs.push(texte); window.name = JSON.stringify({ erreursDuBanc: erreurs }); };
    addEventListener('error', e => noter(e.message));
    addEventListener('unhandledrejection', e => noter(String(e.reason)));
    const err = console.error;
    console.error = (...a) => { noter(a.map(String).join(' ')); err(...a); };
    // Dédale était-il déjà construit quand la page a fini de charger (6.2) ?
    addEventListener('load', () => { window.__auLoad = !!document.querySelector('.dedale'); });
    window.__raf = 0;
    window.__intervalles = 0;
    const raf = window.requestAnimationFrame.bind(window), si = window.setInterval.bind(window);
    window.requestAnimationFrame = f => { window.__raf++; return raf(f); };
    window.setInterval = (...a) => { window.__intervalles++; return si(...a); };
})();`;
const TOUCHES = { ArrowRight: 39, ArrowLeft: 37, Escape: 27, Enter: 13, Tab: 9 };

/** Edge sans interface et ses gestes. Toujours refermer par fermer(). `barres` : avec ses barres de défilement. */
export async function ouvrirEdge({ barres = false } = {}) {
    // Un seul banc a Edge ouvert à la fois, d'un fichier de test à l'autre ; les suivants attendent ici leur tour.
    const tour = await prendreTour();
    let edge, page;
    try {
        edge = await launch({ barres });
        ({ page } = edge);
        await page.send('Page.setDownloadBehavior', { behavior: 'deny' });
        await page.send('Page.addScriptToEvaluateOnNewDocument', { source: SONDE });
        // Page tenue pour active : sinon Edge sans interface change activeElement
        // sans distribuer focusin ni focusout (document.hasFocus() y est faux).
        await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    } catch (e) {
        try { await edge?.close(); } finally { await tour.rendre(); }
        throw e;
    }
    const ev = expression => evaluer(page, expression);
    const pause = ms => new Promise(r => setTimeout(r, ms));
    const p = {
        page, ev, pause,
        async taille(largeur, hauteur = largeur < 768 ? 812 : 900) {
            await page.send('Emulation.setDeviceMetricsOverride', { width: largeur, height: hauteur, deviceScaleFactor: 1, mobile: largeur < 768 });
        },
        async reduit(oui) {
            await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: oui ? 'reduce' : 'no-preference' }] });
        },
        // Charge l'adresse ; attend que Dédale soit construit, sauf { dedale: false }.
        async aller(url, { dedale = true } = {}) {
            const charge = page.once('Page.loadEventFired');
            await page.send('Page.navigate', { url });
            await charge;
            if (dedale) await p.attendre(`!!document.querySelector('.dedale-robot')`, 'Dédale construit');
        },
        // Navigation lancée par la page elle-même (visite, goto) : attend le chargement suivant.
        async apresNavigation(geste) {
            const charge = page.once('Page.loadEventFired');
            await geste();
            await charge;
            await p.attendre(`!!document.querySelector('.dedale-robot')`, 'Dédale construit après la navigation');
        },
        async attendre(expression, quoi = expression, limite = 8000) {
            const fin = Date.now() + limite;
            for (;;) {
                const v = await ev(expression).catch(() => null);
                if (v) return v;
                if (Date.now() > fin) throw new Error(`attente dépassée (${limite} ms) : ${quoi}`);
                await pause(50);
            }
        },
        async touche(code, { shift = false } = {}) {
            const base = { code, key: code, windowsVirtualKeyCode: TOUCHES[code], modifiers: shift ? 8 : 0 };
            await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, ...(code === 'Enter' ? { text: '\r' } : {}) });
            await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
        },
        // Clic de souris au centre de la partie visible du premier élément visé
        // (texte exact facultatif) : Dédale à moitié rentré a son centre sur le bord.
        async clic(selecteur, texte = null) {
            const c = await ev(`(() => {
                const e = [...document.querySelectorAll(${JSON.stringify(selecteur)})].find(x => ${JSON.stringify(texte)} === null || x.textContent.trim() === ${JSON.stringify(texte)});
                if (!e) return null;
                const r = e.getBoundingClientRect();
                const g = Math.max(r.left, 0), d = Math.min(r.right, innerWidth), h = Math.max(r.top, 0), b = Math.min(r.bottom, innerHeight);
                return d > g && b > h ? { x: (g + d) / 2, y: (h + b) / 2 } : null;
            })()`);
            if (!c) throw new Error(`clic : ${selecteur}${texte ? ` « ${texte} »` : ''} introuvable ou hors de l'écran`);
            for (const type of ['mousePressed', 'mouseReleased']) {
                await page.send('Input.dispatchMouseEvent', { type, x: c.x, y: c.y, button: 'left', clickCount: 1 });
            }
        },
        async souris(x, y) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); },
        erreurs: () => ev('window.__erreurs'),
        // Erreurs relevées depuis la dernière lecture, puis oubliées (afterEach de chaque fichier de test).
        erreursNeuves: () => ev(`(() => { window.name = ''; return window.__erreurs?.splice(0) ?? []; })()`),
        // Reprise une fois si le listage des processus d'Edge a été trop lent (suite complète sous charge) ; le tour
        // est rendu dans tous les cas.
        fermer: async () => { try { await fermerSousCharge(() => edge.close()); } finally { await tour.rendre(); } }
    };
    return p;
}

/** État de Dédale lu dans la page (null s'il n'est pas construit). */
export const ETAT = `(() => {
    const r = document.querySelector('.dedale');
    if (!r) return null;
    const q = s => r.querySelector(s), a = document.activeElement, pied = q('.dedale-pied');
    return {
        etat: r.dataset.etat, m: r.dataset.m, mode: r.dataset.mode ?? null,
        ouvert: !q('.dedale-bulle').hidden, texte: q('.dedale-texte').textContent,
        compteur: q('.dedale-compteur').textContent,
        choix: [...r.querySelectorAll('.dedale-choix > *')].map(x => x.textContent),
        pied: pied.hidden ? null : pied.textContent,
        focus: r.contains(a) ? (a.getAttribute('aria-label') ?? a.textContent) : a?.tagName ?? null,
        expanded: q('.dedale-robot').getAttribute('aria-expanded'),
        efface: r.hasAttribute('data-efface'), masque: q('.dedale-boite').hidden,
        cible: [...document.querySelectorAll('.dedale-cible')].map(x => x.id || x.classList[0]),
        visite: sessionStorage.getItem('dedale-tour'), prefs: localStorage.getItem('dedale')
    };
})()`;

/**
 * Textes de la page que Dédale (robot, marqueur) recouvre à l'écran courant ; [] si aucun.
 * Seules les étiquettes de la galaxie (#labels) sont laissées de côté : elles tournent avec elle. Le reste du
 * bandeau compte, dont le relevé technique (#hud-l, #hud-r), texte fixe posé sur la gouttière.
 */
export const RECOUVREMENTS = `(() => {
    const vus = [...document.querySelectorAll('.dedale-robot, .dedale-marqueur')]
        .map(e => e.getBoundingClientRect())
        .map(r => ({ l: Math.max(r.left, 0), t: Math.max(r.top, 0), r: Math.min(r.right, innerWidth), b: Math.min(r.bottom, innerHeight) }))
        .filter(r => r.r > r.l && r.b > r.t);
    const pris = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
        const n = w.currentNode;
        if (!n.textContent.trim() || n.parentElement.closest('.dedale, #labels, script, style')) continue;
        const g = document.createRange();
        g.selectNodeContents(n);
        for (const r of g.getClientRects()) {
            if (vus.some(v => r.left < v.r && r.right > v.l && r.top < v.b && r.bottom > v.t)) pris.push(n.textContent.trim().slice(0, 40));
        }
    }
    return pris;
})()`;
