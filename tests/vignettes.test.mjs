import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readText, loadPage, byClass, all, hasClass } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';

export const APERCUS = { sniper: 'assets/video/sniper.mp4', aithan: 'assets/video/aithan.mp4', battle: 'assets/video/battle-of-roles.mp4' };

// Accueil factice : quatre vignettes (data-preview pour celles qui ont une démo),
// écouteurs de document et de window, horloge manuelle, matchMedia réglable.
export function accueil({ media = {}, saveData, src = readText('assets/js/vignettes.js') } = {}) {
    const ecoute = o => Object.assign(o, {
        l: {},
        addEventListener(t, f) { (this.l[t] ??= []).push(f); },
        emettre(t, e = {}) { for (const f of this.l[t] ?? []) f(e); }
    });
    const cartes = ['sniper', 'aithan', 'femed', 'battle'].map(id => {
        const cover = { enfants: [], append(v) { this.enfants.push(v); v.parent = this; } };
        const c = ecoute({ dataset: { project: id }, style: { viewTransitionName: '' }, cover });
        if (APERCUS[id]) c.dataset.preview = APERCUS[id];
        c.querySelector = s => s === '.project-cover' ? cover : null;
        c.closest = s => s === '.project-card[data-project]' ? c : null;
        return c;
    });
    const document = ecoute({
        querySelectorAll: s => ({ '.project-card': cartes, '.project-card[data-preview]': cartes.filter(c => c.dataset.preview) })[s] ?? [],
        // Vidéo factice : journal de ce qui l'arrête (pause, source retirée, load qui coupe le téléchargement, retrait).
        createElement: tag => ({
            tagName: tag.toUpperCase(), attrs: {}, journal: [],
            setAttribute(k, v) { this.attrs[k] = String(v); },
            removeAttribute(k) { delete this.attrs[k]; if (k === 'src') this.src = ''; this.journal.push(`removeAttribute ${k}`); },
            play() { this.lecture = true; return Promise.resolve(); },
            pause() { this.lecture = false; this.journal.push('pause'); },
            load() { this.journal.push(`load src=${JSON.stringify(this.src)}`); },
            remove() { this.journal.push('remove'); if (!this.parent) return; this.parent.enfants = this.parent.enfants.filter(x => x !== this); this.parent = null; }
        })
    });
    const fenetre = ecoute({});
    const requetes = { '(hover: hover) and (pointer: fine)': true, '(prefers-reduced-motion: reduce)': false, ...media };
    const file = [];
    let maintenant = 0;
    runInNewContext(src, {
        document, URL,
        addEventListener: (t, f) => fenetre.addEventListener(t, f),
        matchMedia: q => ({ matches: !!requetes[q] }),
        navigator: saveData === undefined ? {} : { connection: { saveData } },
        setTimeout: (f, ms) => file.push({ f, t: maintenant + ms }),
        clearTimeout: n => { if (file[n - 1]) file[n - 1].f = null; }
    });
    const avancer = ms => { maintenant += ms; for (const m of file) if (m.f && m.t <= maintenant) { const f = m.f; m.f = null; f(); } };
    return { cartes, document, fenetre, avancer };
}
// Promesse ready factice : dit si un rejet a été prévu (catch, ou then à deux arguments). Une transition sautée ou
// abandonnée la rejette ; sans suite prévue, Edge écrit une erreur dans la console de la page (mesuré, tâche 9).
const pret = () => ({ prevue: false, catch() { this.prevue = true; return this; }, then(ok, ko) { if (ko) this.prevue = true; return this; } });
const transition = () => ({ ready: pret(), sauts: 0, skipTransition() { this.sauts++; } });
const depart = url => ({ viewTransition: transition(), activation: { entry: { url } } });

test('vignette cliquée vers sa fiche : le nom proj sur elle seule, quelle que soit la forme de l\'adresse', () => {
    for (const url of ['https://madirayanportfolio.netlify.app/mesprojets#aithan', 'http://127.0.0.1:4173/mesprojets.html#aithan', 'https://rayan-madi.github.io/My-fantastic-Portfolio/mesprojets.html#aithan']) {
        const a = accueil();
        a.document.emettre('click', { target: a.cartes[1] });
        const e = depart(url);
        a.fenetre.emettre('pageswap', e);
        assert.deepEqual(a.cartes.map(c => c.style.viewTransitionName), ['', 'proj', '', ''], url);
        assert.equal(e.viewTransition.sauts, 0, url);
        assert.ok(e.viewTransition.ready.prevue, 'rejet de ready prévu : une transition abandonnée en route ne laisse aucune erreur');
    }
});

