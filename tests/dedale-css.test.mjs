import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readText } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';
import { specificity } from './helpers/cascade.mjs';
import { rgb, contraste } from './helpers/couleurs.mjs';

const CSS = 'assets/css/dedale.css';
const regles = loadCSS(CSS);
const ETROIT = '(max-width: 720px)', REDUIT = 'prefers-reduced-motion: reduce';
const d = (sel, prop, media = null) => rulesFor(regles, sel, { media })[0]?.decls[prop];
const racine = loadCSS('assets/css/base.css').find(r => r.selectors.includes(':root')).decls;
// Taille en px lue dans font-size ou dans le raccourci font (la graisse n'en est pas une).
const taillePx = decls => Number((decls['font-size'] ?? decls.font ?? '').match(/(\d+(?:\.\d+)?)px/)?.[1] ?? NaN);
const secondes = v => { const m = /(-?\d*\.?\d+)(m?s)\b/.exec(v ?? ''); return m ? Number(m[1]) / (m[2] === 'ms' ? 1000 : 1) : NaN; };

test('sprite 14 × 16 : échelle 4 sur ordinateur (56 × 64), 3 sous 720 px (42 × 48)', () => {
    assert.deepEqual([d('.dedale', '--s'), d('.dedale', '--u')], ['56px', '4px']);
    assert.deepEqual([d('.dedale', '--s', ETROIT), d('.dedale', '--u', ETROIT)], ['42px', '3px']);
    for (const m of [null, ETROIT]) assert.equal(parseFloat(d('.dedale', '--s', m)), 14 * parseFloat(d('.dedale', '--u', m)));
    assert.deepEqual([d('.dedale-robot', 'width'), d('.dedale-robot', 'height')], ['var(--s)', 'calc(16 * var(--u))']);
    assert.deepEqual([d('.dedale-marqueur', 'width'), d('.dedale-marqueur', 'height')], ['calc(4 * var(--u))', 'calc(6 * var(--u))']);
});

test('couleurs : corps --muted, visière --line, yeux --cyan, antenne et cœur --accent, rien en dur', () => {
    assert.equal(d('.dedale-sprite', 'fill'), 'var(--muted)');
    assert.equal(d('.dd-v', 'fill'), 'var(--line)');
    assert.equal(d('.dd-yeux', 'fill'), 'var(--cyan)');
    assert.equal(d('.dd-ant', 'fill'), 'var(--accent)');
    assert.equal(d('.dd-coeur', 'fill'), 'var(--accent)');
    assert.deepEqual([racine['--muted'], racine['--line'], racine['--cyan']], ['#8b95a3', '#2a3038', '#35d6e8']);
});

test('marqueur : jaune #f5c542, 11:1 au moins sur le fond ; « ! », « ? » ou rien selon data-m', () => {
    assert.equal(d('.dedale-marqueur', 'fill'), '#f5c542');
    assert.ok(contraste(rgb('#f5c542'), rgb(racine['--bg'])) >= 11);
    assert.equal(d('.dedale-marqueur g', 'display'), 'none');
    assert.equal(d('.dedale[data-m="!"] .dd-ex', 'display'), 'inline');
    assert.equal(d('.dedale[data-m="?"] .dd-qu', 'display'), 'inline');
    assert.equal(d('.dedale:not([data-etat="repos"]) .dedale-marqueur', 'display'), 'none', 'caché bulle ouverte');
});

test('empilement : au-dessus du contenu, sous la barre de navigation (z-index 30)', () => {
    const barre = Number(rulesFor(loadCSS('assets/css/base.css'), 'header', { media: null }).find(r => r.decls['z-index']).decls['z-index']);
    assert.equal(barre, 30);
    const z = Number(d('.dedale', 'z-index'));
    assert.ok(z > 3 && z < barre, `z-index ${z}`);
});

test('effacé et masqué : display none, quoi que pose le reste de la feuille', () => {
    assert.equal(d('.dedale[data-efface]', 'display'), 'none !important');
    assert.equal(d('.dedale [hidden]', 'display'), 'none !important');
});

test('durées : marche 400 ms, sortie par le bord 200 ms au plus, ressort en 150 ms', () => {
    assert.equal(secondes(d('.dedale-boite', 'transition')), .4);
    assert.ok(secondes(d('.dedale[data-sortie] .dedale-boite', 'transition')) <= .2);
    assert.equal(d('.dedale[data-sortie] .dedale-boite', 'transform'), 'translateX(100vw)');
    assert.equal(secondes(d('.dedale-robot', 'transition')), .15);
});

