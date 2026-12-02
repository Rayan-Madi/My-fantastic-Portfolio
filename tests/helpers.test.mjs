import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML, byClass, byTag, byId, text, norm, localRefs, brokenRefs, idsIn, readText } from './helpers/html.mjs';
import { parseCSS, rulesFor } from './helpers/css.mjs';
import { matches, specificity, cascaded } from './helpers/cascade.mjs';
import { herite, resoudre } from './helpers/valeurs.mjs';
import { pointDEtat, pointEcrase } from './helpers/point.mjs';
import { parseMarkdown, inline, decodeEntities, sectionBlocks, commands } from './helpers/markdown.mjs';
import { mp4Size, mp4Duree, mp4Pistes, mp4Codecs } from './helpers/mp4.mjs';
import { webpSize, webpChunks, fauxWebp } from './helpers/webp.mjs';
import { fauxPng, pngDeLignes, pngPixels, pngSize } from './helpers/png.mjs';
import { THREE_SPEC, runScene, runPageModule } from './helpers/scene.mjs';
import { LISTAGE_LENT, fermerSousCharge, prendreTour } from './helpers/edge-charge.mjs';
import { spawn } from 'node:child_process';
import { processusDe } from '../tools/capture.mjs';

test('HTML : imbrication, éléments vides et contenu de script', () => {
    const doc = parseHTML(`<div class="a"><img src="x.png"><p class="b">un <em>deux</em></p>
        <script>const s = '<div class="faux">';</script></div><p class="c">trois</p>`);
    const [a] = byClass(doc, 'a');
    assert.equal(byClass(doc, 'b')[0].parent, a, 'le <p> est un enfant direct de .a, pas du <img>');
    assert.equal(byTag(doc, 'img')[0].children.length, 0, '<img> est un élément vide');
    assert.equal(byClass(a, 'c').length, 0, '.c est hors de .a');
    assert.equal(byClass(doc, 'faux').length, 0, 'le contenu de <script> n\'est pas du HTML');
    assert.equal(norm(text(byClass(doc, 'b')[0])), 'un deux');
    assert.equal(byTag(doc, 'img')[0].attrs.src, 'x.png');
});

test('HTML : attributs booléens, apostrophes et entités', () => {
    const doc = parseHTML(`<a id="l" href='a.pdf' download data-x="1&amp;2">x</a>`);
    const a = byId(doc, 'l');
    assert.equal(a.attrs.download, '');
    assert.equal(a.attrs.href, 'a.pdf');
    assert.equal(a.attrs['data-x'], '1&2');
});

test('liens locaux : externes ignorés, fichiers et fragments absents détectés', () => {
    const doc = parseHTML(`<a href="https://x.org">x</a><a href="mailto:a@b.c">m</a>
        <img src="data:image/png;base64,AA"><a href="absent.html">a</a>
        <a href="page.html#ici">ok</a><a href="page.html#ailleurs">ko</a>`);
    assert.deepEqual(localRefs(doc).map(r => r.value), ['absent.html', 'page.html#ici', 'page.html#ailleurs']);
    const exists = f => f === 'page.html';
    const idsOf = () => new Set(['ici']);
    assert.deepEqual(brokenRefs('index.html', doc, exists, idsOf), ['absent.html', 'page.html#ailleurs']);
});

// Sous-titres d'une démo : data-captions, lu comme data-video (revue finale du lot 2).
test('liens locaux : data-video, data-poster et data-captions d\'un bouton de démo comptent', () => {
    const doc = parseHTML('<button data-video="v.mp4" data-poster="p.webp" data-captions="s.vtt">x</button>');
    assert.deepEqual(localRefs(doc).map(r => `${r.attr}=${r.value}`), ['data-video=v.mp4', 'data-poster=p.webp', 'data-captions=s.vtt']);
    assert.deepEqual(brokenRefs('index.html', doc, f => f !== 's.vtt'), ['s.vtt']);
});

test('liens locaux : la racine du site se résout vers index.html', () => {
    const doc = parseHTML(`<a href="/#ici">a</a><a href="/">b</a>`);
    const existsPour = [], idsPour = [];
    const exists = f => { existsPour.push(f); return true; };
    const idsOf = f => { idsPour.push(f); return new Set(['ici']); };
    assert.deepEqual(brokenRefs('contact.html', doc, exists, idsOf), []);
    assert.deepEqual(existsPour, ['index.html', 'index.html'], 'la racine est index.html, pas la page courante ni un chemin vide');
    assert.deepEqual(idsPour, ['index.html'], 'le fragment est cherché dans index.html');
});

test('ids : data-id et autres attributs en -id ne comptent pas', () => {
    assert.deepEqual(idsIn('<p data-id="faux" id="vrai">'), new Set(['vrai']));
    assert.deepEqual(idsIn('<p aria-id="faux" xid="faux">'), new Set());
});

test('CSS : règles, @media imbriqué, @import et @keyframes', () => {
    const rules = parseCSS(`@import url('x.css');
        :root { --a: 1px; }
        /* commentaire { } */
        .x, .y .z { opacity: 0; color: red }
        @keyframes k { 0% { opacity: 0 } }
        @media (max-width: 720px) { .x { font-size: 16px; } }`);
    assert.equal(rulesFor(rules, ':root')[0].decls['--a'], '1px');
    assert.equal(rulesFor(rules, '.y .z')[0].decls.opacity, '0');
    assert.deepEqual(rulesFor(rules, '.x', { media: null }).map(r => r.decls.opacity), ['0']);
    assert.equal(rulesFor(rules, '.x', { media: '(max-width: 720px)' })[0].decls['font-size'], '16px');
    assert.ok(rulesFor(rules, '0%')[0].at[0].startsWith('@keyframes'));
});

test('cascade : sélecteurs (descendant, enfant, :not, structure, états, pseudo-éléments)', () => {
    const doc = parseHTML(`<html class="js"><body><nav class="navbar"><ul class="nav-links">
        <li><a class="active" href="x">a</a></li><li><a>b</a></li></ul></nav></body></html>`);
    const [html] = byTag(doc, 'html'), [ul] = byClass(doc, 'nav-links');
    const [a1, a2] = byTag(doc, 'a'), [li1, li2] = byTag(doc, 'li');
    assert.equal(matches(ul, '.js .nav-links'), true);
    assert.equal(matches(ul, 'html:not(.js) .nav-links'), false);
    assert.equal(matches(ul, 'nav > ul'), true);
    assert.equal(matches(ul, 'body > ul'), false, '> exige un parent direct');
    assert.equal(matches(li2, 'li + li'), true);
    assert.equal(matches(li1, 'li ~ li'), false);
    assert.equal(matches(a1, '.nav-links a.active'), true);
    assert.equal(matches(a2, '.nav-links a.active'), false);
    assert.equal(matches(a1, '.nav-links a::after'), false, 'un pseudo-élément ne vise pas l\'élément');
    assert.equal(matches(a1, '.nav-links a:hover'), false, 'au repos : ni survol ni focus');
    assert.equal(matches(li2, 'li:last-child'), true);
    assert.equal(matches(li1, 'li:last-child'), false);
    assert.equal(matches(li2, 'li:nth-child(even)'), true);
    assert.equal(matches(html, ':root'), true);
    assert.equal(matches(a1, '[href]'), true);
    assert.equal(matches(a2, '[href]'), false);
    assert.equal(matches(a1, '*'), true);
    assert.throws(() => matches(ul, 'ul:has(a)'), /non géré/, 'syntaxe inconnue : échec bruyant, pas un faux « ne s\'applique pas »');
});

