import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script, createContext } from 'node:vm';
import { readText } from './helpers/html.mjs';
import { loadCSS, rulesFor } from './helpers/css.mjs';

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
