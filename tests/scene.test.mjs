import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { runInNewContext, Script } from 'node:vm';
import { attachDrag } from '../assets/js/drag.js';
import { PAGES, loadPage, parseHTML, byTag, byId, descendants, text, readText } from './helpers/html.mjs';
import { loadCSS, rulesFor, pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';

const moduleScript = page => byTag(loadPage(page), 'script').filter(s => s.attrs.type === 'module').map(text).join('\n');

test('accueil : glisser activé', () => {
    assert.match(moduleScript('index.html'), /drag:\s*true/);
});

test('Projets et Contact : scène décorative, sans glisser', () => {
    for (const page of ['mesprojets.html', 'contact.html']) assert.doesNotMatch(moduleScript(page), /drag:/, page);
});

/* ─── Glisser : l'option que la scène reçoit vraiment ─────
   Les deux tests ci-dessus cherchent « drag: » dans le texte du module :
   `// drag: true,` passait sur l'accueil. Ici le module de chaque page
   est exécuté, initScene et document remplacés par des doublures, et
   l'on lit l'option drag que la scène reçoit. Seule la ligne d'import de
   la scène est retirée ; tout autre import fait échouer le test. */
const SCENE_IMPORT = "import { initScene } from './assets/js/scene.js';";
function sceneCalls(src) {
    const body = src.replace(SCENE_IMPORT, '');
    if (body === src) throw new Error('import de initScene introuvable dans le module');
    const calls = [];
    runInNewContext(`'use strict';\n${body}`, {
        initScene: o => { calls.push(o); return null; },
        document: { getElementById: id => ({ id }), querySelectorAll: () => [] }
    });
    return calls;
}

/* Spec 3.6 : à l'accueil, pointerdown est écouté sur #scene-band, la
   bande qui reçoit touch-action: pan-y pinch-zoom (tests de la cascade,
   plus bas, sur le même identifiant BAND_ID). scene.js écoute o.host :
   l'hôte reçu par la scène doit donc être cette bande. Sur #hero, voisin
   de la bande, glisser sur la galaxie ne la tournerait plus et un glissé
   de souris sur le texte d'accueil tournerait la caméra. La doublure de
   getElementById rend { id } : l'hôte se lit par son identifiant. */
const BAND_ID = 'scene-band';
function dragProblems(page, src = moduleScript(page)) {
    const calls = sceneCalls(src);
    if (calls.length !== 1) return [`${page} : ${calls.length} appel(s) à initScene, 1 attendu`];
    const { drag, host } = calls[0], home = page === 'index.html', out = [];
    if (!(home ? drag === true : !drag)) out.push(`${page} : drag = ${drag}, attendu ${home ? 'true' : 'absent ou faux'}`);
    if (home && host?.id !== BAND_ID) out.push(`${page} : hôte = ${host?.id ?? host}, attendu ${BAND_ID}`);
    return out;
}

test('glisser : la scène de l\'accueil reçoit drag: true et l\'hôte #scene-band, celles de Projets et Contact pas de drag', () => {
    assert.deepEqual(PAGES.flatMap(page => dragProblems(page)), []);
});

const BAND_HOST = "host: document.getElementById('scene-band')";
const DRAG_DEFECTS = [
    ['accueil : drag: true commenté par //', 'index.html', s => s.replace(/drag: true,/, '// drag: true,')],
    ['accueil : drag: true dans un bloc de commentaire', 'index.html', s => s.replace(/drag: true,/, '/*\n            drag: true,\n            */')],
    ['accueil : drag: false', 'index.html', s => s.replace(/drag: true,/, 'drag: false,')],
    ['accueil : drag: true sorti de l\'appel à initScene', 'index.html',
        s => s.replace(/drag: true,/, '').replace('const galaxy = initScene(', 'const reglages = { drag: true };\n        const galaxy = initScene(')],
    ['accueil : second appel à initScene, sans drag', 'index.html',
        s => s.replace('// Survoler', "initScene({ canvas: document.getElementById('scene'), host: document.getElementById('scene-band'), nodes: [] });\n\n        // Survoler")],
    ['accueil : glisser écouté sur #hero', 'index.html', s => s.replace(BAND_HOST, "host: document.getElementById('hero')")],
    ['accueil : glisser écouté sur le canevas', 'index.html', s => s.replace(BAND_HOST, "host: document.getElementById('scene')")],
    ['accueil : hôte retiré de l\'appel', 'index.html', s => s.replace(`${BAND_HOST},`, '')],
    ['Projets : drag: true ajouté', 'mesprojets.html', s => s.replace('camY:', 'drag: true,\n            camY:')],
    ['Contact : drag: true ajouté', 'contact.html', s => s.replace('camY:', 'drag: true,\n            camY:')]
];
for (const [name, page, defect] of DRAG_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const src = moduleScript(page), broken = defect(src);
        assert.notEqual(broken, src, `le défaut doit modifier le module de ${page}`);
        const found = dragProblems(page, broken);
        assert.ok(found.length > 0 && found.every(p => p.startsWith(`${page} : `)), `signalé : ${JSON.stringify(found)}`);
    });
}

