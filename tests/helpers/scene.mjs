/* ═══════════════════════════════════════════════════════
   Galaxie exécutée hors navigateur, dans un contexte node:vm.

   Seul harnais de scene.js et des modules de page, partagé par
   scene.test.mjs et projects-home.test.mjs : une seule liste de
   requêtes matchMedia, une seule doublure de THREE, une seule
   réécriture des imports. Un changement de scene.js (nouvel import,
   nouvelle requête, autre méthode de Vector3) se règle ici, pour
   tous les tests à la fois.

   - runPageModule : le <script type="module"> d'une page, initScene et
     document remplacés par des doublures ; rend les options que la
     scène reçoit.
   - runScene : scene.js elle-même. THREE est une doublure qui garde la
     position de la caméra, la position et la taille des sphères et des
     halos ; le navigateur, de petites doublures (matchMedia, document,
     window, requestAnimationFrame, IntersectionObserver) ; drag.js tel
     quel. Les images avancent à la main (step), 16 ms chacune. Seuls
     les imports et l'export sont réécrits : un import mis en
     commentaire le reste, et le nom manque à l'exécution comme dans le
     navigateur. Math.random rend 0 : la phase de respiration des nœuds
     est fixe.
   - realThree : la vraie bibliothèque à la place de la doublure, moteur
     de rendu excepté (Node n'a pas WebGL) ; la projection des
     étiquettes est alors celle du navigateur.
   - pointer : un geste de bouton gauche ou de doigt, pour glisser.
   ═══════════════════════════════════════════════════════ */
import { runInNewContext } from 'node:vm';
import { attachDrag } from '../../assets/js/drag.js';
import { loadPage, byTag, text, readText } from './html.mjs';

export const SCENE = readText('assets/js/scene.js');

// Three.js minifié (tâche 13) : la doublure répond à ce seul chemin. Tout
// autre import, l'ancien three.module.js compris, fait planter la scène.
export const THREE_SPEC = '../vendor/three.module.min.js';

/* ─── Module d'une page ────────────────────────────────── */
export const pageModule = page => byTag(loadPage(page), 'script').filter(s => s.attrs.type === 'module').map(text).join('\n');

// Seule la ligne d'import de la scène est retirée ; tout autre import fait
// échouer. initScene rend `galaxy` (null : pas de WebGL, comme le vrai
// scene.js) ; `document` par défaut ne connaît que getElementById, qui
// rend { id }, et ne trouve aucun élément.
const SCENE_IMPORT = "import { initScene } from './assets/js/scene.js';";
const NO_DOCUMENT = { getElementById: id => ({ id }), querySelectorAll: () => [] };

export function runPageModule(src, { galaxy = null, document = NO_DOCUMENT } = {}) {
    const body = src.replace(SCENE_IMPORT, '');
    if (body === src) throw new Error('import de initScene introuvable dans le module');
    const calls = [];
    runInNewContext(`'use strict';\n${body}`, {
        initScene: o => { calls.push(o); return galaxy; },
        document
    });
    return calls;
}