test('cascade : spécificité', () => {
    assert.deepEqual(specificity('html:not(.js) .navbar'), [0, 2, 1]);
    assert.deepEqual(specificity('.js .nav-links.open'), [0, 3, 0]);
    assert.deepEqual(specificity('#hamburger-icon'), [1, 0, 0]);
    assert.deepEqual(specificity('.nav-links a::after'), [0, 1, 2]);
    assert.deepEqual(specificity('*'), [0, 0, 0]);
});

test('cascade : pseudo-élément à argument (::view-transition-old(root)) lu, jamais appliqué à un élément', () => {
    const doc = parseHTML('<html><body><p class="a">x</p></body></html>');
    const [html] = byTag(doc, 'html'), [p] = byTag(doc, 'p');
    assert.equal(matches(html, '::view-transition-old(root)'), false);
    assert.equal(matches(p, 'p::view-transition-new(*)'), false);
    assert.deepEqual(specificity('::view-transition-group(proj)'), [0, 0, 1]);
    const rules = parseCSS('::view-transition-new(root) { animation: none; } p { color: red; }');
    assert.equal(cascaded(rules, p, 'color', { width: 1440 }), 'red');
});

test('cascade : :target vise l\'élément dont l\'id est le fragment de l\'adresse', () => {
    const doc = parseHTML(`<html class="js"><body><article class="reveal" id="battle">b</article>
        <article class="reveal" id="femed">f</article><article class="reveal">sans id</article></body></html>`);
    const battle = byId(doc, 'battle'), femed = byId(doc, 'femed'), [, , anon] = byTag(doc, 'article');
    assert.equal(matches(battle, '.js .reveal:target', { target: 'battle' }), true);
    assert.equal(matches(femed, '.js .reveal:target', { target: 'battle' }), false);
    assert.equal(matches(battle, '.reveal:target'), false, 'adresse sans fragment : aucune cible');
    assert.equal(matches(anon, '.reveal:target'), false, 'sans id ni fragment, pas de cible non plus');
    assert.equal(matches(battle, '.reveal:not(:target)', { target: 'battle' }), false, 'le fragment passe sous :not()');
    assert.deepEqual(specificity('.js .reveal:target'), [0, 3, 0]);
    const rules = parseCSS('.js .reveal:target { transform: none; } .js .reveal { transform: translateY(9px); }');
    assert.equal(cascaded(rules, battle, 'transform', { width: 1000, target: 'battle' }), 'none', 'la plus spécifique gagne, même placée avant');
    assert.equal(cascaded(rules, femed, 'transform', { width: 1000, target: 'battle' }), 'translateY(9px)');
    assert.equal(cascaded(rules, battle, 'transform', { width: 1000 }), 'translateY(9px)');
});

test('cascade : spécificité, ordre, !important, style en ligne, @media et raccourcis', () => {
    const doc = parseHTML(`<html><body><ul class="nav-links"><li><a>x</a></li></ul><p style="display: none">p</p></body></html>`);
    const [ul] = byClass(doc, 'nav-links'), [a] = byTag(doc, 'a'), [p] = byTag(doc, 'p');
    const rules = parseCSS(`
        ul.nav-links { display: grid; }
        .nav-links { display: flex; }
        @media (max-width: 720px) { body .nav-links { display: none; } }
        @media (max-width: 600px) { ul.nav-links { display: block; } }
        .nav-links a { font: 500 14px/1 var(--display); }
        @media (max-width: 720px) { .nav-links a { font-size: 16px; } }
        .nav-links { flex-flow: column wrap; inset: 100% 0 auto; place-self: center stretch; }
        .nav-links { opacity: 0 !important; }
        body ul.nav-links { opacity: 1; }
        p { display: block; }
        @media (prefers-reduced-motion: reduce) { a { transition: none; } }`);
    assert.equal(cascaded(rules, ul, 'display', { width: 1000 }), 'grid', 'la plus spécifique gagne');
    assert.equal(cascaded(rules, ul, 'display', { width: 700 }), 'none', 'à spécificité égale, la dernière gagne');
    assert.equal(cascaded(rules, ul, 'display', { width: 500 }), 'block');
    assert.equal(cascaded(rules, a, 'font-size', { width: 1000 }), '14px', 'taille lue dans le raccourci font');
    assert.equal(cascaded(rules, a, 'font-size', { width: 700 }), '16px');
    assert.equal(cascaded(rules, ul, 'flex-wrap', { width: 1000 }), 'wrap', 'flex-flow');
    assert.deepEqual(['top', 'right', 'bottom', 'left'].map(k => cascaded(rules, ul, k, { width: 1000 })),
        ['100%', '0', 'auto', '0'], 'inset');
    assert.equal(cascaded(rules, ul, 'justify-self', { width: 1000 }), 'stretch', 'place-self');
    assert.equal(cascaded(rules, ul, 'opacity', { width: 1000 }), '0', '!important bat une règle plus spécifique');
    assert.equal(cascaded(rules, p, 'display', { width: 1000 }), 'none', 'le style en ligne bat la feuille');
    assert.equal(cascaded(rules, ul, 'position', { width: 1000 }), undefined, 'rien de déclaré');
    assert.equal(cascaded(rules, a, 'transition', { width: 1000 }), undefined);
    assert.equal(cascaded(rules, a, 'transition', { width: 1000, reducedMotion: true }), 'none');
    assert.throws(() => cascaded(parseCSS('@media (orientation: portrait) { a { color: red } }'), a, 'color', { width: 400 }), /non géré/);
    assert.throws(() => cascaded(rules, ul, 'display', {}), /largeur/);
});

/* @container : requête de largeur sur le conteneur (sans nom), évaluée
   d'après env.container, la largeur de la boîte de contenu du conteneur
   visé (pas de mise en page ici). Un bloc @container n'est évalué que
   s'il peut changer la réponse : règle qui vise l'élément et déclare la
   propriété demandée. Sans env.container, ce cas-là échoue bruyamment ;
   une autre propriété de l'élément se lit sans lui. */