test('scene.js délègue le glisser à drag.js', () => {
    const js = readText('assets/js/scene.js');
    assert.match(js, /import \{ attachDrag \} from '\.\/drag\.js';/);
    assert.match(js, /if \(o\.drag\) attachDrag\(o\.host, window,/);
    assert.doesNotMatch(js, /addEventListener\('pointerdown'/);
});

test('plongée de caméra coupée en mouvement réduit', () => {
    assert.match(readText('assets/js/scene.js'), /if \(o\.dive && !reduceMotion\)/);
});

test('bande de galaxie : défilement vertical et zoom laissés au navigateur', () => {
    assert.ok(rulesFor(loadCSS('assets/css/accueil.css'), '.scene-band', { media: null })
        .some(r => r.decls['touch-action'] === 'pan-y pinch-zoom'));
});

/* ─── Scène exécutée ───────────────────────────────────────
   Les gardes de rotation, de branchement et de mouvement réduit lisaient
   des lignes de scene.js : une autre écriture du même défaut passait (une
   caméra placée sans l'angle, drag remis à zéro après chaque image). La
   scène tourne donc pour de vrai, dans un contexte vm : THREE remplacé par
   une doublure qui garde la position de la caméra et des sphères, le
   navigateur par de petites doublures (matchMedia, document, window,
   requestAnimationFrame, IntersectionObserver), drag.js tel quel. Les
   images avancent à la main, 16 ms chacune, et l'on lit ce que la page
   montrerait : la caméra, la hauteur du nœud, les écouteurs posés sur
   l'hôte, le canevas, window et document. Seuls les imports et l'export
   sont réécrits ; un import mis en commentaire le reste, et le nom manque
   à l'exécution comme dans le navigateur. Math.random rend 0 : la phase
   de respiration du nœud est fixe. */
const SCENE = readText('assets/js/scene.js');
const IMPORTS = /import\s+(?:\*\s+as\s+(\w+)|(\{[^}]*\}))\s+from\s+'([^']+)';/g;
const asScript = src => `'use strict';\nMath.random = () => 0;\n${src
    .replace(IMPORTS, (_, ns, names, spec) => `const ${ns ?? names} = __import('${spec}');`)
    .replace('export function initScene(', 'function initScene(')}\n;initScene`;

// Doublure à tout faire : propriété, appel ou new rendent une doublure,
// et une doublure lue comme nombre (opacité réécrite par +=) vaut 0.
function anything() {
    const props = new Map();
    return new Proxy(function () {}, {
        get(_, key) {
            if (key === Symbol.toPrimitive) return () => 0;
            if (key === 'then') return undefined;
            if (!props.has(key)) props.set(key, anything());
            return props.get(key);
        },
        set(_, key, value) { props.set(key, value); return true; },
        apply: () => anything(),
        construct: () => anything()
    });
}

// THREE : seuls les objets dont on lit la position sont de vraies classes.
class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
    set(x, y, z) { Object.assign(this, { x, y, z }); return this; }
    copy(v) { return this.set(v.x, v.y, v.z); }
    project() { return this; }
}
function fakeThree() {
    const made = { cameras: [], meshes: [] };
    class Object3D {
        constructor(material) { this.material = material ?? anything(); this.position = new Vec3(); this.scale = anything(); }
        lookAt() {}
        updateProjectionMatrix() {}
        computeLineDistances() {}
    }
    const own = {
        Vector3: Vec3,
        PerspectiveCamera: class extends Object3D { constructor() { super(); made.cameras.push(this); } },
        Mesh: class extends Object3D { constructor(geometry, material) { super(material); made.meshes.push(this); } },
        Sprite: class extends Object3D { constructor(material) { super(material); } },
        LineSegments: class extends Object3D { constructor(geometry, material) { super(material); } }
    };
    return { made, THREE: new Proxy(own, { get: (t, key) => t[key] ?? anything() }) };
}

// Bouton gauche ou doigt, valeurs du navigateur (voir drag.test.mjs).
const BUTTONS = { pointerdown: [0, 1], pointermove: [-1, 1], pointerup: [0, 0], pointercancel: [-1, 0] };
const pointer = (where, type, clientX) => where.dispatchEvent(Object.assign(new Event(type),
    { clientX, isPrimary: true, button: BUTTONS[type][0], buttons: BUTTONS[type][1] }));

// EventTarget qui note le type de chaque écouteur posé.
function listened(log) {
    const target = new EventTarget(), add = target.addEventListener.bind(target);
    target.addEventListener = (type, ...rest) => { log.push(type); add(type, ...rest); };
    return target;
}

// Three.js complet, ou minifié de la même révision (tâche 13) : mêmes
// exports, même doublure. Tout autre import fait planter la scène.
const THREE_SPECS = ['../vendor/three.module.js', '../vendor/three.module.min.js'];

// Pose de repos fixée (camY, radius) et un nœud, tels qu'une page les passe.
const POSE = { camY: 100, radius: 300 };
const NODE = { name: 'ESSAI', stack: 'test', url: 'mesprojets.html', color: '#35d6e8', x: 60, z: -40, h: 30, m: 20 };