/* ─── scene.js en script ───────────────────────────────── */
const IMPORTS = /import\s+(?:\*\s+as\s+(\w+)|(\{[^}]*\}))\s+from\s+'([^']+)';/g;
export const asScript = src => `'use strict';\nMath.random = () => 0;\n${src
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

// THREE : seuls les objets dont on lit la position ou la taille sont de
// vraies classes. position et scale sont des Vector3, comme dans Three.js.
class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
    set(x, y, z) { Object.assign(this, { x, y, z }); return this; }
    setScalar(s) { return this.set(s, s, s); }
    copy(v) { return this.set(v.x, v.y, v.z); }
    project() { return this; }
}

export function fakeThree() {
    const made = { cameras: [], meshes: [], sprites: [] };
    class Object3D {
        constructor(material) { this.material = material ?? anything(); this.position = new Vec3(); this.scale = new Vec3(1, 1, 1); }
        lookAt() {}
        updateProjectionMatrix() {}
        computeLineDistances() {}
    }
    const own = {
        Vector3: Vec3,
        PerspectiveCamera: class extends Object3D { constructor() { super(); made.cameras.push(this); } },
        Mesh: class extends Object3D { constructor(geometry, material) { super(material); made.meshes.push(this); } },
        Sprite: class extends Object3D { constructor(material) { super(material); made.sprites.push(this); } },
        LineSegments: class extends Object3D { constructor(geometry, material) { super(material); } }
    };
    return { made, THREE: new Proxy(own, { get: (t, key) => t[key] ?? anything() }) };
}

// La vraie bibliothèque `lib` (three.module.min.js importé par le test),
// sauf WebGLRenderer ; caméras, sphères et halos notés comme par fakeThree.
export const realThree = lib => () => {
    if (typeof lib.WebGLRenderer !== 'function') throw new Error('WebGLRenderer absent de la bibliothèque');
    const made = { cameras: [], meshes: [], sprites: [] };
    const THREE = {
        ...lib,
        WebGLRenderer: class { info = { render: { triangles: 0, calls: 0 } }; setClearAlpha() {} setPixelRatio() {} setSize() {} render() {} },
        PerspectiveCamera: class extends lib.PerspectiveCamera { constructor(...a) { super(...a); made.cameras.push(this); } },
        Mesh: class extends lib.Mesh { constructor(...a) { super(...a); made.meshes.push(this); } },
        Sprite: class extends lib.Sprite { constructor(...a) { super(...a); made.sprites.push(this); } }
    };
    return { made, THREE };
};

// Bouton gauche ou doigt, valeurs du navigateur (voir drag.test.mjs).
const BUTTONS = { pointerdown: [0, 1], pointermove: [-1, 1], pointerup: [0, 0], pointercancel: [-1, 0] };
export const pointer = (where, type, clientX) => where.dispatchEvent(Object.assign(new Event(type),
    { clientX, isPrimary: true, button: BUTTONS[type][0], buttons: BUTTONS[type][1] }));

// EventTarget qui note le type de chaque écouteur posé.
export function listened(log) {
    const target = new EventTarget(), add = target.addEventListener.bind(target);
    target.addEventListener = (type, ...rest) => { log.push(type); add(type, ...rest); };
    return target;
}

// Lien d'étiquette créé par document.createElement('a') : attributs notés.
function link() {
    const attrs = {};
    return Object.assign(new EventTarget(), {
        style: {},
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: k => attrs[k] ?? null
    });
}

// Requêtes que scene.js peut poser ; toute autre fait échouer : pas de
// réponse inventée.
const media = reduce => ({
    '(prefers-reduced-motion: reduce)': reduce,
    '(prefers-reduced-motion: no-preference)': !reduce,
    '(max-width: 820px)': false
});

// Pose de repos fixée (camY, radius) et un nœud, tels qu'une page les
// passe, quand les options du test n'en donnent pas.
const POSE = { camY: 100, radius: 300 };
const NODE = { name: 'ESSAI', stack: 'test', url: 'mesprojets.html', color: '#35d6e8', x: 60, z: -40, h: 30, m: 20 };

/* Canevas, hôte et boîte des étiquettes sont toujours ceux du harnais :
   un module de page qui passe les siens (des { id } rendus par
   runPageModule) les voit remplacés. Canevas et hôte mesurent `size`
   (1000 × 600 par défaut). `three` rend { made, THREE }, made notant
   caméras, sphères et halos (cameras, meshes, sprites) : fakeThree par
   défaut, ou la vraie bibliothèque (realThree, plus haut). */
export function runScene(options, { src = SCENE, reduce = false, hostTop = 0, three = fakeThree, size = { width: 1000, height: 600 } } = {}) {
    const { made, THREE } = three();
    const listeners = { host: [], canvas: [], window: [], document: [] };
    let top = hostTop;   // haut de l'hôte dans la fenêtre, déplacé par scrollTo
    const { width, height } = size;
    const host = Object.assign(listened(listeners.host), { getBoundingClientRect: () => ({ top, width, height }) });
    const canvas = Object.assign(listened(listeners.canvas), { style: {}, getBoundingClientRect: () => ({ width, height }) });
    const labels = [], labelBox = { appendChild: a => { labels.push(a); } };
    const win = listened(listeners.window);
    const document = Object.assign(listened(listeners.document), {
        hidden: false,
        createElement: tag => tag === 'a' ? link() : anything()
    });
    const answers = media(reduce);
    const modules = { [THREE_SPEC]: THREE, './drag.js': { attachDrag } };
    let now = 0, queued = [];
    const imports = [];
    const initScene = runInNewContext(asScript(src), {
        __import: spec => { if (!(spec in modules)) throw new Error(`import inattendu : ${spec}`); imports.push(spec); return modules[spec]; },
        matchMedia: q => { if (!(q in answers)) throw new Error(`matchMedia : requête inattendue ${q}`); return { matches: answers[q] }; },
        document, window: win,
        addEventListener: (...args) => win.addEventListener(...args),
        requestAnimationFrame: cb => queued.push(cb),
        IntersectionObserver: class { observe() {} },
        performance: { now: () => now },
        devicePixelRatio: 1
    }, { filename: 'assets/js/scene.js' });
    const galaxy = initScene({ nodes: [NODE], ...POSE, ...options, canvas, host, labelBox });
    return {
        galaxy, host, win, listeners, imports, labels,
        step() { now += 16; const due = queued; queued = []; due.forEach(cb => cb(now)); },
        scrollTo(hostTopNow) { top = hostTopNow; },
        camera: () => ({ ...made.cameras[0].position }),
        heights: () => made.meshes.map(m => m.position.y),
        halos: () => made.sprites
    };
}