test('navigation qui ne part pas de la vignette de la fiche visée : transition sautée, aucun nom', () => {
    for (const [cas, carte, url] of [
        ['autre vignette', 0, 'http://x/mesprojets#battle'],
        ['clic hors vignette (menu, galaxie)', null, 'http://x/mesprojets#sniper'],
        ['autre page', 0, 'http://x/contact'],
        ['Projets sans fiche', 0, 'http://x/mesprojets']
    ]) {
        const a = accueil();
        a.document.emettre('click', { target: carte === null ? { closest: () => null } : a.cartes[carte] });
        const e = depart(url);
        a.fenetre.emettre('pageswap', e);
        assert.deepEqual([e.viewTransition.sauts, e.viewTransition.ready.prevue], [1, true], `${cas} : sautée, rejet de ready prévu`);
        assert.ok(a.cartes.every(c => c.style.viewTransitionName === ''), cas);
    }
});

test('sans transition (mouvement réduit, navigateur sans l\'API) : rien ne change', () => {
    const a = accueil();
    a.document.emettre('click', { target: a.cartes[0] });
    a.fenetre.emettre('pageswap', { viewTransition: null, activation: { entry: { url: 'http://x/mesprojets#sniper' } } });
    assert.equal(a.cartes[0].style.viewTransitionName, '');
});

test('retour depuis le cache d\'historique : le nom est retiré (pageshow)', () => {
    const a = accueil();
    a.document.emettre('click', { target: a.cartes[0] });
    a.fenetre.emettre('pageswap', depart('http://x/mesprojets#sniper'));
    assert.equal(a.cartes[0].style.viewTransitionName, 'proj');
    a.fenetre.emettre('pageshow', { persisted: true });
    assert.equal(a.cartes[0].style.viewTransitionName, '');
});

// pageshow suit aussi le premier chargement (persisted: false), parfois après un clic fait pendant que la page charge.
test('vignette cliquée pendant le chargement de l\'accueil : le pageshow du chargement ne fait pas oublier le clic', () => {
    const a = accueil();
    a.document.emettre('click', { target: a.cartes[2] });
    a.fenetre.emettre('pageshow', { persisted: false });
    const e = depart('http://x/mesprojets#femed');
    a.fenetre.emettre('pageswap', e);
    assert.deepEqual([e.viewTransition.sauts, a.cartes[2].style.viewTransitionName], [0, 'proj']);
});

// Page rendue par le cache d'historique : le script garde sa mémoire. Sans oubli du clic, le bouton Suivant du
// navigateur relancerait la transition, et la fiche serait amenée à sa place contre la position que le navigateur rétablit.
test('retour depuis le cache d\'historique, puis Suivant vers la même fiche : le clic est oublié, pas de transition', () => {
    const a = accueil();
    a.document.emettre('click', { target: a.cartes[0] });
    a.fenetre.emettre('pageswap', depart('http://x/mesprojets#sniper'));
    a.fenetre.emettre('pageshow', { persisted: true });
    const e = depart('http://x/mesprojets#sniper');
    a.fenetre.emettre('pageswap', e);
    assert.deepEqual([e.viewTransition.sauts, a.cartes[0].style.viewTransitionName], [1, '']);
});

test('survol de 150 ms : vidéo muette en boucle sur la vignette, retirée à la sortie', () => {
    const a = accueil(), c = a.cartes[0];
    c.emettre('mouseenter');
    a.avancer(149);
    assert.equal(c.cover.enfants.length, 0, 'rien avant 150 ms');
    a.avancer(1);
    const [v] = c.cover.enfants;
    assert.ok(v, 'vidéo posée à 150 ms');
    assert.deepEqual([v.tagName, v.className, v.src, v.muted, v.loop, v.playsInline, v.lecture], ['VIDEO', 'project-preview', APERCUS.sniper, true, true, true, true]);
    assert.deepEqual(v.attrs, { muted: '', loop: '', playsinline: '', 'aria-hidden': 'true' });
    c.emettre('mouseleave');
    assert.equal(c.cover.enfants.length, 0, 'retirée à la sortie');
});

test('sortie avant 150 ms : aucune vidéo', () => {
    const a = accueil(), c = a.cartes[3];
    c.emettre('mouseenter');
    a.avancer(100);
    c.emettre('mouseleave');
    a.avancer(500);
    assert.equal(c.cover.enfants.length, 0);
});

