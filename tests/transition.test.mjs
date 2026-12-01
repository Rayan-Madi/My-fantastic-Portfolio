import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { loadPage, byTag, byClass, text, readText } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';

const BASE = 'assets/css/base.css';

test('base.css : transition entre documents, déclarée une fois, seulement sans mouvement réduit', () => {
    const src = readText(BASE);
    assert.equal(src.match(/@view-transition/g)?.length, 1);
    assert.match(src, /@media \(prefers-reduced-motion: no-preference\) \{\s*@view-transition \{ navigation: auto; \}\s*\}/);
});

test('base.css : pas de fondu général, seule la vignette se transforme, en 350 ms au plus et en courbe', () => {
    const r = loadCSS(BASE);
    for (const s of ['::view-transition-old(root)', '::view-transition-new(root)']) assert.equal(rulesFor(r, s, { media: null })[0]?.decls.animation, 'none', s);
    const g = rulesFor(r, '::view-transition-group(proj)', { media: null })[0]?.decls ?? {};
    const duree = parseFloat(g['animation-duration']);
    assert.ok(duree > 0 && duree <= .35, `durée ${g['animation-duration']}`);
    assert.notEqual(g['animation-timing-function'] ?? 'linear', 'linear', 'jamais à vitesse constante');
});

// Promesse ready factice : dit si un rejet a été prévu (catch, ou then à deux arguments). Une transition sautée ou
// abandonnée la rejette ; sans suite prévue, Edge écrit une erreur dans la console de la page (mesuré, tâche 9).
const pret = () => ({ prevue: false, catch() { this.prevue = true; return this; }, then(ok, ko) { if (ko) this.prevue = true; return this; } });
const sautable = plus => ({ ready: pret(), sauts: 0, skipTransition() { this.sauts++; }, ...plus });

// Script en ligne du <head> de Projets, exécuté avec une fiche AITHAN factice.
const tete = () => byTag(byTag(loadPage('mesprojets.html'), 'head')[0], 'script').filter(s => !s.attrs.src).map(text).join('\n');
function arrivee(hash, { transition = true, src = tete() } = {}) {
    const ecoutes = {}, media = { style: {} };
    const fiche = { classes: new Set(['project-section', 'reveal']), style: {}, querySelector: s => s === '.project-media' ? media : null };
    fiche.classList = { add: c => fiche.classes.add(c) };
    // Chaque défilement demandé, avec l'état de la fiche à ce moment-là.
    fiche.defilements = [];
    fiche.scrollIntoView = o => fiche.defilements.push({ behavior: o?.behavior, apparue: fiche.classes.has('in') && fiche.style.transition === 'none' });
    let finir;
    const vt = transition ? sautable({ finished: new Promise(r => { finir = r; }) }) : null;
    runInNewContext(src, {
        document: { documentElement: { classList: { add() {} } }, getElementById: id => id === 'aithan' ? fiche : null },
        location: { hash },
        addEventListener: (t, f) => { ecoutes[t] = f; }
    });
    assert.equal(typeof ecoutes.pagereveal, 'function', 'écoute pagereveal posée dans le <head>');
    ecoutes.pagereveal({ viewTransition: vt });
    return { media, fiche, vt, ecoutes, finir: () => finir() };
}

test('arrivée sur une fiche : son image prend le nom proj, la fiche est visible tout de suite, tout est rendu à la fin', async () => {
    const a = arrivee('#aithan');
    assert.equal(a.media.style.viewTransitionName, 'proj');
    assert.ok(a.fiche.classes.has('in'), '.in posée, sinon .js .reveal la cache pendant la transition');
    assert.equal(a.fiche.style.transition, 'none', 'pas de fondu de .reveal pendant la transition');
    assert.equal(a.vt.sauts, 0);
    assert.equal(JSON.stringify(a.fiche.defilements), JSON.stringify([{ behavior: 'instant', apparue: true }]), 'fiche amenée à sa place avant le premier rendu, sans le décalage de .reveal');
    assert.ok(a.vt.ready.prevue, 'rejet de ready prévu : une transition abandonnée en route ne laisse aucune erreur');
    a.finir();
    await new Promise(r => setImmediate(r));
    assert.deepEqual([a.media.style.viewTransitionName, a.fiche.style.transition], ['', '']);
});

test('arrivée sans fiche visée (menu, ancre inconnue) : transition sautée ; sans transition : rien', () => {
    for (const hash of ['', '#inconnu']) {
        const { vt } = arrivee(hash);
        assert.deepEqual([vt.sauts, vt.ready.prevue], [1, true], `« ${hash} » : sautée, rejet de ready prévu`);
    }
    const sans = arrivee('#aithan', { transition: false });
    assert.equal(sans.media.style.viewTransitionName, undefined);
    assert.equal(sans.fiche.defilements.length, 0, 'sans transition, le navigateur mène à l’ancre comme avant');
});