function runScene(options, { src = SCENE, reduce = false, hostTop = 0 } = {}) {
    const { made, THREE } = fakeThree();
    const listeners = { host: [], canvas: [], window: [], document: [] };
    let top = hostTop;   // haut de l'hôte dans la fenêtre, déplacé par scrollTo
    const host = Object.assign(listened(listeners.host), { getBoundingClientRect: () => ({ top, width: 1000, height: 600 }) });
    const canvas = Object.assign(listened(listeners.canvas), { style: {}, getBoundingClientRect: () => ({ width: 1000, height: 600 }) });
    const win = listened(listeners.window);
    const document = Object.assign(listened(listeners.document), { hidden: false, createElement: () => anything() });
    // Une requête inconnue fait échouer : pas de réponse inventée.
    const media = { '(prefers-reduced-motion: reduce)': reduce, '(prefers-reduced-motion: no-preference)': !reduce, '(max-width: 820px)': false };
    const modules = { ...Object.fromEntries(THREE_SPECS.map(spec => [spec, THREE])), './drag.js': { attachDrag } };
    let now = 0, queued = [];
    const initScene = runInNewContext(asScript(src), {
        __import: spec => { if (!(spec in modules)) throw new Error(`import inattendu : ${spec}`); return modules[spec]; },
        matchMedia: q => { if (!(q in media)) throw new Error(`matchMedia : requête inattendue ${q}`); return { matches: media[q] }; },
        document, window: win,
        addEventListener: (...args) => win.addEventListener(...args),
        requestAnimationFrame: cb => queued.push(cb),
        IntersectionObserver: class { observe() {} },
        performance: { now: () => now },
        devicePixelRatio: 1
    }, { filename: 'assets/js/scene.js' });
    initScene({ canvas, host, nodes: [NODE], ...POSE, ...options });
    return {
        host, win, listeners,
        step() { now += 16; const due = queued; queued = []; due.forEach(cb => cb(now)); },
        scrollTo(hostTopNow) { top = hostTopNow; },
        camera: () => ({ ...made.cameras[0].position }),
        heights: () => made.meshes.map(m => m.position.y)
    };
}

