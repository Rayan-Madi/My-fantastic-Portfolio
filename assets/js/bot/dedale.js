// Dédale, interface (6) : machine.js décide, ce fichier montre.
import { creerMachine, touche, lire, CLES } from './machine.js';
import { scenario } from './scenario.js';

const d = document, T = scenario.textes, page = d.body.dataset.page;
const vrai = q => matchMedia(q).matches;
const reduit = () => vrai('(prefers-reduced-motion: reduce)');
const etroit = () => vrai('(max-width: 720px)');
// Sélecteur illisible (dedale-goto retouché à la main) : rien, sans erreur.
const $ = s => { try { return d.querySelector(s); } catch {} };
// Accès refusé : lève dans l'appel, machine.js rattrape.
const stockage = nom => ({
    getItem: k => window[nom].getItem(k),
    setItem: (k, v) => window[nom].setItem(k, v),
    removeItem: k => window[nom].removeItem(k)
});
const session = stockage('sessionStorage');

const R = (x, y, l, h, c) => `<rect${c ? ` class="${c}"` : ''} x="${x}" y="${y}" width="${l}" height="${h}"/>`;
const SPRITE = `<svg class="dedale-sprite" viewBox="0 0 14 16" aria-hidden="true" shape-rendering="crispEdges"><g class="dd-haut">${R(6, 0, 2, 2, 'dd-ant')}${R(6, 2, 2, 1)}${R(2, 3, 10, 6)}${R(3, 4, 8, 4, 'dd-v')}<g class="dd-regard"><g class="dd-yeux">${R(4, 5, 2, 2)}${R(8, 5, 2, 2)}</g></g>${R(6, 9, 2, 1)}${R(3, 10, 8, 4)}${R(6, 11, 2, 2, 'dd-coeur')}${R(1, 10, 2, 3)}${R(11, 10, 2, 3)}</g>${R(4, 14, 2, 2, 'dd-jg')}${R(8, 14, 2, 2, 'dd-jd')}</svg>`;
// « ! » et « ? » en 4 × 6, choisis par data-m.
const MARQUEUR = `<svg class="dedale-marqueur" viewBox="0 0 4 6" aria-hidden="true" shape-rendering="crispEdges"><g class="dd-ex">${R(1, 0, 2, 4)}${R(1, 5, 2, 1)}</g><g class="dd-qu">${R(1, 0, 2, 1)}${R(0, 1, 1, 1)}${R(3, 1, 1, 2)}${R(2, 3, 1, 1)}${R(2, 5, 1, 1)}</g></svg>`;

let m, racine, boite, bulle, robot, languette, annonce, compteur, texte, choix, pied;
let cibleSel = null, suivi = null, videoDedale = false, go, appui = 0;
const minuteurs = {};
const plus = (nom, fn, ms) => { clearTimeout(minuteurs[nom]); minuteurs[nom] = setTimeout(fn, ms); };
const premier = () => choix.querySelector('a, button');
const principal = () => choix.querySelector('.dedale-principal') ?? premier();
const defiler = c => c.scrollIntoView({ block: 'start', behavior: reduit() ? 'instant' : 'smooth' });

const EFFETS = {
    // En visite, Dédale sort d'abord par le bord ; un goto part aussitôt.
    naviguer: f => {
        const va = () => location.assign(scenario.pages[f.page]);
        if (m.etat.nom === 'depart') sortir(va); else va();
    },
    defiler: f => {
        const c = $(f.cible);
        if (c) { defiler(c); contour(c, 3000); }
    },
    video: f => {
        const b = $(f.cible)?.querySelector('.play-demo[data-video]');
        if (b) { videoDedale = true; b.click(); }
    },
    xp: () => {
        const s = d.createElement('span');
        s.className = 'dedale-xp';
        s.textContent = T.xp;
        s.setAttribute('aria-hidden', 'true');
        boite.append(s);
        setTimeout(() => s.remove(), 900);
    }
};

// Cible absente, nulle, masquée, ou canevas non rendu : étape sautée (6.5).
function utilisable(sel) {
    const c = $(sel), r = c?.getBoundingClientRect();
    return !!(r?.width && r.height) && getComputedStyle(c).visibility !== 'hidden'
        && [...c.querySelectorAll('canvas')].every(k => k.getClientRects().length > 0);
}

