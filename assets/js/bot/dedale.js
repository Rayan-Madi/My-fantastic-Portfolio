// Dédale, interface (6) : machine.js décide, ce fichier montre.
import { creerMachine, touche, lire, CLES } from './machine.js';
import { scenario } from './scenario.js';

const d = document, T = scenario.textes, page = d.body.dataset.page;
const vrai = q => matchMedia(q).matches;
const reduit = () => vrai('(prefers-reduced-motion: reduce)');
const etroit = () => vrai('(max-width: 720px)');
const $ = s => d.querySelector(s);
// Accès refusé : lève dans l'appel, machine.js rattrape.
const stockage = nom => ({
    getItem: k => window[nom].getItem(k),
    setItem: (k, v) => window[nom].setItem(k, v),
    removeItem: k => window[nom].removeItem(k)
});
const session = stockage('sessionStorage');

const R = (x, y, l, h, c) => `<rect${c ? ` class="${c}"` : ''} x="${x}" y="${y}" width="${l}" height="${h}"/>`;
// Robot 14 × 16 (6.3).
const SPRITE = `<svg class="dedale-sprite" viewBox="0 0 14 16" aria-hidden="true" shape-rendering="crispEdges"><g class="dd-haut">${R(6, 0, 2, 2, 'dd-ant')}${R(6, 2, 2, 1)}${R(2, 3, 10, 6)}${R(3, 4, 8, 4, 'dd-v')}<g class="dd-regard"><g class="dd-yeux">${R(4, 5, 2, 2)}${R(8, 5, 2, 2)}</g></g>${R(6, 9, 2, 1)}${R(3, 10, 8, 4)}${R(6, 11, 2, 2, 'dd-coeur')}${R(1, 10, 2, 3)}${R(11, 10, 2, 3)}</g>${R(4, 14, 2, 2, 'dd-jg')}${R(8, 14, 2, 2, 'dd-jd')}</svg>`;
// « ! » et « ? » en 4 × 6, choisis par data-m.
const MARQUEUR = `<svg class="dedale-marqueur" viewBox="0 0 4 6" aria-hidden="true" shape-rendering="crispEdges"><g class="dd-ex">${R(1, 0, 2, 4)}${R(1, 5, 2, 1)}</g><g class="dd-qu">${R(1, 0, 2, 1)}${R(0, 1, 1, 1)}${R(3, 1, 1, 2)}${R(2, 3, 1, 1)}${R(2, 5, 1, 1)}</g></svg>`;

let m, racine, boite, bulle, robot, languette, annonce, compteur, texte, choix, pied;
const minuteurs = {};
const plus = (nom, fn, ms) => { clearTimeout(minuteurs[nom]); minuteurs[nom] = setTimeout(fn, ms); };
const premier = () => choix.querySelector('a, button');
const principal = () => choix.querySelector('.dedale-principal') ?? premier();
const EFFETS = {};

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
    robot.onclick = () => { agir({ type: 'ouvrir' }); (m.etat.nom === 'menu' ? premier() : principal())?.focus(); };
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
    for (const f of fx) EFFETS[f.type]?.(f);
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
    } else annonce.textContent = '';
    // Focus perdu dans Dédale : au bouton principal, sinon à Dédale (6.6).
    if (garde && (!ou.isConnected || ou.closest('[hidden]'))) (v ? principal() : boite.hidden ? languette : robot)?.focus({ preventScroll: true });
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

// Bord droit du contenu du .wrap de el.
function bord(el) {
    const w = el.closest('.wrap') ?? el;
    return w.getBoundingClientRect().right - parseFloat(getComputedStyle(w).paddingRight);
}
// Marge droite : Dédale y tient, sinon rentre à moitié (6.4).
function marges() {
    const w = $('main .wrap'), marge = w ? d.documentElement.clientWidth - bord(w) : 0;
    racine.style.setProperty('--marge', `${marge}px`);
    // --s, pas la largeur du robot : nulle tant que Dédale est effacé.
    racine.toggleAttribute('data-rentre', marge < parseFloat(getComputedStyle(racine).getPropertyValue('--s')));
}
function positionner(nom, x, y) {
    racine.dataset.mode = nom;
    racine.removeAttribute('data-dessous');
    boite.style.left = x == null ? '' : `${Math.round(x)}px`;
    boite.style.top = y == null ? '' : `${Math.round(y)}px`;
}
// Bulle bornée entre la barre et le bas de l'écran.
function placerBulle() {
    if (bulle.hidden || etroit() || racine.dataset.mode === 'bas') return racine.style.removeProperty('--bulle-y');
    const b = boite.getBoundingClientRect(), haut = ($('header')?.getBoundingClientRect().bottom ?? 0) + 8;
    racine.style.setProperty('--bulle-y', `${Math.round(Math.max(haut, Math.min(b.top, innerHeight - bulle.offsetHeight - 8)) - b.top)}px`);
}

// Effacé : menu mobile, lightbox, champ focalisé sous 720 px (6.4).
function effacer() {
    const champ = !!d.activeElement?.matches('input, textarea, select');
    racine.toggleAttribute('data-efface', !!$('.nav-links.open, dialog[open]') || (etroit() && champ));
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

function reprise() {
    m.reprendre();
    positionner('repos');
    rendre();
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
    new MutationObserver(effacer).observe(d.body, { subtree: true, attributes: true, attributeFilter: ['class', 'open'] });
    addEventListener('focusin', effacer);
    addEventListener('focusout', () => setTimeout(effacer));
    addEventListener('resize', () => { marges(); placerBulle(); effacer(); });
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
