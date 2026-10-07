import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script, createContext } from 'node:vm';
import { PAGES, all, byId, byTag, hasClass, loadPage, localRefs, parseHTML, readText } from './helpers/html.mjs';
import { loadCSS, pageRules, rulesFor } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';

test('base.css : hauteur de barre par défaut et marge de défilement', () => {
    const rules = loadCSS('assets/css/base.css');
    assert.ok(rulesFor(rules, ':root', { media: null }).some(r => r.decls['--header-h'] === '64px'));
    assert.ok(rulesFor(rules, 'html', { media: null }).some(r => r.decls['scroll-padding-top'] === 'calc(var(--header-h) + 12px)'));
});

test('ui.js publie la hauteur réelle de la barre', () => {
    const js = readText('assets/js/ui.js');
    assert.match(js, /new ResizeObserver\(/);
    assert.match(js, /setProperty\('--header-h'/);
});

/* ─── ui.js exécuté ────────────────────────────────────────
   Le test ci-dessus lit le texte de ui.js : publier une valeur figée,
   ne jamais observer la barre ou tronquer au lieu d'arrondir y restait
   vert. Ici ui.js tourne sur une page minimale dont la barre mesure
   57,4 px, puis 101,6 px (passage sur deux lignes) : --header-h doit
   suivre, arrondie au pixel. Le ResizeObserver factice imite le
   navigateur : une première notification à l'image suivant observe(),
   puis une à chaque changement de taille de l'élément observé. */
const UI_JS = 'assets/js/ui.js';

function runUi(src) {
    const props = {}, observers = [], pending = [];
    let height = 57.4;
    const header = {
        classList: { toggle() {} },
        getBoundingClientRect: () => ({ x: 0, y: 0, top: 0, left: 0, width: 1000, right: 1000, height, bottom: height })
    };
    const document = {
        documentElement: { style: { setProperty: (name, value) => { props[name] = value; } } },
        getElementById: () => null,
        querySelector: sel => sel === 'header' ? header : null,
        querySelectorAll: () => [],
        addEventListener() {}
    };
    class ResizeObserver {
        constructor(cb) { this.cb = cb; this.targets = []; observers.push(this); }
        observe(el) { this.targets.push(el); pending.push(this); }
        unobserve(el) { this.targets = this.targets.filter(t => t !== el); }
        disconnect() { this.targets = []; }
    }
    const notify = obs => { if (obs.targets.includes(header)) obs.cb([{ target: header }], obs); };
    const frame = () => { for (const obs of pending.splice(0)) notify(obs); };
    const sandbox = {
        document, scrollY: 0, addEventListener() {}, ResizeObserver,
        IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} }
    };
    sandbox.window = sandbox;
    createContext(sandbox);
    new Script(src, { filename: UI_JS }).runInContext(sandbox);
    return {
        value: () => props['--header-h'],
        frame,
        resize: h => { height = h; frame(); observers.forEach(notify); }
    };
}

// Écarts au comportement attendu, [] si tout va bien.
function headerProblems(src = readText(UI_JS)) {
    let ui;
    try { ui = runUi(src); } catch (e) { return [`ui.js plante : ${e.message}`]; }
    const out = [];
    ui.frame();
    if (ui.value() !== '57px') out.push(`au chargement : ${ui.value()}`);
    ui.resize(101.6);
    if (ui.value() !== '102px') out.push(`après redimensionnement : ${ui.value()}`);
    return out;
}

test('ui.js exécuté : --header-h suit la hauteur de la barre, arrondie', () => {
    assert.deepEqual(headerProblems(), []);
});

// Témoins : chaque défaut, appliqué à ui.js, doit être signalé.
function broken(from, to) {
    const src = readText(UI_JS);
    const out = typeof from === 'function' ? from(src) : src.replace(from, to);
    assert.notEqual(out, src, 'le défaut doit modifier ui.js');
    assert.doesNotThrow(() => new Script(out), 'le défaut doit rester du JavaScript valide');
    return out;
}
const MEASURE = '`${Math.round(header.getBoundingClientRect().height)}px`';
const WITNESSES = [
    ['valeur figée à 64px', () => broken(MEASURE, "'64px'"),
        ['au chargement : 64px', 'après redimensionnement : 64px']],
    ['barre jamais observée', () => broken('new ResizeObserver(publish).observe(header);', 'new ResizeObserver(publish);'),
        ['après redimensionnement : 57px']],
    ['hauteur tronquée (Math.floor)', () => broken('Math.round(header', 'Math.floor(header'),
        ['après redimensionnement : 101px']],
    ['mauvaise propriété (--header-height)', () => broken("setProperty('--header-h'", "setProperty('--header-height'"),
        ['au chargement : undefined', 'après redimensionnement : undefined']],
    ['bloc « Liseré » d\'avant la tâche', () => broken(src => src.replace(
        /\r?\n\r?\n {8}\/\/ --header-h sert[\s\S]*?publish\(\);(?=\r?\n {4}\})/, '')),
        ['au chargement : undefined', 'après redimensionnement : undefined']]
];
for (const [name, make, expected] of WITNESSES) {
    test(`témoin : ${name}, est signalé`, () => {
        assert.deepEqual(headerProblems(make()), expected);
    });
}