function construire() {
    racine = d.createElement('div');
    racine.className = 'dedale';
    racine.innerHTML = `<div class="dedale-boite"><div class="dedale-bulle" id="dedale-bulle" role="dialog" aria-label="Dédale" hidden><button type="button" class="dedale-x" aria-label="${T.fermer}">×</button><p class="dedale-compteur"></p><p class="dedale-texte"></p><div class="dedale-choix"></div><button type="button" class="dedale-pied"></button></div><button type="button" class="dedale-robot" style="transition:none" aria-label="${T.ouvrir}" aria-expanded="false" aria-controls="dedale-bulle">${MARQUEUR}${SPRITE}</button></div><button type="button" class="dedale-languette" aria-label="${T.afficher}" hidden>${SPRITE}</button><p class="dedale-annonce" aria-live="polite"></p>`;
    d.body.append(racine);
    const q = c => racine.querySelector(`.dedale-${c}`);
    [boite, bulle, robot, languette, annonce, compteur, texte, choix, pied] =
        ['boite', 'bulle', 'robot', 'languette', 'annonce', 'compteur', 'texte', 'choix', 'pied'].map(q);
    // Bouton qui déplie la bulle (aria-expanded) : ouverte, il la replie comme ×, et garde le focus (6.6).
    robot.onclick = () => { const o = bulle.hidden; agir({ type: o ? 'ouvrir' : 'fermer' }); if (o) premier()?.focus(); };
    languette.onclick = () => agir({ type: 'afficher' });
    q('x').onclick = () => agir({ type: 'fermer' });
    pied.onclick = () => agir(pied.ev);
    // Focus dans Dédale seulement (6.6), jamais de preventDefault.
    racine.addEventListener('keydown', e => {
        const k = touche(e, { dansDedale: true, dialogOuvert: !!$('dialog[open]') });
        if (k) agir({ type: k });
    });
}

// État inchangé : rien de redessiné ni de réannoncé (6.6).
function agir(ev) {
    const avant = m.etat, fx = m.envoyer(ev);
    if (m.etat !== avant) rendre();
    for (const f of fx) EFFETS[f.type](f);
}

function rendre() {
    const v = m.vue(), nom = m.etat.nom, ou = d.activeElement, garde = racine.contains(ou);
    racine.dataset.etat = nom;
    racine.dataset.m = m.marqueur();
    robot.setAttribute('aria-expanded', !!v);
    boite.hidden = nom === 'masque';
    languette.hidden = !boite.hidden;
    bulle.hidden = !v;
    if (v) {
        compteur.textContent = v.compteur ?? '';
        texte.textContent = v.texte;
        choix.replaceChildren(...v.boutons
            .filter(b => b.type !== 'video' || $(v.cible)?.querySelector('.play-demo[data-video]'))
            .map(creerBouton));
        pied.hidden = !v.pied;
        pied.textContent = v.pied?.label ?? '';
        pied.ev = v.pied?.ev;
        parler(v.texte);
    } else {
        clearTimeout(minuteurs.annonce);
        clearTimeout(minuteurs.parle);
        delete racine.dataset.parle;
        annonce.textContent = '';
    }
    // Focus perdu dans Dédale : au bouton principal, sinon à Dédale (6.6).
    if (garde && (!ou.isConnected || ou.closest('[hidden]'))) (v ? principal() : boite.hidden ? languette : robot)?.focus({ preventScroll: true });
    if (nom === 'fin') contour(null);
    else if (nom !== 'depart') suivre(nom === 'visite' ? v.cible : null);
    marges();
    placerBulle();
}

// Antenne qui clignote ; région live écrite 100 ms plus tard (6.6).
function parler(t) {
    racine.dataset.parle = '';
    plus('parle', () => delete racine.dataset.parle, 1200);
    annonce.textContent = '';
    plus('annonce', () => { annonce.textContent = t; }, 100);
}

function creerBouton(b) {
    const el = d.createElement(b.href ? 'a' : 'button');
    el.textContent = b.label;
    if (!b.href) el.type = 'button';
    else if (b.type === 'download') Object.assign(el, { href: b.href, download: '' });
    else Object.assign(el, { href: b.href, target: '_blank', rel: 'noopener' });
    if (b.type === 'next' || b.type === 'finish') el.className = 'dedale-principal';
    el.onclick = () => agir(b.ev);
    return el;
}

