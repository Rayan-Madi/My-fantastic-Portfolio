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

/* ─── Focus clavier dans la barre collante ─────────────────
   scroll-padding-top (html) réserve en haut de la fenêtre la bande de la
   barre : un élément qui reçoit le focus et dont la zone de défilement
   (sa boîte, agrandie de scroll-margin) commence dans cette bande est
   jugé caché, et le navigateur fait défiler la page pour le montrer
   (CSSOM View, scrollIntoView « nearest »). Les liens et le bouton de la
   barre y sont toujours, et la barre suit la fenêtre : chaque Tab dans
   la barre remontait la page pour rien (relevé Edge, /mesprojets en
   1440×900 depuis y = 1189 : 732, 275, 0). Ici, pour chaque élément
   focalisable de l'en-tête des trois pages, avec et sans JS, aux deux
   largeurs et aux hauteurs de barre que ui.js publie, la zone d'une boîte
   posée n'importe où dans la barre doit tenir entre la bande réservée et
   le bas d'une fenêtre de téléphone en paysage, sans s'inverser (haut
   sous le bas : chaque moteur la traite à sa façon). Hors de la barre,
   rien ne change : la cible d'une ancre s'arrête à 12 px sous la barre,
   et aucun élément focalisable ne passe dessous. */
const HEADER_HEIGHTS = [57, 64, 102];   // une ligne, valeur par défaut, deux lignes
const WINDOW_H = 375;                   // téléphone en paysage : la fenêtre la plus basse
const isFocusable = n => ['button', 'input', 'select', 'textarea'].includes(n.tag) || 'tabindex' in n.attrs
    || (n.tag === 'a' && 'href' in n.attrs);