const round = x => Math.round(x * 1e9) / 1e9 + 0;
const angleOf = p => Math.atan2(p.x, p.z);
const turnBetween = (a, b) => round(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const outcome = f => { try { return f(); } catch (e) { return `plante : ${e.message}`; } };

// scene.js avec un défaut : il doit changer le fichier et rester du
// JavaScript valide (une erreur de syntaxe ferait un faux témoin).
function brokenScene(from, to) {
    const broken = SCENE.replace(from, to);
    assert.notEqual(broken, SCENE, 'le défaut doit modifier scene.js');
    assert.doesNotThrow(() => new Script(asScript(broken)), 'le défaut doit rester du JavaScript valide');
    return broken;
}

/* ─── Glisser : l'écart fait tourner la caméra, pour de bon ──
   Deux scènes identiques, images aux mêmes instants ; sur l'une, 100 px
   glissés sur l'hôte (60 puis 40) entre la première et la deuxième image.
   Sa caméra doit avoir tourné de 0,6 rad de plus (0,006 rad par pixel,
   brief étape 6) à chacune des trois images suivantes : les écarts
   s'additionnent, l'angle reste acquis, et c'est la caméra qui tourne. */
const TURNED = Array(3).fill(round(100 * .006));
function dragTurns(src = SCENE) {
    const still = runScene({ drag: true }, { src }), turned = runScene({ drag: true }, { src });
    still.step(); turned.step();
    pointer(turned.host, 'pointerdown', 100);
    pointer(turned.win, 'pointermove', 160);
    pointer(turned.win, 'pointermove', 200);
    pointer(turned.win, 'pointerup', 200);
    const turns = [];
    for (let i = 0; i < 3; i++) {
        still.step(); turned.step();
        turns.push(turnBetween(angleOf(turned.camera()), angleOf(still.camera())));
    }
    return turns;
}

test('glisser sur l\'accueil : 100 px glissés tournent la caméra de 0,6 rad, durablement', () => {
    assert.deepEqual(outcome(() => dragTurns()), TURNED);
});

const DRAG_LINE = 'if (o.drag) attachDrag(o.host, window, dx => { drag += dx * .006; });';
const ANGLE_LINE = 'angle = clock * TOUR + drag;';
const CAMERA_LINE = 'camera.position.set(Math.sin(angle) * radius, camY + dive * 130, Math.cos(angle) * radius);';
const ROTATION_DEFECTS = [
    ['rappel du glisser vide', 'dx => { drag += dx * .006; }', 'dx => {}'],
    ['écart multiplié par zéro', 'drag += dx * .006;', 'drag += dx * 0;'],
    ['écart qui remplace au lieu de s\'ajouter', 'drag += dx * .006;', 'drag = dx * .006;'],
    ['écart ajouté à l\'envers', 'drag += dx * .006;', 'drag -= dx * .006;'],
    ['angle sans drag', ANGLE_LINE, 'angle = clock * TOUR;'],
    ['ligne du glisser commentée', DRAG_LINE, '// $&'],
    ['ligne de l\'angle commentée', ANGLE_LINE, '// $&'],
    ['ligne du glisser dans un bloc de commentaire', DRAG_LINE, '/*\n    $&\n    */'],
    ['ligne de l\'angle dans un bloc de commentaire', ANGLE_LINE, '/*\n        $&\n        */'],
    ['caméra placée sans l\'angle', CAMERA_LINE,
        'camera.position.set(Math.sin(clock * TOUR) * radius, camY + dive * 130, Math.cos(clock * TOUR) * radius);'],
    ['drag remis à zéro après chaque image', ANGLE_LINE, '$&\n        drag = 0;']
];
for (const [name, from, to] of ROTATION_DEFECTS) {
    test(`témoin : ${name} est signalé par le test du glisser`, () => {
        // brokenScene hors de outcome : ses propres contrôles ne doivent pas
        // passer pour un défaut signalé.
        const broken = brokenScene(from, to);
        assert.notDeepEqual(outcome(() => dragTurns(broken)), TURNED);
    });
}

/* ─── Glisser : des écouteurs de geste seulement si la page passe drag ──
   Avec drag: true, la scène pose exactement les écouteurs d'un
   attachDrag(o.host, window) : rien sur le canevas ni sur document, rien
   en double. Sans drag, ou à false (Projets et Contact, où l'hôte englobe
   le formulaire), aucun écouteur de geste nulle part. resize et
   visibilitychange, écoutes de la boucle, ne sont pas des gestes. */
const LOOP_EVENTS = ['resize', 'visibilitychange'];
const NO_GESTURE = { host: [], canvas: [], window: [], document: [] };
const ONE_DRAG = (() => {
    const host = [], win = [];
    attachDrag(listened(host), listened(win), () => {});
    return { ...NO_GESTURE, host: host.sort(), window: win.sort() };
})();
const gestureListeners = (options, src) => Object.fromEntries(Object.entries(runScene(options, { src }).listeners)
    .map(([where, types]) => [where, types.filter(t => !LOOP_EVENTS.includes(t)).sort()]));

function wiringProblems(src = SCENE) {
    const out = [];
    for (const [label, options, expected] of [['drag: true', { drag: true }, ONE_DRAG], ['sans drag', {}, NO_GESTURE], ['drag: false', { drag: false }, NO_GESTURE]]) {
        const got = outcome(() => gestureListeners(options, src));
        if (!isDeepStrictEqual(got, expected)) out.push(`${label} : ${JSON.stringify(got)}, attendu ${JSON.stringify(expected)}`);
    }
    return out;
}

test('glisser : la scène n\'écoute les gestes que si la page passe drag, et sur l\'hôte seulement', () => {
    assert.deepEqual(wiringProblems(), []);
});

const WIRING_DEFECTS = [
    ['second appel sans garde, sur l\'hôte', DRAG_LINE, '$&\n    attachDrag(o.host, window, dx => { drag += dx * .006; });'],
    ['second appel sans garde, sur le canevas', DRAG_LINE, '$&\n    attachDrag(o.canvas, window, dx => { drag += dx * .006; });'],
    ['second appel par un alias', DRAG_LINE, '$&\n    const brancher = attachDrag;\n    brancher(o.canvas, window, () => {});'],
    ['garde toujours vraie : if (o.drag || true)', 'if (o.drag) attachDrag', 'if (o.drag || true) attachDrag'],
    ['garde retirée', 'if (o.drag) attachDrag', 'attachDrag'],
    ['o.drag forcé à true avant la garde', 'if (o.drag) attachDrag', 'o.drag = true;\n    $&'],
    ['o.drag forcé par ??=', 'if (o.drag) attachDrag', 'o.drag ??= true;\n    $&'],
    ['import commenté', "import { attachDrag } from './drag.js';", '// $&'],
    ['gestes écoutés sur le canevas au lieu de l\'hôte', 'attachDrag(o.host, window,', 'attachDrag(o.canvas, window,'],
    ['gestes écoutés sur document au lieu de window', 'attachDrag(o.host, window,', 'attachDrag(o.host, document,']
];
for (const [name, from, to] of WIRING_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        assert.ok(wiringProblems(brokenScene(from, to)).length > 0, 'défaut non signalé');
    });
}

/* ─── Mouvement réduit : rien ne bouge de lui-même ─────────
   La page défile pendant que la scène tourne : deux scènes, l'une partie
   de l'hôte défilé de moitié, l'autre du haut de page, puis chacune
   défile vers deux autres positions (haut, moitié, hôte défilé en
   entier), deux images à chaque position. En mouvement réduit, aucune
   image d'aucune des deux scènes ne diffère de la première : ni l'angle de
   la caméra (rotation), ni sa hauteur (plongée), ni celle du nœud
   (respiration). Une caméra qui saute à la position de défilement sans
   transition, ou qui en dépend dès le chargement, est donc vue : regarder
   seulement d'une image à l'autre, hôte immobile, la laissait passer. Un
   décalage fixe n'est pas un mouvement : la respiration calculée sans
   garde, horloge arrêtée, pose le nœud un peu plus haut dans les deux
   scènes et l'y laisse. Sans mouvement réduit, les trois mouvements se
   voient : la doublure n'est pas aveugle, et une préférence lue à
   l'envers est signalée. */