test('vignette dont la fiche n\'a pas de démo (FEMED) : aucun aperçu', () => {
    const a = accueil();
    assert.equal(a.cartes[2].l.mouseenter, undefined);
});

test('pas d\'aperçu sans survol fin, en mouvement réduit ou en économie de données ; sans navigator.connection, aperçu', () => {
    for (const [cas, options, attendu] of [
        ['écran tactile', { media: { '(hover: hover) and (pointer: fine)': false } }, 0],
        ['mouvement réduit', { media: { '(prefers-reduced-motion: reduce)': true } }, 0],
        ['économie de données', { saveData: true }, 0],
        ['saveData à false', { saveData: false }, 1],
        ['sans navigator.connection (Safari, Firefox)', {}, 1]
    ]) {
        const a = accueil(options);
        a.cartes[0].emettre('mouseenter');
        a.avancer(150);
        assert.equal(a.cartes[0].cover.enfants.length, attendu, cas);
    }
});

test('data-preview des vignettes = data-video de leur fiche (la fiche reste la source de vérité)', () => {
    const fiches = Object.fromEntries(byClass(loadPage('mesprojets.html'), 'project-section')
        .map(f => [f.attrs.id, all(f, n => hasClass(n, 'play-demo'))[0]?.attrs['data-video'] ?? null]));
    const cartes = byClass(loadPage('index.html'), 'project-card').map(c => [c.attrs['data-project'], c.attrs['data-preview'] ?? null]);
    assert.deepEqual(cartes, cartes.map(([id]) => [id, fiches[id]]));
    assert.deepEqual(Object.fromEntries(cartes.filter(([, v]) => v)), APERCUS);
});

test('accueil.css : l\'aperçu couvre l\'image, sous le dégradé et le titre', () => {
    const d = rulesFor(loadCSS('assets/css/accueil.css'), '.project-preview', { media: null })[0]?.decls ?? {};
    assert.deepEqual([d.position, d.inset, d.width, d.height, d['object-fit']], ['absolute', '0', '100%', '100%', 'cover']);
    assert.equal(d['z-index'], undefined, 'pas de z-index : le dégradé et le titre restent dessus');
});

// Revue finale du lot 4 (C5) : à la sortie, la vidéo n'était que retirée de la page ; le navigateur n'arrêtait son
// téléchargement que quelques secondes plus tard, et un survol bref sur une connexion lente tirait encore des données.
test('sortie : l\'aperçu est arrêté et son téléchargement coupé (pause, source retirée, load), puis retiré', () => {
    const a = accueil(), c = a.cartes[1];
    c.emettre('mouseenter');
    a.avancer(150);
    const [v] = c.cover.enfants;
    c.emettre('mouseleave');
    assert.equal(c.cover.enfants.length, 0);
    assert.deepEqual([v.journal, v.lecture, v.src], [['pause', 'removeAttribute src', 'load src=""', 'remove'], false, '']);
});

// Revue finale du lot 4 (E-08) : après un vrai retour par le cache d'historique, l'aperçu de la vignette cliquée était
// encore sur elle et en lecture, jusqu'au prochain mouvement du pointeur. pageshow (persisted) l'arrête et le retire,
// comme à la sortie, et annule un aperçu encore en attente.
test('retour depuis le cache d\'historique : aperçu posé arrêté et retiré, aperçu en attente annulé ; pas au premier chargement', () => {
    const a = accueil(), [c, d] = [a.cartes[0], a.cartes[3]];
    c.emettre('mouseenter');
    a.avancer(150);
    const [v] = c.cover.enfants;
    a.fenetre.emettre('pageshow', { persisted: false });
    assert.equal(c.cover.enfants.length, 1, 'premier chargement : rien ne change');
    d.emettre('mouseenter');
    a.fenetre.emettre('pageshow', { persisted: true });
    assert.equal(c.cover.enfants.length, 0, 'aperçu retiré');
    assert.deepEqual([v.journal, v.lecture], [['pause', 'removeAttribute src', 'load src=""', 'remove'], false], 'arrêté comme à la sortie');
    a.avancer(500);
    assert.equal(d.cover.enfants.length, 0, 'aperçu en attente annulé');
    c.emettre('mouseenter');
    a.avancer(150);
    assert.equal(c.cover.enfants.length, 1, 'un nouveau survol remet un aperçu');
});