function bord(el) {
    const w = el.closest('.wrap') ?? el;
    return w.getBoundingClientRect().right - parseFloat(getComputedStyle(w).paddingRight);
}
// Marge droite : Dédale y tient, sinon rentre à moitié (6.4).
function marges() {
    const w = $('main .wrap'), l = d.documentElement.clientWidth, marge = w ? l - bord(w) : 0;
    racine.style.setProperty('--marge', `${marge}px`);
    // Largeur sans la barre de défilement, que 100vw compte.
    racine.style.setProperty('--l', `${l}px`);
    // --s, pas la largeur du robot : nulle tant que Dédale est effacé.
    racine.toggleAttribute('data-rentre', marge < parseFloat(getComputedStyle(racine).getPropertyValue('--s')));
}
function positionner(nom, x, y) {
    racine.dataset.mode = nom;
    racine.removeAttribute('data-dessous');
    boite.style.left = x == null ? '' : `${Math.round(x)}px`;
    boite.style.top = y == null ? '' : `${Math.round(y)}px`;
}
// En bas sous 720 px ou si la marge ne dépasse pas sprite + 24 px ; la page garde alors sous elle la place de la bulle (6.5).
function bas(c) {
    const v = !!c && (etroit() || d.documentElement.clientWidth - bord(c) < robot.offsetWidth + 24);
    d.documentElement.toggleAttribute('data-dedale-bas', v);
    return v;
}
function placer(c) {
    const libre = d.documentElement.clientWidth - bord(c), s = robot.offsetWidth;
    if (bas(c)) return positionner('bas');
    // Bas de la cible à l'écran : bulle dessous, Dédale remonte tant qu'elle dépasse.
    const r = c.getBoundingClientRect(), dessous = r.bottom <= innerHeight;
    positionner('cote', bord(c) + (libre - s) / 2 + scrollX, (dessous ? Math.min(r.bottom, innerHeight - 20 - bulle.offsetHeight) - robot.offsetHeight : r.top) + scrollY);
    racine.toggleAttribute('data-dessous', dessous);
}
// Bulle sous Dédale, ou bornée entre la barre et le bas de l'écran.
function placerBulle() {
    if (bulle.hidden || etroit() || racine.dataset.mode === 'bas') return racine.style.removeProperty('--bulle-y');
    if (racine.hasAttribute('data-dessous')) return racine.style.setProperty('--bulle-y', `${robot.offsetHeight + 12}px`);
    // Place d'arrivée de Dédale : pendant la marche, sa boîte est encore décalée.
    const y = boite.getBoundingClientRect().top - new DOMMatrix(getComputedStyle(boite).transform).f, haut = ($('header')?.getBoundingClientRect().bottom ?? 0) + 8;
    racine.style.setProperty('--bulle-y', `${Math.round(Math.max(haut, Math.min(y, innerHeight - bulle.offsetHeight - 8)) - y)}px`);
}

// Marche (FLIP, 400 ms en CSS), instantanée en mouvement réduit.
function aller(appliquer, deja) {
    const a = boite.getBoundingClientRect();
    appliquer();
    // Vers une cible : s'il y est déjà ou y marche, rien n'est coupé ni relancé.
    const p = boite.getBoundingClientRect();
    if (deja && a.left === p.left && a.top === p.top) return placerBulle();
    boite.style.transition = 'none';
    boite.style.transform = '';
    placerBulle();
    const b = boite.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
    if (reduit() || !a.width || (!dx && !dy)) return (boite.style.transition = '');
    boite.style.transform = `translate(${dx}px, ${dy}px)`;
    void boite.offsetWidth;
    boite.style.transition = boite.style.transform = '';
    racine.dataset.marche = '';
    plus('marche', () => delete racine.dataset.marche, 400);
}

// Contour, défilement, marche à scrollend (repli 600 ms), suivi (6.5).
function suivre(sel) {
    if (sel === cibleSel) return;
    cibleSel = sel;
    suivi = suivi?.disconnect();
    removeEventListener('scrollend', go);
    // Fiche empilée (820 px et moins, projets.css) : défilée jusqu'à son texte, que la bulle cacherait sous l'image (6.5).
    const c = sel && $(sel), y = scrollY, v = c && (vrai('(max-width: 820px)') && c.querySelector('.project-body') || c);
    contour(c);
    bas(c);
    if (!c) return aller(() => positionner('repos'));
    defiler(v);
    // Repli en plein défilement, ou avant son premier pas (page occupée, cible pas en place) : scrollend replace encore, une fois.
    go = e => {
        const t = v.getBoundingClientRect().top - parseFloat(getComputedStyle(d.documentElement).scrollPaddingTop);
        if (e || scrollY === y && (t * t < 4 || (t > 0 ? scrollY + innerHeight > d.documentElement.scrollHeight - 2 : !scrollY))) removeEventListener('scrollend', go);
        clearTimeout(minuteurs.defile);
        if (cibleSel !== sel) return;
        aller(() => placer(c), 1);
        suivi ||= new ResizeObserver(replacer);
        suivi.observe(c);
        suivi.observe(d.documentElement);
    };
    if (reduit()) return go();
    addEventListener('scrollend', go);
    plus('defile', go, 600);
}