// Contre-témoin : sans l'appel direct, la première notification de
// l'observateur publie la hauteur ; le test lit l'effet, pas le texte.
test('contre-témoin : publication laissée à la première notification, rien de signalé', () => {
    const src = broken(/\r?\n {8}publish\(\);(?=\r?\n {4}\})/, '');
    assert.deepEqual(headerProblems(src), []);
});

/* ─── Cibles d'ancre ───────────────────────────────────────
   Le navigateur place la cible d'une ancre d'après sa boîte du moment,
   à scroll-padding-top sous la barre. Deux défauts relevés dans Edge,
   tous deux à 3 px de la barre au lieu de 12 :
   - #battle, pas encore apparue, portait encore le décalage de .reveal
     (translateY de 9 px) et remontait de 9 px à l'apparition ;
   - #femed à 1280 px, dans le premier écran : ui.js la fait apparaître
     avant qu'Edge ne pose :target (après le chargement), et sa
     transition de transform tournait encore au calcul du défilement.
   Ici la cascade des feuilles de la page est calculée pour la cible et
   ses ancêtres dans quatre états (apparue ou non, :target posée ou non)
   et les deux ordres sont joués : au moment du défilement, rien de ce
   qui déplace une boîte ne doit être en transition ni changer ensuite.
   Une transition démarre quand la valeur change et que l'état d'arrivée
   la couvre (transition-property, durée non nulle) ; elle s'arrête net
   si un état suivant ne la couvre plus. */
const MOVES = { transform: 'none', translate: 'none', top: 'auto', 'margin-top': '0' };
const ANCHOR_WIDTHS = [375, 1280];
const BASE_CSS = 'assets/css/base.css';
const who = n => `<${n.tag}${n.attrs.id ? '#' + n.attrs.id : n.attrs.class ? '.' + n.attrs.class : ''}>`;