test('cascade : @container de largeur, évalué seulement quand il peut changer la réponse', () => {
    const doc = parseHTML('<div class="cadre"><button class="b">x <span class="long">y</span></button></div>');
    const [b] = byTag(doc, 'button'), [long] = byClass(doc, 'long');
    const rules = parseCSS(`
        .b { top: 11px; color: red; }
        @container (max-width: 430px) { .b { top: 9px; } .long { display: none; } }
        @container (min-width: 300px) and (max-width: 330px) { .b { top: 7px; } }`);
    assert.equal(cascaded(rules, b, 'top', { width: 375, container: 500 }), '11px');
    assert.equal(cascaded(rules, b, 'top', { width: 375, container: 430 }), '9px', 'max-width inclusif, comme @media');
    assert.equal(cascaded(rules, b, 'top', { width: 375, container: 320 }), '7px', 'and : les deux conditions');
    assert.equal(cascaded(rules, long, 'display', { width: 375, container: 329 }), 'none');
    assert.equal(cascaded(rules, long, 'display', { width: 375, container: 431 }), undefined);
    assert.equal(cascaded(rules, b, 'color', { width: 375 }), 'red', 'propriété absente des blocs @container : lue sans largeur de conteneur');
    assert.throws(() => cascaded(rules, b, 'top', { width: 375 }), /largeur du conteneur requise/);
    assert.throws(() => cascaded(parseCSS('@container (orientation: portrait) { .b { top: 0; } }'), b, 'top', { width: 375, container: 400 }), /non gér/);
    assert.throws(() => cascaded(parseCSS('@container carte (max-width: 400px) { .b { top: 0; } }'), b, 'top', { width: 375, container: 400 }), /non gér/,
        'conteneur nommé : le conteneur visé n\'est pas connu ici');
    // Les @media restent évaluées d'emblée : une requête inconnue échoue, quelle que soit la propriété.
    assert.throws(() => cascaded(parseCSS('@media (orientation: portrait) { .b { top: 0; } } .b { color: red; }'), b, 'color', { width: 375 }), /non gér/);
});

test('cascade : raccourci font (graisse, taille, hauteur de ligne, famille ; le reste revient à normal)', () => {
    const doc = parseHTML(`<p class="a"></p><p class="b"></p><p class="c"></p><p class="d"></p><p class="e"></p>`);
    const [a, b, c, d, e] = byTag(doc, 'p');
    const rules = parseCSS(`
        .a { font: 600 11px/1.9 var(--mono); }
        .b { font: italic bold 12px / 1.5 'Space Grotesk', system-ui, sans-serif; }
        .c { font: 13px ui-monospace,Menlo,monospace; }
        .d { font-weight: 300; line-height: 2; font: 500 9px/1 var(--display); font-family: serif; }
        .e { font: inherit; }`);
    const get = (el, prop) => ['font-weight', 'font-size', 'line-height', 'font-family'].map(p => cascaded(rules, el, p, { width: 400 }));
    assert.deepEqual(get(a), ['600', '11px', '1.9', 'var(--mono)'], 'la graisse 600 n\'est pas une taille');
    assert.deepEqual(get(b), ['bold', '12px', '1.5', "'Space Grotesk', system-ui, sans-serif"], 'barre oblique entourée d\'espaces, famille à virgules');
    assert.deepEqual(get(c), ['normal', '13px', 'normal', 'ui-monospace,Menlo,monospace'], 'graisse et hauteur de ligne absentes : normal');
    assert.deepEqual(get(d), ['500', '9px', '1', 'serif'], 'le raccourci remplace les propriétés longues d\'avant, pas celles d\'après');
    assert.deepEqual(get(e), ['inherit', 'inherit', 'inherit', 'inherit']);
    for (const v of ['caption', '600 11px', '600 11px / 1.9']) {
        assert.throws(() => cascaded(parseCSS(`p { font: ${v}; }`), a, 'font-family', { width: 400 }), /non géré/, `font: ${v} (mot-clé système ou famille absente)`);
    }
});

test('cascade : raccourci overflow (une valeur pour les deux axes, ou x puis y)', () => {
    const doc = parseHTML(`<ul class="nav-links"><li><a>x</a></li></ul>`);
    const [ul] = byClass(doc, 'nav-links'), [li] = byTag(doc, 'li'), [a] = byTag(doc, 'a');
    const rules = parseCSS(`
        .nav-links { overflow: hidden; }
        li { overflow: clip auto; }
        a { overflow-y: hidden; }
        a { overflow: visible; }`);
    const axes = el => ['overflow-x', 'overflow-y'].map(p => cascaded(rules, el, p, { width: 400 }));
    assert.deepEqual(axes(ul), ['hidden', 'hidden'], 'une seule valeur vaut pour les deux axes');
    assert.deepEqual(axes(li), ['clip', 'auto'], 'deux valeurs : x puis y');
    assert.deepEqual(axes(a), ['visible', 'visible'], 'le raccourci posé après remplace la propriété longue');
});

test('cascade : margin et padding (1 à 4 valeurs), alias logiques des côtés et de la largeur', () => {
    const doc = parseHTML(`<div class="a"></div><div class="b"></div><div class="c"></div><div class="d"></div>`);
    const [a, b, c, d] = byTag(doc, 'div');
    const rules = parseCSS(`
        .a { margin: 16px var(--gut) 0; padding: 0 var(--gut); }
        .b { margin: 1px 2px 3px 4px; padding: 5px 6px 7px 8px; }
        .b { margin-left: 0; }
        .c { margin: 7px; margin-inline: auto 9px; padding-inline-start: 1em; width: 10px; inline-size: 50%; max-inline-size: 20rem; }
        .d { margin-inline-start: 3px; margin-block: 2px 4px; padding-inline: 6px; margin: 0 auto; }`);
    const get = (el, prop) => cascaded(rules, el, prop, { width: 400 });
    const sides = (el, box) => ['top', 'right', 'bottom', 'left'].map(s => get(el, `${box}-${s}`));
    assert.deepEqual(sides(a, 'margin'), ['16px', 'var(--gut)', '0', 'var(--gut)'], 'trois valeurs : haut, côtés, bas');
    assert.deepEqual(sides(a, 'padding'), ['0', 'var(--gut)', '0', 'var(--gut)'], 'deux valeurs : vertical puis horizontal');
    assert.deepEqual(sides(b, 'padding'), ['5px', '6px', '7px', '8px'], 'quatre valeurs : haut, droite, bas, gauche');
    assert.deepEqual(sides(b, 'margin'), ['1px', '2px', '3px', '0'], 'la propriété longue posée après remplace le raccourci');
    assert.deepEqual(sides(c, 'margin'), ['7px', '9px', '7px', 'auto'],
        'une valeur pour les quatre côtés, puis margin-inline : début (gauche) et fin (droite)');
    assert.equal(get(c, 'padding-left'), '1em', 'padding-inline-start');
    assert.equal(get(c, 'width'), '50%', 'inline-size posée après width');
    assert.equal(get(c, 'max-width'), '20rem', 'max-inline-size');
    assert.deepEqual(sides(d, 'margin'), ['0', 'auto', '0', 'auto'], 'le raccourci posé après remplace les alias logiques');
    assert.deepEqual(sides(d, 'padding'), [undefined, '6px', undefined, '6px'], 'padding-inline : une valeur pour les deux côtés');
});

test('cascade : scroll-margin et scroll-padding, raccourcis et alias logiques comme margin', () => {
    const doc = parseHTML(`<html class="r"><body><a class="a"></a><a class="b"></a></body></html>`);
    const [html] = byTag(doc, 'html'), [a, b] = byTag(doc, 'a');
    const rules = parseCSS(`
        .r { scroll-padding: 76px 0 0; }
        .a { scroll-margin: -5px 2px 7px; }
        .b { scroll-margin-block: -10px 10px; scroll-margin-top: -12px; }`);
    const get = (el, prop) => cascaded(rules, el, prop, { width: 400 });
    const sides = (el, box) => ['top', 'right', 'bottom', 'left'].map(s => get(el, `${box}-${s}`));
    assert.deepEqual(sides(html, 'scroll-padding'), ['76px', '0', '0', '0']);
    assert.deepEqual(sides(a, 'scroll-margin'), ['-5px', '2px', '7px', '2px']);
    assert.deepEqual([get(b, 'scroll-margin-top'), get(b, 'scroll-margin-bottom')], ['-12px', '10px'],
        'scroll-margin-block : haut puis bas ; la propriété longue posée après la remplace');
});