const SCROLL_RUNS = [[-300, 0, -600], [0, -600, -300]];
function motion(reduce, src = SCENE) {
    const frames = [];
    for (const tops of SCROLL_RUNS) {
        const scene = runScene({ dive: true }, { src, reduce, hostTop: tops[0] });
        for (const top of tops) {
            scene.scrollTo(top);
            for (let i = 0; i < 2; i++) {
                scene.step();
                const cam = scene.camera();
                frames.push({ rotation: round(angleOf(cam)), plongée: round(cam.y), respiration: scene.heights().map(round).join() });
            }
        }
    }
    const moves = key => frames.some(f => f[key] !== frames[0][key]);
    return { rotation: moves('rotation'), plongée: moves('plongée'), respiration: moves('respiration') };
}
const STILL = { rotation: false, plongée: false, respiration: false };
const MOVING = { rotation: true, plongée: true, respiration: true };
const motionProblems = (src = SCENE) => [[true, STILL], [false, MOVING]]
    .map(([reduce, expected]) => [reduce, outcome(() => motion(reduce, src)), expected])
    .filter(([, got, expected]) => !isDeepStrictEqual(got, expected))
    .map(([reduce, got]) => `${reduce ? 'mouvement réduit' : 'sans mouvement réduit'} : ${JSON.stringify(got)}`);

test('mouvement réduit : ni rotation, ni plongée au défilement, ni respiration des nœuds', () => {
    assert.deepEqual(outcome(() => motion(true)), STILL);
});

test('sans mouvement réduit : la caméra tourne, plonge au défilement, et les nœuds respirent', () => {
    assert.deepEqual(outcome(() => motion(false)), MOVING);
});

const SCENE_START = 'export function initScene(o) {';
const REDUCE_DEF = "const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;";
const DIVE_GUARD = 'if (o.dive && !reduceMotion) {';
const MOTION_DEFECTS = [
    ['garde de plongée ramenée à if (o.dive)', DIVE_GUARD, 'if (o.dive) {'],
    ['garde de plongée gardée en commentaire de fin de ligne', DIVE_GUARD, 'if (o.dive) { // $&'],
    ['garde de plongée gardée dans un bloc de commentaire', DIVE_GUARD, '/*\n        $&\n        */\n        if (o.dive) {'],
    ['plongée poussée hors de la garde', 'if (!reduceMotion) clock', 'dive += .01;\n        $&'],
    ['préférence lue sur no-preference', '(prefers-reduced-motion: reduce)', '(prefers-reduced-motion: no-preference)'],
    ['reduceMotion forcé à false au niveau du module', REDUCE_DEF, 'const reduceMotion = false;'],
    ['reduceMotion masqué par une constante dans initScene', SCENE_START, '$&\n    const reduceMotion = false;'],
    ['reduceMotion masqué par un paramètre de initScene', SCENE_START, 'export function initScene(o, reduceMotion = false) {'],
    ['définition dans un bloc de commentaire', REDUCE_DEF, '/*\n$&\n*/'],
    ['horloge en lecture inversée', 'if (!reduceMotion) clock', 'if (reduceMotion) clock'],
    ['horloge en lecture doublement niée', 'if (!reduceMotion) clock', 'if (!!reduceMotion) clock'],
    ['horloge qui avance sans garde', 'if (!reduceMotion) clock', 'if (true) clock'],
    ['respiration en lecture inversée', 'if (!reduceMotion) {', 'if (reduceMotion) {'],
    // Plongée qui suit le défilement sans transition : constante d'une image à
    // l'autre tant que l'hôte ne bouge pas, elle ne se voit qu'en défilant.
    ['plongée sans garde, sautant au défilement en mouvement réduit',
        /if \(o\.dive && !reduceMotion\) \{([\s\S]*?)dive \+= \(p - dive\) \* \.08;/,
        'if (o.dive) {$1dive = reduceMotion ? p : dive + (p - dive) * .08;'],
    ['caméra déplacée selon le défilement après coup, garde intacte', CAMERA_LINE,
        '$&\n        if (o.dive && reduceMotion) camera.position.y += Math.min(Math.max(-o.host.getBoundingClientRect().top / 600, 0), 1) * 130;'],
    ['plongée posée une fois au chargement en mouvement réduit', 'let angle = 0, drag = 0, dive = 0;',
        '$&\n    if (o.dive && reduceMotion) dive = Math.min(Math.max(-o.host.getBoundingClientRect().top / 600, 0), 1);']
];
for (const [name, from, to] of MOTION_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        assert.ok(motionProblems(brokenScene(from, to)).length > 0, 'défaut non signalé');
    });
}

/* ─── Three.js minifié (tâche 13) ──────────────────────────
   La tâche 13 fait importer à scene.js three.module.min.js, même révision,
   mêmes exports : la doublure de THREE répond aux deux chemins, et la
   scène exécutée doit se comporter pareil avec l'un ou l'autre. Les deux
   chemins sont écrits en toutes lettres ici : en retirer un de la doublure
   fait tomber son test. Tout autre import fait toujours planter. */