// Cibles des liens <a> du site vers l'une de ses pages : « page.html#id ».
function anchorTargets() {
    const out = new Set();
    for (const page of PAGES) {
        for (const { tag, value } of localRefs(loadPage(page))) {
            const [path, id] = value.split('#');
            if (tag !== 'a' || !id) continue;
            let file = path === '' ? page : (path.replace(/^\//, '') || 'index.html');
            if (!file.includes('.')) file += '.html';   // adresse courte : /mesprojets
            if (PAGES.includes(file)) out.add(`${file}#${id}`);
        }
    }
    return [...out];
}

// La transition déclarée couvre-t-elle p avec une durée non nulle ?
function covers(p, props = 'all', durations = '0s') {
    const names = props.split(',').map(x => x.trim()), times = durations.split(',').map(x => x.trim());
    const i = names.findLastIndex(x => x === p || x === 'all');
    if (i < 0) return false;
    const time = times[i % times.length], m = /^([+-]?(?:\d*\.)?\d+)(m?s)$/i.exec(time);
    if (!m) throw new Error(`durée non gérée : ${time}`);
    return Number(m[1]) > 0;
}

// Écarts : la cible ou un de ses ancêtres bouge au moment du défilement ou après.
function anchorProblems(doc, rules, id, label = id) {
    byTag(doc, 'html')[0].attrs.class = 'js';
    const chain = [];
    for (let n = byId(doc, id); n && !n.tag.startsWith('#'); n = n.parent) chain.push(n);
    if (!chain.length) return [`${label} : cible introuvable`];
    const reveals = all(doc, n => hasClass(n, 'reveal')), served = reveals.map(n => n.attrs.class);
    const names = chain.map(who);
    const out = [];
    for (const width of ANCHOR_WIDTHS) {
        for (const reducedMotion of [false, true]) {
            const where = `${label}, ${width} px${reducedMotion ? ', mouvement réduit' : ''}`;
            // Par nœud de la chaîne et par propriété : valeur, et transition qui la couvre
            const state = (shown, aimed) => {
                reveals.forEach((n, i) => { n.attrs.class = shown ? `${served[i]} in` : served[i]; });
                const env = { width, reducedMotion, target: aimed ? id : undefined };
                const get = (n, p) => cascaded(rules, n, p, env);
                const res = chain.map(n => Object.fromEntries(Object.entries(MOVES).map(([p, initial]) => [p, {
                    value: (get(n, p) ?? initial).replace(/^0px$/, '0'),
                    animated: covers(p, get(n, 'transition-property'), get(n, 'transition-duration'))
                }])));
                reveals.forEach((n, i) => { n.attrs.class = served[i]; });
                return res;
            };
            const hidden = state(false, false), shown = state(true, false), aimed = state(false, true), final = state(true, true);
            chain.forEach((n, k) => Object.keys(MOVES).forEach(p => {
                const [h, s, a, f] = [hidden, shown, aimed, final].map(st => st[k][p]);
                const say = what => out.push(`${where} : ${names[k]} ${p} ${what}`);
                // Apparue d'abord (premier écran), puis :target et défilement
                let running = h.value !== s.value && s.animated;
                if (running && !f.animated) running = false;
                if (!running && s.value !== f.value && f.animated) running = true;
                if (running) say('en transition au défilement (apparue avant :target)');
                // :target et défilement d'abord, puis apparition
                if (h.value !== a.value && a.animated) say('en transition au défilement (:target avant l\'apparition)');
                else if (a.value !== f.value) say(`${a.value} puis ${f.value}`);
            }));
        }
    }
    return out;
}

function siteAnchorProblems(replace = {}) {
    return anchorTargets().flatMap(target => {
        const [page, id] = target.split('#');
        const doc = loadPage(page);
        return anchorProblems(doc, pageRules(doc, replace), id, target);
    });
}

test('cibles d\'ancre : la cible et ses ancêtres ne bougent ni pendant ni après le défilement', () => {
    const targets = anchorTargets();
    assert.ok(targets.includes('mesprojets.html#battle'), targets.join(', '));
    assert.ok(targets.some(t => { const [page, id] = t.split('#'); return hasClass(byId(loadPage(page), id), 'reveal'); }),
        'aucune cible .reveal : la vérification ne porterait sur rien');
    assert.deepEqual(siteAnchorProblems(), []);
});

// Témoins : chaque défaut, appliqué à base.css, doit être signalé.
const TARGET_RULE = /\r?\n[^\n]*\.js \.reveal:target[^\n]*\{[^}]*\}/;
function brokenCSS(edit) {
    const src = readText(BASE_CSS), out = edit(src);
    assert.notEqual(out, src, 'le défaut doit modifier base.css');
    return { [BASE_CSS]: out };
}
const transformOf = (id, w) => `mesprojets.html#${id}, ${w} px : <article#${id}> transform`;
const MOVING = (id, w) => `${transformOf(id, w)} en transition au défilement (apparue avant :target)`;
const EARLY = (id, w) => `${transformOf(id, w)} en transition au défilement (:target avant l'apparition)`;
const RISES = (id, w) => `${transformOf(id, w)} translateY(9px) puis none`;
const expected = (...kinds) => ['femed', 'battle', 'vitrine'].flatMap(id => ANCHOR_WIDTHS.flatMap(w => kinds.map(k => k(id, w))));
const CSS_WITNESSES = [
    ['base.css d\'avant la correction (aucune règle :target)', src => src.replace(TARGET_RULE, ''),
        expected(MOVING, RISES)],
    ['règle :target sans transition-property (relevé #femed à 1280 px)',
        src => src.replace(TARGET_RULE, '\n.js .reveal:target { transform: none; }'), expected(MOVING)],
    ['règle :target qui anime son propre décalage',
        src => src.replace(TARGET_RULE, '\n.js .reveal:target { transform: none; transition: transform .5s; }'), expected(MOVING, EARLY)],
    ['règle :target réservée au mouvement réduit', src => src.replace(TARGET_RULE, '')
        .replace('@media (prefers-reduced-motion: reduce) {', m => `${m}\n    .js .reveal:target { transform: none; transition-property: opacity; }`),
        expected(MOVING, RISES)],
    ['règle :target trop faible, écrasée par .js .reveal et .reveal.in', src => src.replace(TARGET_RULE, '')
        .replace('.js .reveal {', '.reveal:target { transform: none; transition-property: opacity; }\n.js .reveal {'),
        expected(MOVING, RISES)]
];
for (const [name, edit, list] of CSS_WITNESSES) {
    test(`témoin : ${name}, est signalé`, () => {
        assert.deepEqual(siteAnchorProblems(brokenCSS(edit)), list);
    });
}

test('témoin : cible dans un conteneur .reveal, l\'ancêtre est signalé', () => {
    const doc = parseHTML('<html><body><main><div class="reveal"><section id="x">x</section></div></main></body></html>');
    assert.deepEqual(anchorProblems(doc, loadCSS(BASE_CSS), 'x'), ANCHOR_WIDTHS.flatMap(w => [
        `x, ${w} px : <div.reveal> transform en transition au défilement (apparue avant :target)`,
        `x, ${w} px : <div.reveal> transform translateY(9px) puis none`]));
});

// Contre-témoins : le test lit l'effet sur la boîte, pas le texte.
test('contre-témoin : apparition en fondu seul, sans règle :target, rien de signalé', () => {
    const replace = brokenCSS(src => src.replace(TARGET_RULE, '')
        .replace('.js .reveal { opacity: 0; transform: translateY(9px); }', '.js .reveal { opacity: 0; }'));
    assert.ok(!replace[BASE_CSS].includes('translateY(9px)'), 'le décalage doit avoir disparu');
    assert.deepEqual(siteAnchorProblems(replace), []);
});

test('contre-témoin : autre correction valable (cible visible, sans transition), rien de signalé', () => {
    const replace = brokenCSS(src => src.replace(TARGET_RULE, '\n.js .reveal:target { opacity: 1; transform: none; transition: none; }'));
    assert.deepEqual(siteAnchorProblems(replace), []);
});