test('cascade : raccourci transition (propriétés et durées, liste à virgules)', () => {
    const doc = parseHTML(`<p class="a"></p><p class="b"></p><p class="c"></p><p class="d"></p><p class="e"></p>`);
    const [a, b, c, d, e] = byTag(doc, 'p');
    const rules = parseCSS(`
        .a { transition: opacity .5s var(--ease), transform .5s var(--ease); }
        .b { transition: none; }
        .c { transition: .3s ease-in 1s; }
        .d { transition: transform 250ms cubic-bezier(.22, .8, .3, 1); transition-property: opacity; }
        .e { transition-duration: 2s; transition: color .2s steps(4, end); }`);
    const get = (el, prop) => cascaded(rules, el, prop, { width: 400 });
    assert.equal(get(a, 'transition-property'), 'opacity, transform');
    assert.equal(get(a, 'transition-duration'), '.5s, .5s', 'var() est lue comme fonction de temps');
    assert.equal(get(b, 'transition-property'), 'none');
    assert.equal(get(b, 'transition-duration'), '0s', 'durée absente : 0s');
    assert.equal(get(c, 'transition-property'), 'all', 'propriété absente : all');
    assert.equal(get(c, 'transition-duration'), '.3s', 'le premier temps est la durée, le second le délai');
    assert.equal(get(d, 'transition-property'), 'opacity', 'la propriété longue posée après remplace le raccourci');
    assert.equal(get(d, 'transition-duration'), '250ms');
    assert.equal(get(e, 'transition-duration'), '.2s', 'le raccourci posé après remplace la propriété longue');
    assert.equal(get(e, 'transition-property'), 'color');
});

test('valeurs : herite rend la valeur déclarée sur l\'élément ou sur son plus proche ancêtre, et l\'élément qui la porte', () => {
    const doc = parseHTML('<html><body><div class="a"><p class="b"><span>x</span></p></div><em>y</em></body></html>');
    const [span] = byTag(doc, 'span'), [em] = byTag(doc, 'em');
    const rules = parseCSS(`.a { color: red; font-size: 14px; } .b { color: inherit; }
        @media (max-width: 720px) { .b { font-size: 12px; } }`);
    const lire = (el, prop, width) => { const d = herite(rules, el, prop, width); return d && [d.el.attrs.class ?? d.el.tag, d.v]; };
    assert.deepEqual(lire(span, 'color', 1000), ['a', 'red'], 'inherit est sauté comme une valeur absente');
    assert.deepEqual(lire(span, 'font-size', 1000), ['a', '14px']);
    assert.deepEqual(lire(span, 'font-size', 720), ['b', '12px'], 'le plus proche ancêtre qui la fixe, à cette largeur');
    assert.deepEqual(lire(byClass(doc, 'a')[0], 'color', 1000), ['a', 'red'], 'déclarée sur l\'élément lui-même');
    assert.equal(lire(em, 'color', 1000), null, 'déclarée nulle part');
});

test('valeurs : resoudre remplace var() par la valeur reçue (héritée, imbriquée, repli), refuse une variable jamais définie ou en boucle', () => {
    const doc = parseHTML('<html><body><div class="a"><span>x</span></div></body></html>');
    const [html] = byTag(doc, 'html'), [span] = byTag(doc, 'span');
    const rules = parseCSS(`:root { --bg: #14171c; --fond: var(--bg); --x: var(--y); --y: var(--x); }
        .a { --bg: #fff; }
        @media (max-width: 720px) { :root { --bg: #000; } }`);
    assert.equal(resoudre(rules, html, 'var(--bg)', 1000), '#14171c');
    assert.equal(resoudre(rules, html, 'var(--bg)', 720), '#000', 'à la largeur demandée');
    assert.equal(resoudre(rules, span, '1px solid var(--bg)', 1000), '1px solid #fff', 'propriété personnalisée héritée du plus proche ancêtre');
    assert.equal(resoudre(rules, span, 'var(--fond)', 1000), '#14171c', 'imbriquée : lue là où elle est déclarée (:root), pas sur l\'élément');
    assert.equal(resoudre(rules, html, 'var(--absente, #abc) var(--bg, red)', 1000), '#abc #14171c', 'le repli ne sert que si la variable manque');
    assert.equal(resoudre(rules, html, 'rgb(1, 2, 3)', 1000), 'rgb(1, 2, 3)', 'sans var(), la valeur ne change pas');
    assert.throws(() => resoudre(rules, html, 'var(--absente)', 1000), /^Error: --absente jamais définie$/);
    assert.throws(() => resoudre(rules, html, 'var(--x)', 1000), /^Error: var\(\) en boucle : /);
});

test('point d\'état : span.status-dot seul élément du lien, masqué aux lecteurs d\'écran, vide, avant le texte', () => {
    const POINT = '<span class="status-dot" aria-hidden="true"></span>';
    const SEUL = 'un seul élément attendu dans le lien, le point (span.status-dot)';
    const lire = (html, lien = 'le lien') => {
        const { point, ecarts } = pointDEtat(byTag(parseHTML(html), 'a')[0], lien);
        return [point ? point.attrs.class : null, ecarts];
    };
    assert.deepEqual(lire(`<a>\n    ${POINT}En alternance</a>`), ['status-dot', []]);
    assert.deepEqual(lire('<a>En alternance</a>'), [null, [SEUL]]);
    assert.deepEqual(lire(`<a>${POINT}En <strong>alternance</strong></a>`), [null, [SEUL]]);
    assert.deepEqual(lire('<a><i class="status-dot" aria-hidden="true"></i>En alternance</a>'), [null, [SEUL]], 'un span, pas une autre balise');
    assert.deepEqual(lire('<a><span class="dot" aria-hidden="true"></span>En alternance</a>'), [null, [SEUL]]);
    assert.deepEqual(lire('<a><span class="status-dot" aria-hidden="true"><i></i></span>En alternance</a>'), [null, [SEUL]], 'aucun élément dans le point non plus');
    assert.deepEqual(lire('<a>x</a>', 'la pastille'), [null, ['un seul élément attendu dans la pastille, le point (span.status-dot)']], 'le lien est nommé par l\'appelant');
    assert.deepEqual(lire('<a><span class="status-dot"></span>En alternance</a>'), ['status-dot', ['point sans aria-hidden="true"']]);
    assert.deepEqual(lire('<a><span class="status-dot" aria-hidden="true">•</span>En alternance</a>'), ['status-dot', ['point avec du texte']]);
    assert.deepEqual(lire(`<a>En alternance${POINT}</a>`), ['status-dot', ['le point doit précéder le texte']]);
    assert.deepEqual(lire('<a>En <span class="status-dot">•</span></a>'),
        ['status-dot', ['point sans aria-hidden="true"', 'point avec du texte', 'le point doit précéder le texte']]);
});