const THREE_IMPORT = /(import \* as THREE from ')[^']+(';)/;
const withThree = spec => SCENE.replace(THREE_IMPORT, `$1${spec}$2`);
for (const spec of ['../vendor/three.module.js', '../vendor/three.module.min.js']) {
    test(`Three.js importé de ${spec} : glisser, écoutes et mouvement réduit inchangés`, () => {
        const src = withThree(spec);
        assert.ok(src.includes(`import * as THREE from '${spec}';`), 'import de THREE introuvable dans scene.js');
        assert.deepEqual(outcome(() => dragTurns(src)), TURNED);
        assert.deepEqual(wiringProblems(src), []);
        assert.deepEqual(motionProblems(src), []);
    });
}

test('témoin : Three.js importé d\'un autre fichier, la scène plante', () => {
    const src = brokenScene(THREE_IMPORT, '$1../vendor/three.js$2');
    assert.equal(outcome(() => { runScene({}, { src }); return 'tourne'; }), 'plante : import inattendu : ../vendor/three.js');
});

/* ─── Bande de galaxie au toucher ──────────────────────────
   Le navigateur combine la touch-action de l'élément touché et celle de
   tous ses ancêtres : un geste parti du canevas, d'une étiquette ou du
   HUD est bloqué dès que l'un d'eux retire le défilement vertical ou le
   zoom. Valeurs données par la cascade, toutes feuilles liées comprises,
   à chaque largeur, avec et sans JS, mouvement réduit ou non : une @media,
   une règle posée plus loin ou un sélecteur plus fort comptent comme dans
   le navigateur. Le test du brief, plus haut, ne lit que la règle de base. */
const ACCUEIL = 'assets/css/accueil.css', BASE_CSS = 'assets/css/base.css';
const TOUCH_WIDTHS = [360, 820, 821, 1280];
const tokensOf = v => v.trim().split(/\s+/);
// La bande elle-même : exactement pan-y et pinch-zoom, le glisser
// horizontal reste à la scène.
const bandValue = v => v !== undefined && tokensOf(v).length === 2
    && tokensOf(v).includes('pan-y') && tokensOf(v).includes('pinch-zoom');
// Ancêtres et contenu : auto (ou ce qui y revient) et manipulation laissent
// tout ; sinon pan-y et pinch-zoom doivent figurer dans la liste.
const keepsScrollAndZoom = v => v === undefined
    || /^(auto|manipulation|initial|unset|revert|revert-layer)$/i.test(v.trim())
    || (tokensOf(v).includes('pan-y') && tokensOf(v).includes('pinch-zoom'));
const who = n => `<${n.tag}${n.attrs.id ? '#' + n.attrs.id : n.attrs.class ? '.' + n.attrs.class : ''}>`;

// Largeurs lues dans les @media de la page, en plus de TOUCH_WIDTHS : la
// cascade ne change de valeur qu'à un seuil (min-width ou max-width), donc
// chaque seuil, un point au milieu de chaque intervalle entre deux seuils
// et un point de chaque côté des extrêmes couvrent toutes les largeurs.
// Une plage ajoutée entre deux largeurs fixes est vue à son propre seuil.
function touchWidths(rules) {
    const cuts = [...new Set(rules.flatMap(r => r.at)
        .flatMap(a => [...a.matchAll(/(?:min|max)-width:\s*(\d+(?:\.\d+)?)px/gi)].map(m => Number(m[1]))))]
        .sort((a, b) => a - b);
    const between = cuts.slice(1).map((c, i) => (cuts[i] + c) / 2);
    const outside = cuts.length ? [cuts[0] - 1, cuts.at(-1) + 1] : [];
    return [...new Set([...TOUCH_WIDTHS, ...cuts, ...between, ...outside])].sort((a, b) => a - b);
}

// `html` : source de index.html (témoins qui y posent un bloc <style>).
function touchProblems(replace = {}, html = readText('index.html')) {
    const out = [];
    for (const js of [false, true]) {
        const doc = parseHTML(html);
        byTag(doc, 'html')[0].attrs.class = js ? 'js' : '';
        const band = byId(doc, BAND_ID), labels = byId(doc, 'labels');
        if (!band || !labels) return ['index.html : #scene-band et #labels attendus'];
        // Étiquette telle que scene.js la crée dans #labels
        if (js) labels.children.push({ tag: 'a', attrs: { class: 'node-link', href: 'mesprojets.html' }, children: [], parent: labels });
        const rules = pageRules(doc, replace);
        const above = [];
        for (let n = band.parent; n && n.tag !== '#root'; n = n.parent) above.push(n);
        for (const width of touchWidths(rules)) {
            for (const reducedMotion of [false, true]) {
                const ta = el => cascaded(rules, el, 'touch-action', { width, reducedMotion });
                const at = `${width}px${js ? ', JS' : ''}${reducedMotion ? ', mouvement réduit' : ''}`;
                if (!bandValue(ta(band))) out.push(`${at}, ${who(band)} : touch-action = ${ta(band)}, attendu pan-y pinch-zoom`);
                for (const el of [...above, ...descendants(band)]) {
                    if (!keepsScrollAndZoom(ta(el))) out.push(`${at}, ${who(el)} : touch-action = ${ta(el)}`);
                }
            }
        }
    }
    return out;
}

// Un script qui pose touch-action passerait outre la feuille, quelle que
// soit la forme : style.touchAction, setProperty, cssText, attribut style.
// Aucun script n'en parle aujourd'hui, donc toute mention compte, même
// en commentaire : un faux rouge se voit, un faux vert non. Scripts lus :
// chaque fichier sous assets/js, sous-dossiers compris, et chaque <script>
// en ligne de index.html, module ou classique (celui du <head> en est un).
const SETS_TOUCH_ACTION = /touchAction|touch-action/;
const inlineScripts = html => byTag(parseHTML(html), 'script').filter(s => !('src' in s.attrs))
    .map((s, i) => [`index.html (script en ligne n°${i + 1}, ${s.attrs.type === 'module' ? 'module' : 'classique'})`, text(s)]);
// `dir` : dossier lu à la place de assets/js (témoin du sous-dossier).
const JS_DIR = new URL('../assets/js/', import.meta.url);
const siteScripts = (html = readText('index.html'), dir = JS_DIR) => [
    ...readdirSync(dir, { recursive: true })
        .map(f => f.replaceAll('\\', '/')).filter(f => f.endsWith('.js'))
        .map(f => [`assets/js/${f}`, readFileSync(new URL(f, dir), 'utf8')]),
    ...inlineScripts(html)
];
const scriptProblems = scripts => scripts.filter(([, src]) => SETS_TOUCH_ACTION.test(src)).map(([file]) => `${file} pose touch-action`);

test('bande de galaxie : défilement vertical et zoom laissés au navigateur partout où le geste peut partir', () => {
    assert.deepEqual(touchProblems(), []);
});

test('bande de galaxie : aucun script ne pose touch-action', () => {
    assert.deepEqual(scriptProblems(siteScripts()), []);
});

// Témoins : chaque défaut, appliqué à une feuille de la page, doit être signalé.
const phone = rule => css => `${css}\n@media (max-width: 820px) { ${rule} }\n`;
const later = rule => css => `${css}\n${rule}\n`;
const TOUCH_DEFECTS = [
    ['touch-action: none sur la bande dans la @media téléphone', ACCUEIL, phone('.scene-band { touch-action: none; }'), '360px, <div#scene-band>'],
    ['touch-action: none sur la bande posée plus loin', ACCUEIL, later('.scene-band { touch-action: none; }'), '<div#scene-band>'],
    ['touch-action: pan-x sur #scene-band dans base.css', BASE_CSS, later('#scene-band { touch-action: pan-x; }'), '<div#scene-band>'],
    ['touch-action: none sur le canevas', ACCUEIL, later('#scene { touch-action: none; }'), '<canvas#scene>'],
    ['touch-action: pan-y sans zoom sur le canevas', ACCUEIL, later('#scene { touch-action: pan-y; }'), '<canvas#scene>'],
    ['touch-action: none sur les étiquettes', ACCUEIL, later('.node-link { touch-action: none; }'), '<a.node-link>'],
    ['touch-action: none sur le HUD avec JS', ACCUEIL, later('.js .hud { touch-action: none; }'), 'JS, <div#hud-l>'],
    ['touch-action: none sur <main>', BASE_CSS, later('main { touch-action: none; }'), '<main>'],
    ['touch-action: none sur la bande en mouvement réduit', ACCUEIL,
        later('@media (prefers-reduced-motion: reduce) { .scene-band { touch-action: none; } }'), 'mouvement réduit, <div#scene-band>'],
    ['touch-action retiré de la règle de base', ACCUEIL, css => css.replace(/touch-action: pan-y pinch-zoom;/, ''), '<div#scene-band>'],
    // Plages qu'une liste fixe de largeurs ne voit pas : entre deux largeurs
    // du test, au-dessus de la plus grande, au-dessous de la plus petite.
    ['touch-action: none sur la bande entre 900 et 1100 px', ACCUEIL,
        later('@media (min-width: 900px) and (max-width: 1100px) { .scene-band { touch-action: none; } }'), '900px, <div#scene-band>'],
    ['touch-action: none sur la bande en très grand écran', ACCUEIL,
        later('@media (min-width: 1440px) { .scene-band { touch-action: none; } }'), '1440px, <div#scene-band>'],
    ['touch-action: none sur la bande en très petit écran', ACCUEIL,
        later('@media (max-width: 340px) { .scene-band { touch-action: none; } }'), '340px, <div#scene-band>']
];
for (const [name, sheet, defect, expected] of TOUCH_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const css = defect(readText(sheet));
        assert.notEqual(css, readText(sheet), 'le défaut doit modifier la feuille');
        const found = touchProblems({ [sheet]: css });
        assert.ok(found.some(p => p.includes(expected)), `attendu « ${expected} », signalé : ${JSON.stringify(found)}`);
    });
}