// Dédale arrivé et sa bulle, replacés (fenêtre, page ou cible changées).
function replacer() {
    const c = suivi && $(cibleSel);
    if (c) placer(c);
    placerBulle();
}

function contour(c, ms) {
    clearTimeout(minuteurs.contour);
    $('.dedale-cible')?.classList.remove('dedale-cible');
    if (!c) return;
    c.classList.add('dedale-cible');
    if (ms) plus('contour', () => c.classList.remove('dedale-cible'), ms);
}

function sortir(fn) {
    if (reduit()) return fn();
    racine.dataset.sortie = '';
    setTimeout(fn, 200);
}

// Effacé : menu mobile, lightbox, focus dans le formulaire sous 720 px (6.4).
function effacer(tenu) {
    const etait = racine.hasAttribute('data-efface');
    // Jamais réaffiché pendant un appui, ni dans focusin (tenu) : le clic tomberait sur la bulle. Réaffiché : replacé, ses mesures étaient nulles.
    if (!racine.toggleAttribute('data-efface', !!($('.nav-links.open, dialog[open]') || etroit() && (d.activeElement?.closest('form') || (appui || tenu) && etait))) && etait) replacer();
}

// Regard : 1 pixel vers le pointeur, une fois par image au plus (6.3).
function regard() {
    if (!vrai('(pointer: fine)') || reduit()) return;
    const yeux = robot.querySelector('.dd-regard'), pas = v => Math.abs(v) > 24 ? Math.sign(v) : 0;
    let x = 0, y = 0, prevu = 0;
    addEventListener('pointermove', e => {
        x = e.clientX;
        y = e.clientY;
        prevu ||= requestAnimationFrame(() => {
            prevu = 0;
            const r = robot.getBoundingClientRect();
            yeux.style.transform = `translate(${pas(x - r.left - r.width / 2)}px, ${pas(y - r.top - r.height / 3)}px)`;
        });
    }, { passive: true });
}

// Chargement ou cache d'historique : Dédale entre par le bord si la visite reprend.
function reprise() {
    delete racine.dataset.sortie;
    cibleSel = null;
    suivi = suivi?.disconnect();
    contour(null);
    const fx = m.reprendre(), visite = m.etat.nom === 'visite';
    if (visite && !reduit()) {
        boite.style.transition = 'none';
        boite.style.transform = 'translateX(100vw)';
    }
    aller(() => positionner('repos'));
    rendre();
    for (const f of fx) EFFETS[f.type](f);
    if (visite) principal()?.focus({ preventScroll: true });
}

let lance = false;
async function init() {
    if (lance) return;
    lance = true;
    const feuille = await new Promise(fin => {
        const l = d.createElement('link');
        l.rel = 'stylesheet';
        l.href = new URL('../../css/dedale.css', import.meta.url);
        l.onload = () => fin(true);
        l.onerror = () => fin(false);
        d.head.append(l);
    });
    if (!feuille) return;
    m = creerMachine({ scenario, page, local: stockage('localStorage'), session, utilisable });
    construire();
    regard();
    effacer();
    new MutationObserver(() => effacer()).observe(d.body, { subtree: true, attributes: true, attributeFilter: ['class', 'open'] });
    // Un toucher donne le focus entre mousedown et click, pointeur déjà relâché : focusin cache, ne réaffiche jamais.
    addEventListener('focusin', () => effacer(1));
    addEventListener('focusout', () => setTimeout(effacer));
    for (const [t, v] of [['down', 1], ['up', 0], ['cancel', 0]]) addEventListener('pointer' + t, () => { appui = v; setTimeout(effacer); }, true);
    addEventListener('resize', () => { marges(); effacer(); replacer(); });
    // Lightbox fermée après « Voir la démo » : focus à Suivant (6.6).
    $('dialog')?.addEventListener('close', () => {
        if (videoDedale) setTimeout(() => principal()?.focus());
        videoDedale = false;
    });
    addEventListener('pageshow', e => { if (e.persisted) reprise(); });
    reprise();
    // Premier rangement sans transition : Dédale ne glisse pas sur le texte.
    void robot.offsetWidth;
    robot.style.transition = '';
}

// Visite ou goto en attente : tout de suite ; sinon après load (6.2).
if (page) {
    if (lire(session, CLES.visite) || lire(session, CLES.goto)) init();
    else {
        const ensuite = () => window.requestIdleCallback ? requestIdleCallback(init, { timeout: 2000 }) : setTimeout(init, 0);
        if (d.readyState === 'complete') ensuite(); else addEventListener('load', ensuite, { once: true });
    }
}