// Longueur en px d'une valeur calculée : px, calc() avec + - * / et
// parenthèses, var() pris dans `vars` ; « non géré » pour le reste.
function pxOf(value, vars) {
    if (value === undefined || value === 'auto') return 0;
    const src = String(value).replace(/var\(\s*(--[\w-]+)\s*\)/g, (_, name) => {
        if (!(name in vars)) throw new Error(`variable non gérée : ${name} dans ${value}`);
        return vars[name];
    });
    const toks = src.replace(/calc\(/g, '(').match(/\d*\.?\d+(?:px)?|[-+*/()]|\S+/g) ?? [];
    let k = 0;
    const fail = () => { throw new Error(`longueur non gérée : ${value}`); };
    const factor = () => {
        const t = toks[k++];
        if (t === '(') { const v = sum(); if (toks[k++] !== ')') fail(); return v; }
        if (t === '-') { const v = factor(); return { n: -v.n, len: v.len }; }
        const m = /^(\d*\.?\d+)(px)?$/.exec(t ?? '');
        if (!m) fail();
        return { n: Number(m[1]), len: m[2] ? 1 : 0 };
    };
    const product = () => {
        let v = factor();
        while (toks[k] === '*' || toks[k] === '/') {
            const op = toks[k++], w = factor();
            if (op === '/' && w.len) fail();
            v = op === '*' ? { n: v.n * w.n, len: v.len + w.len } : { n: v.n / w.n, len: v.len };
        }
        return v;
    };
    const sum = () => {
        let v = product();
        while (toks[k] === '+' || toks[k] === '-') {
            const op = toks[k++], w = product();
            if (v.len !== w.len && v.n !== 0 && w.n !== 0) fail();
            v = { n: op === '+' ? v.n + w.n : v.n - w.n, len: Math.max(v.len, w.len) };
        }
        return v;
    };
    const v = sum();
    if (k !== toks.length || (v.len !== 1 && v.n !== 0)) fail();
    return v.n;
}

function scrollOffsetProblems(replace = {}) {
    const out = [], targets = new Map();
    for (const t of anchorTargets()) {
        const [page, id] = t.split('#');
        targets.set(page, [...(targets.get(page) ?? []), id]);
    }
    for (const page of PAGES) {
        const doc = loadPage(page), rules = pageRules(doc, replace);
        const html = byTag(doc, 'html')[0], header = byTag(doc, 'header')[0];
        if (!header) { out.push(`${page} : pas d'en-tête`); continue; }
        const inBar = all(header, isFocusable);
        if (!inBar.length) out.push(`${page} : aucun élément focalisable dans la barre, rien à vérifier`);
        // Hors de la barre ; le contenu du <dialog>, fixe dans le top layer, ne fait pas défiler la page
        const inDialog = n => { for (let p = n.parent; p; p = p.parent) if (p.tag === 'dialog') return true; return false; };
        const outside = all(doc, n => isFocusable(n) && !inBar.includes(n) && !inDialog(n));
        const anchored = (targets.get(page) ?? []).map(id => byId(doc, id));
        for (const js of [true, false]) {
            html.attrs.class = js ? 'js' : '';
            for (const width of ANCHOR_WIDTHS) {
                for (const h of HEADER_HEIGHTS) {
                    const env = { width }, vars = { '--header-h': `${h}px` };
                    const where = n => `${page}${js ? '' : ' sans JS'}, ${width} px, barre de ${h} px : ${who(n)}`;
                    const pad = pxOf(cascaded(rules, html, 'scroll-padding-top', env), vars);
                    const margin = (n, side) => pxOf(cascaded(rules, n, `scroll-margin-${side}`, env), vars);
                    for (const n of inBar) {
                        // Boîte [t, b], 0 ≤ t ≤ b ≤ h ; zone de défilement [t - haut, b + bas]
                        const top = -margin(n, 'top'), bottom = margin(n, 'bottom');
                        if (top < pad) out.push(`${where(n)} : la page défile au focus (zone dès ${top} px, bande réservée ${pad} px)`);
                        if (h + bottom > WINDOW_H) out.push(`${where(n)} : zone jusqu'à ${h + bottom} px, sous une fenêtre de ${WINDOW_H} px`);
                        if (top > bottom) out.push(`${where(n)} : zone inversée (haut à ${top} px, bas à ${bottom} px d'une boîte plate en 0)`);
                    }
                    for (const n of outside) {
                        const stop = pad + margin(n, 'top');
                        if (stop < h) out.push(`${where(n)} : s'arrête à ${stop} px du haut, sous la barre`);
                    }
                    for (const n of anchored) {
                        const stop = pad + margin(n, 'top');
                        if (stop !== h + 12) out.push(`${where(n)} : cible d'ancre à ${stop} px du haut, pas ${h + 12}`);
                    }
                }
            }
        }
    }
    return [...new Set(out)];
}

test('barre collante : le focus clavier de ses liens ne fait pas défiler la page, les ancres restent à 12 px sous elle', () => {
    assert.deepEqual(scrollOffsetProblems(), []);
});

// Témoins : chaque défaut, appliqué à base.css, doit être signalé.
const BAR_RULE = /\r?\nheader \* \{[^}]*\}/;
const FOCUS_WITNESSES = [
    ['règle de la barre retirée (état d\'avant)', src => src.replace(BAR_RULE, ''),
        ['mesprojets.html, 1280 px, barre de 64 px : <a.logo> : la page défile au focus (zone dès 0 px, bande réservée 76 px)',
            'mesprojets.html sans JS, 375 px, barre de 57 px : <button#hamburger-icon> : la page défile au focus']],
    ['décalage vers le haut seul, zone inversée', src => src.replace(/\r?\n\s*scroll-margin-bottom: calc\(var\(--header-h\) \+ 12px\);/, ''),
        ['index.html, 1280 px, barre de 64 px : <a.logo> : zone inversée (haut à 76 px, bas à 0 px d\'une boîte plate en 0)']],
    ['décalage figé à 76 px, barre sur deux lignes', src => src.replace('calc(-1 * (var(--header-h) + 12px))', '-76px'),
        ['contact.html, 375 px, barre de 102 px : <a.logo> : la page défile au focus (zone dès 76 px, bande réservée 114 px)']],
    ['règle limitée aux liens du menu', src => src.replace('header * {', '.nav-links a {'),
        ['index.html, 1280 px, barre de 64 px : <a.logo> : la page défile', 'index.html, 375 px, barre de 64 px : <button#hamburger-icon> : la page défile']],
    ['règle étendue à toute la page', src => src.replace('header * {', '* {'),
        ['mesprojets.html, 1280 px, barre de 64 px : <article#battle> : cible d\'ancre à 0 px du haut, pas 76',
            'mesprojets.html, 1280 px, barre de 64 px : <button.play-demo> : s\'arrête à 0 px du haut, sous la barre']]
];
for (const [name, edit, expectedParts] of FOCUS_WITNESSES) {
    test(`témoin barre collante : ${name}, est signalé`, () => {
        const problems = scrollOffsetProblems(brokenCSS(edit));
        for (const part of expectedParts) {
            assert.ok(problems.some(p => p.includes(part)), `attendu « ${part} », obtenu ${JSON.stringify(problems.slice(0, 5))}…`);
        }
    });
}

// Contre-témoin : autre correction valable (décalage porté par le contenu,
// rien sur html ni sur la barre) ; le test lit l'effet, pas le texte.
test('contre-témoin barre collante : décalage sur main et footer au lieu de html, rien de signalé', () => {
    const replace = brokenCSS(src => src.replace(' scroll-padding-top: calc(var(--header-h) + 12px);', '')
        .replace(BAR_RULE, '\nmain *, footer * { scroll-margin-top: calc(var(--header-h) + 12px); }'));
    assert.ok(!replace[BASE_CSS].includes('scroll-padding-top'), 'scroll-padding-top doit avoir disparu');
    assert.deepEqual(scrollOffsetProblems(replace), []);
});