// Un bloc <style> de la page compte comme une feuille, à sa place dans le
// document : après les <link>, il l'emporte ; avant, accueil.css garde le
// dernier mot à spécificité égale (contre-témoin plus bas).
const INDEX = 'index.html';
const styleBefore = (anchor, css) => html => html.replace(anchor, `<style>${css}</style>\n    $&`);
const PAGE_STYLE_DEFECTS = [
    ['bloc <style> dans <head> qui pose touch-action: none sur la bande',
        styleBefore('</head>', '.scene-band { touch-action: none; }'), '<div#scene-band>'],
    ['bloc <style> en fin de page qui pose touch-action: none sur le canevas',
        styleBefore('<script src="assets/js/ui.js">', '#scene { touch-action: none; }'), '<canvas#scene>']
];
for (const [name, defect, expected] of PAGE_STYLE_DEFECTS) {
    test(`témoin : ${name} est signalé`, () => {
        const html = defect(readText(INDEX));
        assert.notEqual(html, readText(INDEX), 'le défaut doit modifier index.html');
        const found = touchProblems({}, html);
        assert.ok(found.some(p => p.includes(expected)), `attendu « ${expected} », signalé : ${JSON.stringify(found)}`);
    });
}

test('contre-témoin : bloc <style> posé avant les feuilles liées, accueil.css l\'emporte, rien de signalé', () => {
    const html = styleBefore('<link rel="stylesheet" href="assets/css/base.css">', '.scene-band { touch-action: none; }')(readText(INDEX));
    assert.notEqual(html, readText(INDEX), 'la retouche doit modifier index.html');
    assert.deepEqual(touchProblems({}, html), []);
});