test('témoin : écoute posée sur pageshow (trop tard, après le premier rendu), le test le voit', () => {
    const src = tete().replace("'pagereveal'", "'pageshow'");
    assert.notEqual(src, tete(), 'le défaut doit modifier le script du <head>');
    assert.throws(() => arrivee('#aithan', { src }), /pagereveal/);
});

test('départ de Projets : jamais de transition (elle est sautée, rejet de ready prévu) ; sans transition : rien', () => {
    const { ecoutes } = arrivee('#aithan');
    assert.equal(typeof ecoutes.pageswap, 'function', 'écoute pageswap posée dans le <head>');
    const vt = sautable();
    ecoutes.pageswap({ viewTransition: vt });
    assert.deepEqual([vt.sauts, vt.ready.prevue], [1, true]);
    ecoutes.pageswap({ viewTransition: null });
});

// La règle de base.css ne suffit pas à la page d'arrivée : mesuré dans Edge, la transition était abandonnée une fois
// sur trois (« ViewTransition opt-in disabled »), la feuille n'étant pas encore appliquée quand Edge décide.
const REGLE = /^\s*@media \(prefers-reduced-motion: no-preference\) \{\s*@view-transition \{ navigation: auto; \}\s*\}\s*$/;
test('Projets, page d\'arrivée : la règle @view-transition est aussi dans le <head>, en ligne, avant tout script et toute feuille', () => {
    const head = byTag(loadPage('mesprojets.html'), 'head')[0];
    const styles = byTag(head, 'style');
    assert.equal(styles.length, 1);
    assert.match(text(styles[0]), REGLE);
    const ordre = head.children.filter(n => ['style', 'script'].includes(n.tag) || n.attrs?.rel === 'stylesheet');
    assert.equal(ordre[0], styles[0], 'la règle en premier');
    for (const p of ['index.html', 'contact.html']) assert.doesNotMatch(readText(p), /@view-transition/, `${p} : pas une page d'arrivée`);
});

test('Contact : hors des transitions (navigation: none dans contact.css, liée après base.css) ; les autres feuilles ne la retirent pas', () => {
    const css = readText('assets/css/contact.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const i = css.indexOf('@view-transition { navigation: none; }');
    assert.ok(i >= 0, 'règle absente de contact.css');
    assert.equal(css.slice(0, i).split('{').length, css.slice(0, i).split('}').length, 'hors de tout bloc : elle vaut sans condition');
    const feuilles = p => byTag(loadPage(p), 'link').filter(l => l.attrs.rel === 'stylesheet').map(l => l.attrs.href);
    const c = feuilles('contact.html');
    assert.ok(c.includes(BASE) && c.indexOf('assets/css/contact.css') > c.indexOf(BASE), c.join(', '));
    for (const p of ['index.html', 'mesprojets.html']) {
        assert.ok(feuilles(p).includes(BASE), p);
        for (const href of feuilles(p).filter(h => h.startsWith('assets/'))) assert.doesNotMatch(readText(href), /navigation:\s*none/, href);
    }
});

test('Projets : <link rel="expect" blocking="render"> sur la dernière fiche que vise une vignette de l\'accueil', () => {
    const head = byTag(loadPage('mesprojets.html'), 'head')[0];
    const attendus = byTag(head, 'link').filter(l => l.attrs.rel === 'expect');
    assert.equal(attendus.length, 1);
    assert.equal(attendus[0].attrs.blocking, 'render');
    const visees = byClass(loadPage('index.html'), 'project-card').map(c => c.attrs['data-project']);
    const derniere = byClass(loadPage('mesprojets.html'), 'project-section').map(f => f.attrs.id).filter(id => visees.includes(id)).at(-1);
    assert.equal(attendus[0].attrs.href, `#${derniere}`);
});

test('vignettes.js : chargé par l\'accueil seul, en script classique après ui.js', () => {
    const sources = p => byTag(loadPage(p), 'script').map(s => s.attrs.src).filter(Boolean);
    const a = sources('index.html');
    assert.ok(a.indexOf('assets/js/vignettes.js') > a.indexOf('assets/js/ui.js') && a.includes('assets/js/ui.js'), a.join(', '));
    assert.equal(byTag(loadPage('index.html'), 'script').find(s => s.attrs.src === 'assets/js/vignettes.js').attrs.type, undefined);
    for (const p of ['mesprojets.html', 'contact.html']) assert.ok(!sources(p).includes('assets/js/vignettes.js'), p);
});