test('point d\'état : écrasé hors d\'un conteneur flex, son lien en flex ou inline-flex à la largeur lue', () => {
    const doc = parseHTML('<a class="l"><span class="status-dot" aria-hidden="true"></span>En alternance</a>');
    const [point] = byClass(doc, 'status-dot');
    const lire = (css, width = 1000, lien = 'le lien') => pointEcrase(parseCSS(css), point, width, lien);
    const POINT = '.status-dot { flex: none; width: 6px; height: 6px; }';
    assert.equal(lire(`.l { display: inline-flex; } ${POINT}`), null);
    assert.equal(lire(`.l { display: flex; } ${POINT}`), null);
    assert.equal(lire(POINT), 'display: aucun sur le lien, flex ou inline-flex attendu', 'un <span> en ligne ignore width et height');
    assert.equal(lire(`.l { display: inline; } ${POINT}`), 'display: inline sur le lien, flex ou inline-flex attendu');
    assert.equal(lire(`.l { display: block; } ${POINT}`), 'display: block sur le lien, flex ou inline-flex attendu', 'un lien en bloc ne met pas son point en bloc');
    assert.equal(lire(`.l { display: inline-block; } ${POINT}`, 1000, 'la pastille'), 'display: inline-block sur la pastille, flex ou inline-flex attendu', 'le lien est nommé par l\'appelant');
    const etroit = `.l { display: inline-flex; } @media (max-width: 720px) { .l { display: block; } } ${POINT}`;
    assert.equal(lire(etroit, 721), null);
    assert.equal(lire(etroit, 720), 'display: block sur le lien, flex ou inline-flex attendu', 'à la largeur lue');
    // Un point masqué est dit ailleurs (display: none) ; dans un conteneur
    // flex, son propre display ne change rien à sa taille.
    assert.equal(lire(`.l { display: inline-flex; } ${POINT} .status-dot { display: none; }`), null);
    assert.equal(lire(`.l { display: flex; } ${POINT} .status-dot { display: inline; }`), null);
    assert.equal(lire(`${POINT} .status-dot { display: none; }`), 'display: aucun sur le lien, flex ou inline-flex attendu');
    assert.equal(lire(`.l { display: none; } ${POINT}`), 'display: none sur le lien, flex ou inline-flex attendu', 'un lien masqué n\'est pas un conteneur flex non plus');
    // Hors de ce que le modèle sait dire : erreur, pas un verdict au hasard.
    assert.throws(() => lire(`.l { display: grid; } ${POINT}`), /^Error: display non géré sur le lien : grid$/);
    assert.throws(() => lire(`${POINT} .status-dot { display: inline-block; }`), /^Error: display du point non géré hors d'un conteneur flex : inline-block$/);
});

test('Markdown : titres, puces sur plusieurs lignes, code délimité, fins de ligne CRLF', () => {
    const md = ['# Titre', '', 'Intro.', '', '## Liste', '', '- un', '  suite', '- deux', '', '## Code', '',
        '```bash', 'node a.mjs', '', '# pas un titre', '```', 'Après.'].join('\n');
    const blocks = parseMarkdown(md);
    assert.deepEqual(blocks.filter(b => b.type === 'heading').map(b => b.text), ['Titre', 'Liste', 'Code']);
    assert.deepEqual(sectionBlocks(blocks, 'Liste').map(b => [b.item, b.text]), [[true, 'un\nsuite'], [true, 'deux']]);
    assert.deepEqual(sectionBlocks(blocks, 'Code')[0].lines, ['node a.mjs', '', '# pas un titre']);
    assert.deepEqual(commands(sectionBlocks(blocks, 'Code')), ['node a.mjs', '# pas un titre']);
    assert.equal(sectionBlocks(blocks, 'Code').at(-1).text, 'Après.');
    // Un README extrait sous Windows (core.autocrlf) finit ses lignes en CRLF.
    assert.deepEqual(parseMarkdown(md.replace(/\n/g, '\r\n')), blocks, 'CRLF et LF doivent donner les mêmes blocs');
});

test('Markdown : images, liens et adresses nues, rien dans le code en ligne', () => {
    const { images, links, text } = inline('Voir ![Alt](a.png), [ici](https://x.org/p) et <https://y.org/>, '
        + 'puis https://z.org/. Pas `https://code.org/` &mdash; fin');
    assert.deepEqual(images, [{ alt: 'Alt', src: 'a.png' }]);
    assert.deepEqual(links.map(l => l.href), ['https://x.org/p', 'https://y.org/', 'https://z.org/']);
    const cadratin = String.fromCodePoint(0x2014);
    assert.ok(text.endsWith(`${cadratin} fin`), `entité &mdash; non décodée : ${text}`);
    assert.equal(decodeEntities('&#8212;&#x2014;&mdash;&inconnue;&#0;'), `${cadratin.repeat(3)}&inconnue;&#0;`);
});

test('entités : décodées une seule fois, noms sensibles à la casse, apostrophes et guillemets typographiques ; en mode strict, une entité inconnue lève une erreur', () => {
    assert.equal(decodeEntities('d&rsquo;un &laquo;&nbsp;mot&nbsp;&raquo; &Eacute;t&eacute; &#39;x&#x27; &frac12;'), "d\u2019un \u00ab\u00a0mot\u00a0\u00bb \u00c9t\u00e9 'x' &frac12;");
    // « &amp;mdash; » s'affiche « &mdash; » : pas de second passage.
    assert.equal(decodeEntities('&amp;mdash; &amp;#8212;', { strict: true }), '&mdash; &#8212;');
    // &MDASH; n'existe pas en HTML : le navigateur l'affiche tel quel.
    assert.equal(decodeEntities('&MDASH;'), '&MDASH;');
    assert.throws(() => decodeEntities('a &horbar; b', { strict: true }), /entité HTML non gérée : &horbar;/);
    assert.throws(() => decodeEntities('&#0;', { strict: true }), /entité HTML non gérée : &#0;/);
    // Un « & » qui n'ouvre pas une entité reste tel quel, même en mode strict.
    assert.equal(decodeEntities('css2?family=A:wght@500;700&display=swap R&D ; a & b', { strict: true }), 'css2?family=A:wght@500;700&display=swap R&D ; a & b');
});

// MP4 minimal : boîtes [taille, type, contenu] ; tkhd version 0, 84 octets de contenu.
const box = (type, ...parts) => {
    const body = Buffer.concat(parts), head = Buffer.alloc(8);
    head.writeUInt32BE(8 + body.length);
    head.write(type, 4, 'latin1');
    return Buffer.concat([head, body]);
};
const tkhd = (w, h) => {
    const b = Buffer.alloc(84);
    b.writeUInt32BE(Math.round(w * 65536), 76);
    b.writeUInt32BE(Math.round(h * 65536), 80);
    return box('tkhd', b);
};

test('MP4 : taille lue dans le tkhd de la piste vidéo, piste audio (0×0) ignorée', () => {
    const file = Buffer.concat([box('ftyp', Buffer.from('isom')),
        box('moov', box('mvhd', Buffer.alloc(100)), box('trak', tkhd(0, 0)), box('trak', tkhd(1000, 891.5)))]);
    assert.deepEqual(mp4Size(file), { width: 1000, height: 891.5 });
    assert.throws(() => mp4Size(box('moov', box('trak', tkhd(0, 0)))), /aucune piste vidéo/);
    assert.throws(() => mp4Size(file.subarray(0, file.length - 10)), /tronquée/);
});

/* mvhd : version 0, dates, échelle et durée sur 32 bits ; version 1, dates
   et durée sur 64 bits (échelle en 20, durée en 24). Dates non nulles :
   une échelle ou une durée lue au mauvais endroit tombe sur elles. */
const mvhd = (version, echelle, duree) => {
    const b = Buffer.alloc(version ? 112 : 100);
    b[0] = version;
    if (version) {
        b.writeBigUInt64BE(0x0102030405060708n, 4); b.writeBigUInt64BE(0x1112131415161718n, 12);
        b.writeUInt32BE(echelle, 20); b.writeBigUInt64BE(BigInt(duree), 24);
    } else {
        b.writeUInt32BE(0x01020304, 4); b.writeUInt32BE(0x11121314, 8);
        b.writeUInt32BE(echelle, 12); b.writeUInt32BE(duree, 16);
    }
    return box('mvhd', b);
};
// hdlr : version et drapeaux, pre_defined, puis le type de piste.
const hdlr = type => { const b = Buffer.alloc(24); b.write(type, 8, 'latin1'); return box('hdlr', b); };

test('MP4 : durée lue dans le mvhd, version 0 et version 1 (64 bits)', () => {
    const ftyp = box('ftyp', Buffer.from('isom'));
    assert.equal(mp4Duree(Buffer.concat([ftyp, box('moov', mvhd(0, 1000, 27000), box('trak', tkhd(1280, 720)))])), 27);
    // Version 1 : durée au-delà de 2^32 (horloge en nanosecondes), lue sur ses 64 bits.
    assert.equal(mp4Duree(Buffer.concat([ftyp, box('moov', mvhd(1, 1e9, 21.2e9))])), 21.2);
    assert.throws(() => mp4Duree(box('moov', box('trak', tkhd(1280, 720)))), /aucune boîte mvhd/);
});

test('MP4 : un type de piste par hdlr, dans trak puis mdia', () => {
    const piste = (w, h, type) => box('trak', tkhd(w, h), box('mdia', box('mdhd', Buffer.alloc(24)), hdlr(type)));
    const file = Buffer.concat([box('ftyp', Buffer.from('isom')),
        box('moov', mvhd(0, 600, 600), piste(1280, 720, 'vide'), piste(0, 0, 'soun'))]);
    assert.deepEqual(mp4Pistes(file), ['vide', 'soun']);
    assert.deepEqual(mp4Size(file), { width: 1280, height: 720 });
    assert.deepEqual(mp4Pistes(box('moov', mvhd(0, 600, 600), box('trak', tkhd(1280, 720)))), []);
});

// stsd : version et drapeaux, nombre d'entrées, puis une boîte par entrée, nommée par son codec.
const stsd = codec => { const n = Buffer.alloc(8); n.writeUInt32BE(1, 4); return box('stsd', n, box(codec, Buffer.alloc(8))); };

test('MP4 : codec de chaque piste, lu dans le stsd (trak, mdia, minf, stbl)', () => {
    const piste = (w, h, type, codec) => box('trak', tkhd(w, h), box('mdia', box('mdhd', Buffer.alloc(24)), hdlr(type),
        box('minf', box('vmhd', Buffer.alloc(12)), box('stbl', stsd(codec), box('stts', Buffer.alloc(8))))));
    const file = Buffer.concat([box('ftyp', Buffer.from('isom')),
        box('moov', mvhd(0, 600, 600), piste(1280, 720, 'vide', 'hvc1'), piste(0, 0, 'soun', 'mp4a'))]);
    assert.deepEqual(mp4Codecs(file), [{ type: 'vide', codec: 'hvc1' }, { type: 'soun', codec: 'mp4a' }]);
    // Les autres lecteurs ne changent pas pour autant.
    assert.deepEqual(mp4Pistes(file), ['vide', 'soun']);
    assert.deepEqual(mp4Size(file), { width: 1280, height: 720 });
});

test('WebP : fauxWebp, en-tête VP8X de la taille voulue, fichier entier pour webpChunks', () => {
    assert.deepEqual(webpSize(fauxWebp(1280, 800)), { width: 1280, height: 800 });
    assert.deepEqual(webpChunks(fauxWebp(1280, 800)).map(c => c.id), ['VP8X']);
    for (const octets of [150 * 1024, 150 * 1024 + 1]) {
        const lourd = fauxWebp(1280, 800, octets);
        assert.equal(lourd.length, octets);
        assert.deepEqual(webpSize(lourd), { width: 1280, height: 800 });
        assert.doesNotThrow(() => webpChunks(lourd), `${octets} octets`);
    }
});

/* ─── PNG (helpers/png.mjs) ────────────────────────────────
   Revue de la tâche 9 du lot 3 : le décodeur n'était jugé que par
   og-banner.png, une image RVB dont les seuils tolèrent un filtre mal
   défait (moyenne arrondie vers le haut, égalité de Paeth : tout restait
   vert), et la branche RVBA n'était jamais lue. Les lignes ci-dessous
   sont écrites filtrées, octet par octet, et les pixels attendus calculés
   à la main d'après la spec PNG (filtres 1 à 4), pas par un encodeur qui
   partagerait le calcul du décodeur. */
const ligne = (filtre, ...pixels) => [filtre, ...pixels.flat()];
const lu = (img, points) => points.map(([x, y]) => img.rgb(x, y));
const RVBA = { type: 6 };

test('PNG : RVBA, la transparence est passée et chaque pixel lu à son rang', () => {
    const img = pngPixels(pngDeLignes(2, 2, [
        ...ligne(0, [10, 20, 30, 40], [50, 60, 70, 80]),
        ...ligne(0, [90, 100, 110, 120], [130, 140, 150, 160])
    ], RVBA));
    assert.deepEqual([img.width, img.height], [2, 2]);
    assert.deepEqual(lu(img, [[0, 0], [1, 0], [0, 1], [1, 1]]), [[10, 20, 30], [50, 60, 70], [90, 100, 110], [130, 140, 150]]);
});

test('PNG : filtres gauche, haut et moyenne défaits, le voisin de gauche à un pixel entier (4 octets en RVBA)', () => {
    const haut = ligne(0, [11, 21, 31, 255], [16, 24, 90, 255]);
    const bas = filtre => lu(pngPixels(pngDeLignes(2, 2, [...haut, ...ligne(filtre, [1, 2, 3, 0], [4, 5, 6, 0])], RVBA)), [[0, 1], [1, 1]]);
    // 1, gauche : le premier pixel tel quel, puis 4 + 1, 5 + 2, 6 + 3.
    assert.deepEqual(bas(1), [[1, 2, 3], [5, 7, 9]], 'filtre 1');
    // 2, haut : 1 + 11, 2 + 21, 3 + 31 ; 4 + 16, 5 + 24, 6 + 90.
    assert.deepEqual(bas(2), [[12, 23, 34], [20, 29, 96]], 'filtre 2');
    // 3, moyenne de la gauche et du haut, arrondie vers le bas : 1 + 5, 2 + 10,
    // 3 + 15 (moitiés de 11, 21 et 31) ; puis 4 + 11, 5 + 18, 6 + 54 (moitiés
    // de 6 + 16, 12 + 24 et 18 + 90).
    assert.deepEqual(bas(3), [[6, 12, 18], [15, 23, 60]], 'filtre 3');
    // En RVB, le voisin de gauche est à 3 octets : 4 + 1, 5 + 2, 6 + 3.
    assert.deepEqual(lu(pngPixels(pngDeLignes(2, 1, ligne(1, [1, 2, 3], [4, 5, 6]))), [[1, 0]]), [[5, 7, 9]], 'filtre 1 en RVB');
});

test('PNG : filtre de Paeth défait, gauche, haut ou diagonale selon le plus proche, le haut avant la diagonale à égalité', () => {
    // Premier pixel du bas : ni gauche ni diagonale, le haut sert de
    // prédiction (29 + 21, 10 + 20, 1 + 2) : (50, 30, 3).
    // Second pixel, avec gauche g, haut h, diagonale d et p = g + h - d :
    //   rouge : g 50, h 20, d 21, p 49, écarts 1, 29, 28 : gauche, 4 + 50 ;
    //   vert :  g 30, h 10, d 20, p 20, écarts 10, 10, 0 : diagonale, 5 + 20 ;
    //   bleu :  g 3,  h 0,  d 2,  p 1,  écarts 2, 1, 1 :  haut, 6 + 0.
    const img = pngPixels(pngDeLignes(2, 2, [
        ...ligne(0, [21, 20, 2, 255], [20, 10, 0, 255]),
        ...ligne(4, [29, 10, 1, 0], [4, 5, 6, 0])
    ], RVBA));
    assert.deepEqual(lu(img, [[0, 1], [1, 1]]), [[50, 30, 3], [54, 25, 6]]);
});

test('PNG : filtre inconnu, 16 bits, palette, niveaux de gris ou entrelacement, refusés avec leur raison', () => {
    const lignes = ligne(0, [1, 2, 3], [4, 5, 6]);
    assert.throws(() => pngPixels(pngDeLignes(2, 1, ligne(5, [1, 2, 3], [4, 5, 6]))), /filtre PNG inconnu : 5/);
    assert.throws(() => pngPixels(pngDeLignes(2, 1, lignes, { profondeur: 16 })), /PNG non géré : profondeur 16, type 2, entrelacement 0/);
    assert.throws(() => pngPixels(pngDeLignes(2, 1, lignes, { type: 3 })), /PNG non géré : profondeur 8, type 3, entrelacement 0/);
    assert.throws(() => pngPixels(pngDeLignes(2, 1, lignes, { type: 0 })), /PNG non géré : profondeur 8, type 0, entrelacement 0/);
    assert.throws(() => pngPixels(pngDeLignes(2, 1, lignes, { entrelacement: 1 })), /PNG non géré : profondeur 8, type 2, entrelacement 1/);
    // Témoin : les mêmes lignes, en RVB 8 bits sans entrelacement, sont lues.
    assert.deepEqual(lu(pngPixels(pngDeLignes(2, 1, lignes)), [[0, 0], [1, 0]]), [[1, 2, 3], [4, 5, 6]]);
});

test('PNG : fauxPng et pngSize, la taille et chaque pixel demandés', () => {
    const png = fauxPng(3, 2, (x, y) => [x, y, 200]);
    assert.deepEqual(pngSize(png), { width: 3, height: 2 });
    assert.deepEqual(lu(pngPixels(png), [[0, 0], [2, 0], [1, 1]]), [[0, 0, 200], [2, 0, 200], [1, 1, 200]]);
    assert.throws(() => pngSize(Buffer.from('pas une image')), /pas un PNG/);
});

/* ─── Scène exécutée (helpers/scene.mjs) ───────────────────
   Le seul harnais de scene.js et des modules de page : sources
   minuscules, écrites pour l'occasion. */
const SCENE_LINE = "import { initScene } from './assets/js/scene.js';";
const miniScene = body => `import * as THREE from '${THREE_SPEC}';\nimport { attachDrag } from './drag.js';\n`
    + `export function initScene(o) {\n${body}\n}`;

test('scène exécutée : imports réécrits dans l\'ordre, export retiré, import inconnu refusé', () => {
    const run = runScene({}, { src: miniScene('return `${typeof THREE.Vector3} ${typeof attachDrag}`;') });
    assert.equal(run.galaxy, 'function function');
    assert.deepEqual(run.imports, [THREE_SPEC, './drag.js']);
    assert.throws(() => runScene({}, { src: "import { x } from './autre.js';\nexport function initScene() {}" }),
        /import inattendu : \.\/autre\.js/);
});

test('scène exécutée : une seule liste de requêtes matchMedia, réponses suivant reduce, toute autre refusée', () => {
    const asks = ['(prefers-reduced-motion: reduce)', '(prefers-reduced-motion: no-preference)', '(max-width: 820px)'];
    const src = miniScene(`return ${JSON.stringify(asks)}.map(q => matchMedia(q).matches).join();`);
    assert.equal(runScene({}, { src }).galaxy, 'false,true,false');
    assert.equal(runScene({}, { src, reduce: true }).galaxy, 'true,false,false');
    assert.throws(() => runScene({}, { src: miniScene("matchMedia('(min-width: 821px)');") }),
        /matchMedia : requête inattendue \(min-width: 821px\)/);
});

test('scène exécutée : canevas, hôte et boîte des étiquettes du harnais, à la place de ceux de la page', () => {
    const src = miniScene(`o.host.addEventListener('pointerdown', () => {});
        o.canvas.addEventListener('click', () => {});
        const a = document.createElement('a');
        a.href = o.url;
        a.setAttribute('aria-label', 'nom, technologies');
        o.labelBox.appendChild(a);`);
    const run = runScene({ url: 'p.html#x', host: { id: 'scene-band' }, canvas: { id: 'scene' }, labelBox: { id: 'labels' } }, { src });
    assert.deepEqual([run.listeners.host, run.listeners.canvas], [['pointerdown'], ['click']]);
    assert.deepEqual(run.labels.map(a => [a.href, a.getAttribute('aria-label'), a.getAttribute('title')]), [['p.html#x', 'nom, technologies', null]]);
});

test('scène exécutée : THREE doublé garde caméra, sphères et halos, le reste répond sans planter', () => {
    const src = miniScene(`const m = new THREE.Mesh(null, null);
        m.position.set(1, 2, 3);
        m.scale.setScalar(4);
        const s = new THREE.Sprite(null);
        s.position.copy(m.position);
        s.scale.setScalar(5);
        new THREE.PerspectiveCamera(48, 1, 1, 2000).position.set(7, 8, 9);
        return +new THREE.Color('#fff').clone().lerp(null, .5).r;`);
    const run = runScene({}, { src });
    assert.equal(run.galaxy, 0);
    assert.deepEqual(run.camera(), { x: 7, y: 8, z: 9 });
    assert.deepEqual(run.heights(), [2]);
    assert.deepEqual(run.halos().map(h => [{ ...h.position }, { ...h.scale }]), [[{ x: 1, y: 2, z: 3 }, { x: 5, y: 5, z: 5 }]]);
});

test('module de page exécuté : import de la scène retiré, options reçues, scène et document injectés', () => {
    const page = `${SCENE_LINE}\nconst g = initScene({ host: document.getElementById('scene-band'), drag: true });\n`
        + "if (g) document.querySelectorAll('.c').forEach(c => { c.vu = g.objs.length; });";
    const [appel, ...reste] = runPageModule(page);
    assert.deepEqual([appel.host.id, appel.drag, reste.length], ['scene-band', true, 0]);
    const cartes = [{}];
    runPageModule(page, { galaxy: { objs: [1, 2] }, document: { getElementById: id => ({ id }), querySelectorAll: () => cartes } });
    assert.equal(cartes[0].vu, 2);
    assert.throws(() => runPageModule('initScene({});'), /import de initScene introuvable/);
    // Refusé parce que vm le lit comme une erreur de syntaxe : le type est
    // vérifié, pas le texte de V8. Par son nom : l'erreur vient du contexte
    // vm, une autre SyntaxError que celle d'ici.
    assert.throws(() => runPageModule(`${SCENE_LINE}\nimport { x } from './y.js';`), e => e?.name === 'SyntaxError');
});

// Suite complète, cinq Edge de test à la fois : le listage des processus par PowerShell, à la fermeture d'Edge, a mis
// plus de ses 10 s une fois (revue de la tâche 9, lot 4). close() s'arrêtait là : crochet after en échec, suite rouge
// avec tous ses tests verts, profil d'Edge laissé sur le disque. Le banc reprend donc la fermeture une fois.
test('fermeture d\'Edge sous charge : un listage des processus trop lent est repris une fois ; un second échec et toute autre erreur sont rendus', async () => {
    const lent = () => new Error('processusDe : listage des processus sans réponse après 10000 ms (powershell.exe arrêté)');
    // Chaque appel de la fermeture lève l'erreur de son rang, ou réussit : [nombre d'appels, issue].
    const jouer = async erreurs => {
        let n = 0;
        const issue = await fermerSousCharge(async () => { const e = erreurs[n++]; if (e) throw e; }).then(() => 'fermé', e => e.message);
        return [n, issue];
    };
    assert.deepEqual(await jouer([]), [1, 'fermé']);
    assert.deepEqual(await jouer([lent()]), [2, 'fermé'], 'listage lent une fois : fermeture reprise et menée au bout');
    assert.deepEqual(await jouer([lent(), lent()]), [2, lent().message], 'deux fois : l\'erreur est rendue, pas de troisième essai');
    assert.deepEqual(await jouer([new Error('EBUSY')]), [1, 'EBUSY'], 'autre erreur : rendue telle quelle, sans reprise');
    assert.deepEqual(await jouer([lent(), new Error('EBUSY')]), [2, 'EBUSY'], 'erreur de la reprise : rendue');
});

test('fermeture d\'Edge sous charge : le motif reconnu est le message que processusDe écrit vraiment, et le banc ferme Edge par là', async () => {
    // 1 ms : le listage n'a pas le temps de répondre, il est arrêté.
    await assert.rejects(processusDe('aucun processus ne porte ce nom', { delai: 1 }), e => LISTAGE_LENT.test(e.message));
    assert.match(readText('tests/helpers/dedale-banc.mjs'), /fermer: async \(\) => \{ try \{ await fermerSousCharge\(\(\) => edge\.close\(\)\); \} finally \{ await tour\.rendre\(\); \} \}/);
});

// Quatre fichiers de test ouvraient chacun leur Edge en même temps (node --test joue les fichiers en parallèle) : à chaque
// suite complète un test différent tombait par lenteur (revue de la tâche 9 : cinq pannes en sept passages). Les bancs
// passent donc à tour de rôle, `places` à la fois (un seul par défaut), d'un processus à l'autre.
const SANS_TOUR = process.platform !== 'win32' && 'tour pris sous Windows seulement';
const horizon = ms => new Promise(r => setTimeout(r, ms));
test('tour d\'Edge : `places` bancs à la fois, le suivant attend qu\'une place soit rendue ; une place rendue deux fois ne casse rien', { skip: SANS_TOUR }, async () => {
    const nom = `test-tour-${process.pid}-a`;
    const a = await prendreTour({ nom, places: 2 }), b = await prendreTour({ nom, places: 2 });
    assert.deepEqual([a.place, b.place], [0, 1]);
    let troisieme = null;
    const c = prendreTour({ nom, places: 2, pas: 20 }).then(t => (troisieme = t));
    await horizon(200);   // dix tours d'attente : toujours rien
    assert.equal(troisieme, null, 'pas de place tant que les deux sont prises');
    await a.rendre();
    assert.equal((await c).place, 0, 'la place rendue est reprise');
    await a.rendre();
    assert.equal((await prendreTour({ nom, places: 2, attente: 100, pas: 20 })).place, null, 'rendre deux fois ne libère pas la place d\'un autre');
    await b.rendre();
    await troisieme.rendre();
});

test('tour d\'Edge : au bout de l\'attente le banc passe quand même ; la place d\'un processus arrêté brutalement est libre aussitôt', { skip: SANS_TOUR }, async () => {
    const nom = `test-tour-${process.pid}-b`, module = new URL('./helpers/edge-charge.mjs', import.meta.url).href;
    // Un autre processus prend la seule place et la garde.
    const autre = spawn(process.execPath, ['--input-type=module', '-e', `const { prendreTour } = await import(${JSON.stringify(module)}); await prendreTour({ nom: ${JSON.stringify(nom)}, places: 1 }); console.log('pris'); setInterval(() => {}, 1000);`], { stdio: ['ignore', 'pipe', 'inherit'] });
    try {
        await new Promise((res, rej) => { autre.stdout.once('data', res); autre.once('exit', code => rej(new Error(`processus sorti (${code}) avant d'avoir pris la place`))); });
        const t0 = Date.now(), sans = await prendreTour({ nom, places: 1, attente: 300, pas: 20 });
        assert.equal(sans.place, null, 'place tenue par l\'autre processus : aucune place');
        assert.ok(Date.now() - t0 >= 300 && Date.now() - t0 < 5000, `attente bornée (${Date.now() - t0} ms)`);
        await sans.rendre();
        const sorti = new Promise(r => autre.once('exit', r));
        autre.kill();
        await sorti;
        const apres = await prendreTour({ nom, places: 1, attente: 5000, pas: 20 });
        assert.equal(apres.place, 0, 'place libérée par l\'arrêt du processus');
        await apres.rendre();
    } finally {
        autre.kill();
    }
});

test('tour d\'Edge : le banc prend son tour avant de lancer Edge et le rend à la fermeture, même ratée ; une seule place', () => {
    const banc = readText('tests/helpers/dedale-banc.mjs');
    assert.ok(banc.indexOf('const tour = await prendreTour();') > 0 && banc.indexOf('const tour = await prendreTour();') < banc.indexOf('await launch({ barres })'), 'tour pris avant launch()');
    assert.match(banc, /catch \(e\) \{\s*try \{ await edge\?\.close\(\); \} finally \{ await tour\.rendre\(\); \}\s*throw e;/, 'Edge fermé et tour rendu si le lancement échoue');
    assert.match(readText('tests/helpers/edge-charge.mjs'), /export async function prendreTour\(\{ nom = 'dedale-banc-edge', places = 1,/);
});