// Chaque façon de poser touch-action depuis scene.js doit être signalée.
const SCRIPT_DEFECTS = [
    ['style.touchAction', "o.canvas.style.touchAction = 'none';"],
    ['style.setProperty', "o.canvas.style.setProperty('touch-action', 'none');"],
    ['style.cssText', "o.host.style.cssText += ';touch-action: none';"],
    ['attribut style', "o.host.setAttribute('style', 'touch-action:none');"]
];
for (const [name, line] of SCRIPT_DEFECTS) {
    test(`témoin : scene.js qui pose touch-action par ${name} est signalé`, () => {
        const scripts = siteScripts().map(([file, src]) => file === 'assets/js/scene.js'
            ? [file, src.replace(/(if \(o\.drag\) attachDrag)/, `${line}\n    $1`)] : [file, src]);
        assert.notEqual(scripts.find(([f]) => f === 'assets/js/scene.js')[1], readText('assets/js/scene.js'), 'le défaut doit modifier scene.js');
        assert.deepEqual(scriptProblems(scripts), ['assets/js/scene.js pose touch-action']);
    });
}

// Un <script> en ligne de index.html, classique ou module, doit être lu.
const TOUCH_SET = "document.getElementById('scene-band').style.touchAction = 'none';";
const PAGE_SCRIPT_DEFECTS = [
    ['script classique avant ui.js', '<script src="assets/js/ui.js">', `<script>${TOUCH_SET}</script>\n    $&`,
        'index.html (script en ligne n°2, classique) pose touch-action'],
    ['script classique du <head>', "classList.add('js');", `$& ${TOUCH_SET}`,
        'index.html (script en ligne n°1, classique) pose touch-action'],
    ['script module', 'const galaxy = initScene(', `${TOUCH_SET}\n        $&`,
        'index.html (script en ligne n°2, module) pose touch-action']
];
for (const [name, from, to, expected] of PAGE_SCRIPT_DEFECTS) {
    test(`témoin : ${name} de index.html qui pose touch-action est signalé`, () => {
        const html = readText(INDEX).replace(from, to);
        assert.notEqual(html, readText(INDEX), 'le défaut doit modifier index.html');
        assert.deepEqual(scriptProblems(siteScripts(html)), [expected]);
    });
}

test('témoin : script d\'un sous-dossier de assets/js qui pose touch-action est signalé', () => {
    const dir = mkdtempSync(join(tmpdir(), 'scene-test-'));
    try {
        mkdirSync(join(dir, 'galaxie'));
        writeFileSync(join(dir, 'galaxie', 'toucher.js'), TOUCH_SET);
        writeFileSync(join(dir, 'sain.js'), '// rien à signaler');
        assert.deepEqual(scriptProblems(siteScripts(undefined, pathToFileURL(dir + '/'))),
            ['assets/js/galaxie/toucher.js pose touch-action']);
    } finally {
        rmSync(dir, { recursive: true });
    }
});

// Contre-témoins : la même chose écrite autrement, rien de signalé.
const TOUCH_SAME = [
    ['valeur de la bande dans l\'autre ordre', ACCUEIL, css => css.replace(/touch-action: pan-y pinch-zoom;/, 'touch-action: pinch-zoom pan-y;')],
    ['canevas en touch-action: auto', ACCUEIL, later('#scene { touch-action: auto; }')],
    ['étiquettes en touch-action: manipulation', ACCUEIL, later('.node-link { touch-action: manipulation; }')]
];
for (const [name, sheet, change] of TOUCH_SAME) {
    test(`contre-témoin : ${name}, rien de signalé`, () => {
        const css = change(readText(sheet));
        assert.notEqual(css, readText(sheet), 'la retouche doit modifier la feuille');
        assert.deepEqual(touchProblems({ [sheet]: css }), []);
    });
}

test('scene.js charge Three.js minifié, r169, autonome', () => {
    const scene = readText('assets/js/scene.js');
    assert.match(scene, /from '\.\.\/vendor\/three\.module\.min\.js';/);
    assert.doesNotMatch(scene, /three\.module\.js'/);
    const lib = readText('assets/vendor/three.module.min.js');
    assert.match(lib, /@license[\s\S]{0,80}Three\.js Authors/);
    // Minifié : REVISION est une constante renommée, exportée sous son nom
    const id = lib.match(/[,{]\s*([\w$]+) as REVISION[,}]/)?.[1];
    assert.ok(id, 'REVISION doit être exporté');
    const value = lib.match(new RegExp(`(?:^|[,{\\s;])${id.replace(/\$/g, '\\$')}="(\\d+)"`))?.[1];
    assert.equal(value, '169');
    assert.doesNotMatch(lib, /\bfrom\s*["']\.\//, 'le fichier ne doit rien importer');
});