test('repos : bord droit dans la marge, tiers bas de 600 à 1200 px de haut, en bas à droite sous 720 px', () => {
    assert.match(d('.dedale-boite', 'right'), /var\(--marge/);
    assert.match(d('.dedale-boite', 'bottom'), /^\d+(\.\d+)?vh$/);
    const vh = parseFloat(d('.dedale-boite', 'bottom'));
    // Haut du marqueur : 64 px de robot, 4 px d'écart, 24 px de marqueur.
    for (const h of [600, 800, 1200]) assert.ok(h - h * vh / 100 - 92 >= h * 2 / 3, `${h} px de haut`);
    assert.equal(d('.dedale-boite', 'bottom', ETROIT), '8px');
    assert.equal(d('.dedale[data-rentre][data-etat="repos"] .dedale-robot:not(:hover):not(:focus-visible)', 'transform'), 'translateX(50%)');
});

test('languette : 18 px visibles au bord droit, zone de clic de 22 px', () => {
    assert.deepEqual([d('.dedale-languette', 'right'), d('.dedale-languette', 'width')], ['0', '22px']);
    assert.equal(d('.dedale-languette::before', 'inset'), '0 0 0 4px', '22 - 4 = 18 px visibles');
});

test('cibles de clic de 44 px au moins dans la bulle', () => {
    assert.equal(d('.dedale-choix > *', 'min-height'), '44px');
    assert.deepEqual([d('.dedale-x', 'width'), d('.dedale-x', 'height')], ['44px', '44px']);
    assert.equal(d('.dedale-pied', 'min-height'), '44px');
});

test('croix : anneau de focus rentré dans le bouton, la bulle (overflow) ne le coupe pas', () => {
    // La croix touche le coin de la bulle, qui coupe ce qui dépasse : l'anneau du site (base.css) y perdrait deux côtés.
    assert.deepEqual([d('.dedale-bulle', 'overflow'), d('.dedale-x', 'top'), d('.dedale-x', 'right')], ['auto', '0', '0']);
    const anneau = rulesFor(loadCSS('assets/css/base.css'), ':focus-visible', { media: null })[0].decls.outline;
    const epaisseur = parseFloat(anneau), decalage = parseFloat(d('.dedale-x:focus-visible', 'outline-offset'));
    assert.equal(epaisseur, 2, anneau);
    assert.ok(decalage <= -epaisseur, `outline-offset ${decalage}px pour un anneau de ${epaisseur}px`);
});

test('bulle sans compteur ni texte (questions) : le premier choix commence sous la croix', () => {
    // Vides, compteur et texte sont retirés : sans marge, la croix recouvrirait le coin du premier choix et prendrait ses clics.
    assert.deepEqual([d('.dedale-compteur:empty', 'display'), d('.dedale-texte:empty', 'display')], ['none', 'none']);
    const haut = parseFloat(d('.dedale-bulle', 'padding')), marge = parseFloat(d('.dedale-texte:empty + .dedale-choix', 'margin-top'));
    assert.ok(haut + marge >= parseFloat(d('.dedale-x', 'height')), `${haut}px de padding + ${marge}px de marge sous une croix de ${d('.dedale-x', 'height')}`);
});

test('pixel art, un seul style : chaque animation en steps(), ni flou ni lueur, ombre dure seulement', () => {
    const animees = regles.filter(r => r.decls.animation && !r.at.some(a => a.includes(REDUIT)));
    assert.ok(animees.length >= 6, `${animees.length} animations`);
    for (const r of animees) assert.match(r.decls.animation, /steps\(/, r.selectors.join(', '));
    assert.doesNotMatch(readText(CSS), /blur\(|backdrop-filter|text-shadow|drop-shadow|border-radius/);
    for (const r of regles.filter(r => r.decls['box-shadow'])) assert.match(r.decls['box-shadow'], /^-?\d+px -?\d+px 0 /, r.selectors.join(', '));
});

test('textes à 11 px au moins, compteur en chiffres tabulaires', () => {
    const tailles = regles.filter(r => r.decls['font-size'] || r.decls.font).map(r => [r.selectors.join(', '), taillePx(r.decls)]);
    assert.ok(tailles.length >= 5);
    assert.deepEqual(tailles.filter(([, px]) => !(px >= 11)), []);
    assert.equal(d('.dedale-compteur', 'font-variant-numeric'), 'tabular-nums');
});

test('mouvement réduit : ni animation ni transition dans Dédale, regard figé', () => {
    const tout = rulesFor(regles, '.dedale *', { media: REDUIT })[0]?.decls;
    assert.deepEqual([tout?.animation, tout?.transition], ['none !important', 'none !important']);
    assert.equal(d('.dd-regard', 'transform', REDUIT), 'none !important');
});

test('contour de la cible en accent', () => {
    assert.equal(d('.dedale-cible', 'outline'), '2px solid var(--accent)');
});

test('syntaxe lisible par le helper de cascade : ni :has, ni :is, ni :where, blocs @ connus', () => {
    for (const r of regles) {
        for (const a of r.at) assert.match(a, /^@(media \((max-width: \d+px|prefers-reduced-motion: reduce)\)|keyframes [\w-]+)$/, a);
        if (r.at.some(a => a.startsWith('@keyframes'))) continue;
        for (const s of r.selectors) {
            // specificity() compte :has(.x) comme une pseudo-classe sans la refuser : refus par le nom.
            assert.doesNotMatch(s, /:(has|is|where)\(/i, s);
            assert.doesNotThrow(() => specificity(s), s);
        }
    }
});
