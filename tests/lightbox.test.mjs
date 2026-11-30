import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script, createContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { ROOT, loadPage, parseHTML, byId, byClass, byTag, descendants, text, readText, fileExists } from './helpers/html.mjs';
import { loadCSS, parseCSS, pageRules, rulesFor } from './helpers/css.mjs';
import { cascaded, matches as selects } from './helpers/cascade.mjs';
import { mp4Size, mp4Pistes } from './helpers/mp4.mjs';

const PAGE = 'mesprojets.html';
const LIGHTBOX_JS = 'assets/js/video-lightbox.js';
const UI_JS = 'assets/js/ui.js';
const PROJETS_CSS = 'assets/css/projets.css';

test('lightbox = <dialog> nommé par son titre, sans ARIA superflu', () => {
    const dialog = byId(loadPage('mesprojets.html'), 'video-lightbox');
    assert.equal(dialog?.tag, 'dialog');
    assert.equal(dialog.attrs['aria-labelledby'], 'video-lightbox-title');
    for (const attr of ['role', 'aria-modal', 'aria-hidden']) assert.equal(dialog.attrs[attr], undefined, attr);
    assert.ok(byClass(dialog, 'video-lightbox-backdrop').some(n => 'data-close' in n.attrs), 'fond cliquable');
    assert.ok(byId(dialog, 'video-lightbox-title'));
});

/* ─── Page factice ─────────────────────────────────────────
   Le test du brief cherchait showModal et l'écoute close dans le texte
   du script : rebrancher × et le fond sur `close`, qui vise alors
   window.close et ne ferme rien, restait vert. Ici les scripts
   classiques de la vraie page tournent, dans l'ordre de leurs balises,
   sur un DOM minimal bâti depuis son balisage (helpers/html.mjs), et
   l'on agit comme le visiteur : Entrée sur le bouton, Échap, clic sur ×,
   sur le fond, dans la boîte.
   Le <dialog> imite le navigateur : showModal() rend le reste de la page
   inerte (ni focus ni clic) et met le focus dans le dialog ; Échap non
   annulé envoie cancel puis ferme ; close part dans une tâche suivante.
   Les microtâches (promesses, then de play()) passent comme dans le
   navigateur : après chaque script classique et après chaque écouteur
   d'un événement que le navigateur diffuse, avant son action par défaut.
   window.close() existe et ne fait rien. Le navigateur peut aussi rendre
   le focus à la fermeture ; la doublure ne le fait pas : le script doit
   le garantir partout.
   Les attributs de gestionnaire (document.onkeydown, lightbox.oncancel…)
   comptent comme des écouteurs. Comme dans le navigateur, un script
   classique ou un écouteur qui plante est signalé sans arrêter le reste.
   Les autres scripts de la page (ui.js) tournent aussi : les API qu'ils
   appellent hors de la lightbox ont des doublures inertes (observateurs
   qui n'observent rien, boîtes de taille nulle, style de <html>). */
const isEl = n => Boolean(n) && !n.tag.startsWith('#');
const selectorList = sel => sel.split(',').map(s => s.trim());
const focusable = n => ['button', 'input', 'select', 'textarea'].includes(n.tag) || 'tabindex' in n.attrs
    || (n.tag === 'a' && 'href' in n.attrs) || (n.tag === 'video' && 'controls' in n.attrs);
const KEYBOARD = ['keydown', 'keyup', 'keypress'];
/* Point de contrôle des microtâches. Les contextes vm partagent la file
   de microtâches du processus (microtaskMode par défaut) ; setImmediate
   ne part qu'une fois cette file vide, microtâches enchaînées comprises. */
const microtasks = () => new Promise(resolve => setImmediate(resolve));
// Événements que la doublure émet, plus le clavier : leurs attributs on… sont modélisés.
const HANDLER_TYPES = ['click', 'cancel', 'close', ...KEYBOARD];

class FakeTarget {
    constructor(page) { this.page = page; this.listeners = []; this.handlers = {}; }
    // Script d'origine lu dans la pile : vm nomme chaque script par son chemin.
    origin() { const stack = new Error().stack; return this.page.scripts.find(src => stack.includes(src)); }
    addEventListener(type, fn) {
        if (!fn) return;   // le navigateur ignore un écouteur nul
        const from = this.origin();
        this.page.registered.push({ type, how: type, from });
        this.listeners.push({ type, fn, from });
    }
    removeEventListener(type, fn) { this.listeners = this.listeners.filter(l => l.type !== type || l.fn !== fn); }
}
/* Attribut de gestionnaire, comme dans le navigateur : le premier posé
   prend sa place parmi les écouteurs, le remplacer la garde, null le
   retire ; renvoyer false annule l'événement. */
for (const type of HANDLER_TYPES) {
    Object.defineProperty(FakeTarget.prototype, `on${type}`, {
        get() { return this.handlers[type] ?? null; },
        set(value) {
            const entry = this.listeners.find(l => l.handler === type);
            if (typeof value !== 'function') {
                delete this.handlers[type];
                this.listeners = this.listeners.filter(l => l !== entry);
                return;
            }
            this.handlers[type] = value;
            const from = this.origin();
            this.page.registered.push({ type, how: `on${type}`, from });
            if (!entry) {
                this.listeners.push({ type, handler: type, from, fn(ev) {
                    const current = this.handlers[type];   // retiré en cours de route : ne part pas
                    if (current && current.call(this, ev) === false) ev.preventDefault();
                } });
            }
        }
    });
}

// Comme CSSStyleDeclaration : '' pour une propriété non posée ; setProperty
// en kebab-case, propriétés personnalisées comprises (--header-h, tâche 10).
function fakeStyle() {
    const decls = {}, key = name => name.startsWith('--') ? name : name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const methods = { setProperty: (name, value) => { decls[key(name)] = String(value ?? ''); } };
    return new Proxy(decls, { get: (t, p) => methods[p] ?? (typeof p === 'string' ? t[p] ?? '' : t[p]) });
}

class FakeElement extends FakeTarget {
    constructor(page, node) {
        super(page);
        this.node = node;
        const attrs = node.attrs, names = () => (attrs.class || '').split(/\s+/).filter(Boolean);
        this.style = fakeStyle();
        this.classList = {
            contains: c => names().includes(c),
            add: (...cs) => { attrs.class = [...new Set([...names(), ...cs])].join(' '); },
            remove: (...cs) => { attrs.class = names().filter(c => !cs.includes(c)).join(' '); },
            toggle: (c, force = !names().includes(c)) => { force ? this.classList.add(c) : this.classList.remove(c); return force; }
        };
        this.dataset = new Proxy({}, {
            get: (_, p) => typeof p === 'string' ? attrs[`data-${p.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}`] : undefined
        });
    }
    get tagName() { return this.node.tag.toUpperCase(); }
    getAttribute(name) { return this.node.attrs[name] ?? null; }
    setAttribute(name, value) { this.node.attrs[name] = String(value); }
    removeAttribute(name) { delete this.node.attrs[name]; }
    hasAttribute(name) { return name in this.node.attrs; }
    get parentElement() { return isEl(this.node.parent) ? this.page.wrap(this.node.parent) : null; }
    get children() { return this.node.children.filter(isEl).map(this.page.wrap); }
    get textContent() { return text(this.node); }
    set textContent(value) { this.node.children = [{ tag: '#text', text: String(value), parent: this.node }]; }
    querySelectorAll(sel) { return this.page.select(this.node, sel); }
    querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
    matches(sel) { return selectorList(sel).some(s => selects(this.node, s)); }
    closest(sel) { for (let e = this; e; e = e.parentElement) if (e.matches(sel)) return e; return null; }
    contains(other) { for (let n = other?.node; n; n = n.parent) if (n === this.node) return true; return false; }
    appendChild(child) {
        child.remove();
        child.node.parent = this.node;
        this.node.children.push(child.node);
        return child;
    }
    remove() {
        const parent = this.node.parent;
        if (parent) parent.children = parent.children.filter(n => n !== this.node);
        this.node.parent = null;
    }
    focus() { if (focusable(this.node) && !this.page.inert(this)) this.page.focused = this; }
    getBoundingClientRect() { return { x: 0, y: 0, top: 0, right: 0, bottom: 0, left: 0, width: 0, height: 0 }; }
}

class FakeDialog extends FakeElement {
    modal = false;
    get open() { return this.hasAttribute('open'); }
    show() { if (!this.open) { this.setAttribute('open', ''); this.focusFirst(); } }
    showModal() {
        if (this.open && this.modal) return;
        if (this.open) throw new Error('InvalidStateError : dialog déjà ouvert sans modal');
        this.setAttribute('open', '');
        this.modal = true;
        this.page.modal = this;
        this.focusFirst();
    }
    // Focus initial : premier élément atteignable du dialog, sinon le dialog.
    focusFirst() {
        const first = [...descendants(this.node)].find(focusable);
        this.page.focused = first ? this.page.wrap(first) : this;
    }
    close() {
        if (!this.open) return;
        this.removeAttribute('open');
        this.modal = false;
        if (this.page.modal === this) this.page.modal = null;
        this.page.queue(() => this.page.fire(this, 'close'));
    }
}

class FakeVideo extends FakeElement {
    paused = true;
    loads = [];   // src présent à chaque load()
    // Comme dans le navigateur : muted part de l'attribut du balisage, le volume de 1.
    muted = this.hasAttribute('muted');
    volume = 1;
    get src() { return this.getAttribute('src') ?? ''; }
    set src(value) { this.setAttribute('src', value); }
    get poster() { return this.getAttribute('poster') ?? ''; }
    set poster(value) { this.setAttribute('poster', value); }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    load() { this.paused = true; this.loads.push(this.getAttribute('src')); }   // load() remet aussi en pause
}

// `replace` substitue le texte de la page ou d'un script (témoins).
// dialogSupport: false imite Safari avant 15.4 et Firefox avant 98 : <dialog>
// y est un élément inconnu, sans showModal() ni close().
async function makePage(replace = {}, { dialogSupport = true } = {}) {
    const read = rel => replace[rel] ?? readText(rel);
    const doc = parseHTML(read(PAGE));
    const wraps = new Map(), tasks = [];
    const page = {
        scripts: byTag(doc, 'script').filter(s => s.attrs.src && s.attrs.type !== 'module').map(s => s.attrs.src),
        registered: [], errors: [], modal: null, focused: null, visited: [],
        wrap: node => {
            if (!wraps.has(node)) {
                const Kind = { dialog: dialogSupport ? FakeDialog : FakeElement, video: FakeVideo }[node.tag] ?? FakeElement;
                wraps.set(node, new Kind(page, node));
            }
            return wraps.get(node);
        },
        select: (root, sel) => [...descendants(root)].filter(n => selectorList(sel).some(s => selects(n, s))).map(page.wrap),
        inert: el => page.modal !== null && !page.modal.contains(el),
        queue: task => tasks.push(task),
        // Tâches une à une, chacune suivie de ses microtâches (fire), jusqu'à épuisement.
        flush: async () => { while (tasks.length) await tasks.shift()(); }
    };
    const win = new FakeTarget(page);
    const document = Object.assign(new FakeTarget(page), {
        documentElement: page.wrap(byTag(doc, 'html')[0]),
        body: page.wrap(byTag(doc, 'body')[0]),
        getElementById: id => { const n = byId(doc, id); return n && page.wrap(n); },
        querySelectorAll: sel => page.select(doc, sel),
        querySelector: sel => page.select(doc, sel)[0] ?? null,
        createElement: tag => page.wrap({ tag: String(tag).toLowerCase(), attrs: {}, children: [], parent: null })
    });
    Object.defineProperty(document, 'activeElement', { get: () => page.focused ?? document.body });
    page.document = document;

    // Événement diffusé par le navigateur : la pile se vide après chaque
    // écouteur, ses microtâches passent avant le suivant et avant l'action par défaut.
    page.fire = async (target, type, { bubbles = false, cancelable = false, ...more } = {}) => {
        let stopped = false;
        const ev = {
            type, target, bubbles, cancelable, defaultPrevented: false, ...more,
            preventDefault() { if (cancelable) ev.defaultPrevented = true; },
            stopPropagation() { stopped = true; },
            stopImmediatePropagation() { stopped = true; }
        };
        const path = [target];
        if (bubbles) {
            for (let e = target.parentElement; e; e = e.parentElement) path.push(e);
            path.push(document, win);
        }
        for (const at of path) {
            ev.currentTarget = at;
            for (const l of [...at.listeners]) {
                if (l.type !== type) continue;
                try {
                    typeof l.fn === 'function' ? l.fn.call(at, ev) : l.fn.handleEvent(ev);
                } catch (e) {
                    page.errors.push(`${l.from ?? 'un écouteur'} plante sur ${type} : ${e.message}`);
                }
                await microtasks();
            }
            if (stopped) break;
        }
        return ev;
    };

    // Gestes du visiteur. Derrière un dialog modal, un clic n'atteint
    // rien ; Entrée sur un bouton le clique ; Échap non annulé demande la
    // fermeture du dialog modal (cancel, puis close s'il n'est pas annulé).
    page.click = async el => {
        if (!page.inert(el)) await page.fire(el, 'click', { bubbles: true, cancelable: true });
        await page.flush();
    };
    page.press = async code => {
        const target = document.activeElement;
        const ev = await page.fire(target, 'keydown', { bubbles: true, cancelable: true, code, key: code });
        if (!ev.defaultPrevented && code === 'Enter' && target.tagName === 'BUTTON') {
            await page.fire(target, 'click', { bubbles: true, cancelable: true });
        }
        const dialog = page.modal;
        if (!ev.defaultPrevented && code === 'Escape' && dialog
            && !(await page.fire(dialog, 'cancel', { cancelable: true })).defaultPrevented) dialog.close();
        await page.flush();
    };

    // Doublures inertes des API que les scripts appellent hors de la lightbox.
    // Une API sans doublure fait planter son script : une ligne nette dans
    // le test principal (« ui.js plante : X is not defined »), témoins intacts.
    const Observer = class { observe() {} unobserve() {} disconnect() {} };
    // location : une navigation est notée, la page factice reste en place.
    const location = {
        get href() { return `http://127.0.0.1/${PAGE}`; },
        set href(url) { page.visited.push(String(url)); },
        assign: url => { page.visited.push(String(url)); },
        replace: url => { page.visited.push(String(url)); }
    };
    const sandbox = {
        document, location, scrollY: 0,
        addEventListener: (...args) => win.addEventListener(...args),
        removeEventListener: (...args) => win.removeEventListener(...args),
        close: () => {},   // window.close() sur une fenêtre ouverte par le visiteur : sans effet
        IntersectionObserver: Observer, ResizeObserver: Observer
    };
    sandbox.window = sandbox;
    // window.onkeydown, ou onkeydown tout court dans un script : gestionnaires de la fenêtre.
    for (const type of HANDLER_TYPES) {
        Object.defineProperty(sandbox, `on${type}`, {
            get: () => win[`on${type}`], set: value => { win[`on${type}`] = value; }, enumerable: true
        });
    }
    createContext(sandbox);
    // Chaque script classique à part : celui qui plante n'arrête pas les
    // suivants. Ses microtâches passent avant le script suivant.
    for (const src of page.scripts) {
        try {
            new Script(read(src), { filename: src }).runInContext(sandbox);
        } catch (e) {
            page.errors.push(`${src} plante : ${e.message}`);
        }
        await microtasks();
    }
    await page.flush();
    return page;
}

/* Chaque bouton « DÉMO VIDÉO », ouvert au clavier puis fermé de chacune
   des trois façons ; écarts au comportement attendu, [] si tout va bien. */
const describe = el => el.tagName.toLowerCase() + (el.getAttribute('class') ? '.' + el.getAttribute('class').split(' ')[0] : '');
/* Sous-titres (revue finale du lot 2) : la piste d'une démo passe par
   data-captions sur son bouton, comme la vidéo par data-video. À
   l'ouverture, le lecteur porte une seule <track> de sous-titres en
   français, sans default (le visiteur l'active), et aucune pour une démo
   sans data-captions ; à la fermeture, plus aucune. */
const pistes = player => player.node.children.filter(n => n.tag === 'track')
    .map(n => ['kind', 'srclang', 'label', 'src', 'default'].filter(a => a in n.attrs).map(a => `${a}=${n.attrs[a]}`).join(' ')).join(' | ');
const attendue = btn => btn.dataset.captions ? `kind=captions srclang=fr label=Français src=${btn.dataset.captions}` : '';

async function lightboxProblems(replace = {}) {
    const out = [];
    try {
        const page = await makePage(replace), { document } = page;
        const dialog = document.getElementById('video-lightbox');
        const player = document.getElementById('video-lightbox-player');
        const title = document.getElementById('video-lightbox-title');
        const buttons = document.querySelectorAll('.play-demo');
        // Fichier absent : signalé par links.test.mjs, pas ici.
        const sonores = new Set(buttons.map(b => b.dataset.video)
            .filter(v => fileExists(v) && mp4Pistes(readFileSync(new URL(v, ROOT))).includes('soun')));
        if (!(dialog instanceof FakeDialog) || !(player instanceof FakeVideo) || !title || !buttons.length) {
            return ['dialog, lecteur, titre ou boutons .play-demo introuvables'];
        }
        // Rien ne masque la page au chargement, microtâches des scripts comprises.
        if (dialog.open) out.push('dialog ouvert au chargement : il masque la page');
        const ways = {
            'Échap': () => page.press('Escape'),
            '×': () => page.click(dialog.querySelector('.video-lightbox-close')),
            'fond': () => page.click(dialog.querySelector('.video-lightbox-backdrop'))
        };
        for (const btn of buttons) {
            for (const [way, closeIt] of Object.entries(ways)) {
                const check = (ok, msg) => { if (!ok) out.push(`${btn.dataset.title}, ${way} : ${msg}`); };
                btn.focus();
                await page.press('Enter');
                check(dialog.open, 'reste fermé après Entrée sur le bouton');
                check(dialog.modal, 'ouvert sans showModal() : la page derrière reste active');
                check(dialog.contains(document.activeElement), 'focus hors du dialog');
                check(player.getAttribute('src') === btn.dataset.video, `src = ${player.getAttribute('src')}`);
                check(btn.dataset.poster ? player.getAttribute('poster') === btn.dataset.poster : !player.hasAttribute('poster'),
                    `affiche = ${player.getAttribute('poster')}`);
                check(title.textContent === btn.dataset.title, `titre = ${title.textContent}`);
                check(pistes(player) === attendue(btn), `sous-titres : ${pistes(player) || 'aucune piste'}, attendu ${attendue(btn) || 'aucune piste'}`);
                check(!player.paused, 'lecture non lancée');
                // AITHAN (assistant vocal) garde sa piste audio : le lecteur ne la coupe pas.
                if (sonores.has(btn.dataset.video)) {
                    check(!player.muted && !player.hasAttribute('muted') && player.volume > 0,
                        `son coupé (muted ${player.muted}, attribut muted ${player.hasAttribute('muted')}, volume ${player.volume})`);
                }
                check(document.body.style.overflow === 'hidden', 'page défilable sous la lightbox');
                check(!page.visited.length, `la page part vers ${page.visited.at(-1)} au lieu d'ouvrir la lightbox`);
                for (const attr of ['role', 'aria-modal', 'aria-hidden']) check(!dialog.hasAttribute(attr), `${attr} posé sur le dialog`);
                check(!dialog.classList.contains('open'), 'classe open : l\'état passe par l\'attribut open');
                for (const inside of [dialog.querySelector('.video-lightbox-inner'), title, player]) {
                    await page.click(inside);
                    check(dialog.open, `un clic sur ${describe(inside)} ferme`);
                }
                const loads = player.loads.length;
                await closeIt();
                check(!dialog.open, 'reste ouvert');
                check(player.paused, 'vidéo pas en pause');
                check(player.getAttribute('src') === null, 'src conservé');
                check(player.loads.length > loads && player.loads.at(-1) === null, 'tampon pas libéré (load() sans src)');
                check(document.body.style.overflow === '', 'défilement de la page pas rendu');
                check(document.activeElement === btn, 'focus pas rendu au bouton');
                check(!pistes(player), `piste laissée dans le lecteur après la fermeture (${pistes(player)})`);
                if (dialog.open) { dialog.close(); await page.flush(); }   // repartir fermé
            }
        }
        // Écouteurs et attributs on… posés par le script, au chargement ou plus
        // tard, microtâches comprises (toutes vidées à ce stade).
        const keyed = page.registered.filter(l => l.from === LIGHTBOX_JS && KEYBOARD.includes(l.type));
        if (keyed.length) out.push(`${LIGHTBOX_JS} écoute ${[...new Set(keyed.map(l => l.how))].join(', ')} : Échap revient au navigateur`);
        out.push(...page.errors);
    } catch (e) {
        out.push(`plante : ${e.message}`);
    }
    return [...new Set(out)];
}

test('Projets : lightbox ouverte au clavier en modal, fermée par Échap, × ou le fond, nettoyée à chaque fermeture', async () => {
    assert.deepEqual(await lightboxProblems(), []);
});

/* Relevé à la revue finale du lot 2 : une vidéo absente du disque (ENOENT
   à la lecture de ses pistes) faisait planter tout le harnais, et ses
   témoins avec, pour un défaut que links.test.mjs signale déjà. Le harnais
   juge la lightbox ; le fichier absent n'est pas son affaire. */
test('vidéo absente du disque : la lightbox reste jugée, sans plantage', async () => {
    const src = readText(PAGE), casse = src.replace('data-video="assets/video/aithan.mp4"', 'data-video="assets/video/absente.mp4"');
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.deepEqual(await lightboxProblems({ [PAGE]: casse }), []);
});

/* Témoins : la même vérification, rejouée sur une page ou un script
   défectueux, doit échouer pour la raison attendue. Le défaut doit
   changer le fichier et, pour un script, rester du JavaScript valide. */
function broken(file, from, to) {
    const src = readText(file);
    const out = typeof from === 'function' ? from(src) : src.replace(from, to);
    assert.notEqual(out, src, `le défaut doit modifier ${file}`);
    if (file.endsWith('.js')) assert.doesNotThrow(() => new Script(out), 'le défaut doit rester du JavaScript valide');
    return { [file]: out };
}
const beforeEnd = code => src => { const i = src.lastIndexOf('})();'); return src.slice(0, i) + code + '\n' + src.slice(i); };
// `code` exécuté au bout de `hops` microtâches enchaînées (texte JavaScript).
const chain = (code, hops = 5) => `Promise.resolve()${'.then(function () {})'.repeat(hops)}.then(function () { ${code} })`;

const LIGHTBOX_WITNESSES = [
    ['× et fond rebranchés sur close (window.close, avant la tâche)',
        () => broken(LIGHTBOX_JS, 'function () { lightbox.close(); }', 'close'), ['× : reste ouvert', 'fond : reste ouvert']],
    ['boucle data-close supprimée',
        () => broken(LIGHTBOX_JS, "lightbox.querySelectorAll('[data-close]')", '[]'), ['× : reste ouvert', 'fond : reste ouvert']],
    ['data-close retiré du bouton ×',
        () => broken(PAGE, 'class="video-lightbox-close" data-close', 'class="video-lightbox-close"'), ['× : reste ouvert']],
    ['data-close retiré du fond',
        () => broken(PAGE, 'class="video-lightbox-backdrop" data-close', 'class="video-lightbox-backdrop"'), ['fond : reste ouvert']],
    ['show() au lieu de showModal()',
        () => broken(LIGHTBOX_JS, 'lightbox.showModal();', 'lightbox.show();'), ['ouvert sans showModal()']],
    ['classe open au lieu de showModal()',
        () => broken(LIGHTBOX_JS, 'lightbox.showModal();', "lightbox.classList.add('open');"), ['reste fermé après Entrée']],
    ['classe open ajoutée en plus',
        () => broken(LIGHTBOX_JS, 'lightbox.showModal();', "lightbox.showModal(); lightbox.classList.add('open');"), ['classe open']],
    ['aria-hidden posé par le script',
        () => broken(LIGHTBOX_JS, 'lightbox.showModal();', "lightbox.showModal(); lightbox.setAttribute('aria-hidden', 'false');"), ['aria-hidden posé']],
    ['écoute close vidée',
        () => broken(LIGHTBOX_JS, "lightbox.addEventListener('close', function () {",
            "lightbox.addEventListener('close', function () {}); if (false) (function () {"), ['src conservé', 'focus pas rendu']],
    ['nettoyage seulement sur × et fond (ancien schéma) : Échap laisse la vidéo',
        () => broken(LIGHTBOX_JS, src => src
            .replace("lightbox.addEventListener('close', function () {", 'const cleanup = (function () {')
            .replace('function () { lightbox.close(); }', 'function () { cleanup(); lightbox.close(); }')),
        ['Échap : src conservé']],
    ['focus non rendu au bouton',
        () => broken(LIGHTBOX_JS, 'if (lastTrigger) lastTrigger.focus();', ''), ['focus pas rendu au bouton']],
    ['défilement non rendu',
        () => broken(LIGHTBOX_JS, "document.body.style.overflow = '';", ''), ['défilement de la page pas rendu']],
    ['tampon non libéré',
        () => broken(LIGHTBOX_JS, 'player.load();', ''), ['tampon pas libéré']],
    ['lecture non lancée',
        () => broken(LIGHTBOX_JS, 'player.play().catch(', 'Promise.resolve().catch('), ['lecture non lancée']],
    // Son d'AITHAN : coupé par le balisage ou par le script, il est signalé.
    ['lecteur muet dans le balisage',
        () => broken(PAGE, '<video id="video-lightbox-player" controls', '<video id="video-lightbox-player" muted controls'),
        ['AITHAN, deux questions et ses réponses (avec le son), Échap : son coupé (muted true']],
    ['lecteur rendu muet à l\'ouverture',
        () => broken(LIGHTBOX_JS, 'player.src = src;', 'player.src = src; player.muted = true;'), ['(avec le son), × : son coupé (muted true']],
    ['volume mis à zéro à l\'ouverture',
        () => broken(LIGHTBOX_JS, 'player.src = src;', 'player.src = src; player.volume = 0;'), ['(avec le son), fond : son coupé', 'volume 0)']],
    ['écoute keydown Échap remise (ancien code)',
        () => broken(LIGHTBOX_JS, beforeEnd("    document.addEventListener('keydown', function (e) { if (e.code === 'Escape' && lightbox.classList.contains('open')) lightbox.close(); });")),
        ['écoute keydown']],
    ['cancel annulé : Échap ne ferme plus',
        () => broken(LIGHTBOX_JS, beforeEnd("    lightbox.addEventListener('cancel', function (e) { e.preventDefault(); });")),
        ['Échap : reste ouvert']],
    ['ui.js annule Échap',
        () => broken(UI_JS, "if (e.code === 'Escape' && links.classList.contains('open')) setOpen(false);",
            "if (e.code === 'Escape') { e.preventDefault(); if (links.classList.contains('open')) setOpen(false); }"),
        ['Échap : reste ouvert']],
    // Attributs de gestionnaire (onkeydown, oncancel…) : mêmes effets qu'un écouteur.
    ['document.onkeydown annule Échap',
        () => broken(LIGHTBOX_JS, beforeEnd("    document.onkeydown = function (e) { if (e.code === 'Escape') e.preventDefault(); };")),
        ['Échap : reste ouvert', 'écoute onkeydown']],
    ['window.onkeydown renvoie false sur Échap',
        () => broken(LIGHTBOX_JS, beforeEnd("    window.onkeydown = function (e) { return e.code !== 'Escape'; };")),
        ['Échap : reste ouvert', 'écoute onkeydown']],
    ['lightbox.oncancel annule',
        () => broken(LIGHTBOX_JS, beforeEnd('    lightbox.oncancel = function (e) { e.preventDefault(); };')),
        ['Échap : reste ouvert']],
    ['onkeyup global posé à l\'ouverture',
        () => broken(LIGHTBOX_JS, 'lightbox.showModal();', 'lightbox.showModal(); onkeyup = function () {};'),
        ['écoute onkeyup']],
    // Code asynchrone : microtâches vidées après chaque script et chaque écouteur, tâches attendues une à une.
    ['écouteur keydown posé dans une microtâche au chargement',
        () => broken(LIGHTBOX_JS, beforeEnd("    Promise.resolve().then(function () { document.addEventListener('keydown', function (e) { if (e.code === 'Escape') e.preventDefault(); }); });")),
        ['Échap : reste ouvert', 'écoute keydown']],
    ['écouteur keydown posé quand play() aboutit',
        () => broken(LIGHTBOX_JS, 'player.play().catch(',
            "player.play().then(function () { document.addEventListener('keydown', function (e) { if (e.code === 'Escape') e.preventDefault(); }); }).catch("),
        ['Échap : reste ouvert', 'écoute keydown']],
    // Chaînes de plusieurs microtâches : un simple await de la doublure ne les vide pas.
    ['ui.js annule Échap au bout d\'une chaîne de microtâches, pendant la diffusion',
        () => broken(UI_JS, "if (e.code === 'Escape' && links.classList.contains('open')) setOpen(false);",
            `${chain("if (e.code === 'Escape') e.preventDefault();")}; if (e.code === 'Escape' && links.classList.contains('open')) setOpen(false);`),
        ['Échap : reste ouvert']],
    ['dialog ouvert au chargement au bout d\'une chaîne de microtâches',
        () => broken(LIGHTBOX_JS, beforeEnd(`    ${chain('lightbox.showModal();')};`)),
        ['dialog ouvert au chargement']],
    ['défilement rebloqué au bout d\'une chaîne de microtâches, après close',
        () => broken(LIGHTBOX_JS, "document.body.style.overflow = '';",
            `document.body.style.overflow = ''; ${chain("document.body.style.overflow = 'hidden';")};`),
        ['défilement de la page pas rendu']],
    // Comme dans le navigateur, un script classique qui plante n'empêche pas les suivants de tourner.
    ['ui.js plante au chargement : la lightbox reste jugée',
        () => ({ ...broken(UI_JS, beforeEnd('    sansDoublure();')), ...broken(LIGHTBOX_JS, 'if (lastTrigger) lastTrigger.focus();', '') }),
        [`${UI_JS} plante : sansDoublure is not defined`, 'focus pas rendu au bouton']],
    // Sous-titres : posés par data-captions, retirés à la fermeture, sans default.
    ['piste laissée dans le lecteur à la fermeture',
        () => broken(LIGHTBOX_JS, 'setCaptions(null);', ''), ['AITHAN, deux questions et ses réponses (avec le son), Échap : piste laissée dans le lecteur']],
    ['piste en default',
        () => broken(LIGHTBOX_JS, "track.setAttribute('label', 'Français');", "track.setAttribute('label', 'Français'); track.setAttribute('default', '');"),
        ['× : sous-titres : kind=captions srclang=fr label=Français src=assets/video/aithan.vtt default=']],
    ['piste d\'AITHAN posée sur toutes les démos',
        () => broken(LIGHTBOX_JS, 'setCaptions(captions);', "setCaptions('assets/video/aithan.vtt');"),
        ['Line, plans tournés dans le jeu, fond : sous-titres : kind=captions']],
    ['repli sans <dialog> pris même quand showModal() existe',
        () => broken(LIGHTBOX_JS, "typeof lightbox.showModal !== 'function'", 'true'), ['reste fermé après Entrée', 'la page part vers assets/video/']],
    ['script de la lightbox absent de la page',
        () => broken(PAGE, '<script src="assets/js/video-lightbox.js"></script>', ''), ['reste fermé après Entrée']]
];

for (const [name, defect, expected] of LIGHTBOX_WITNESSES) {
    test(`témoin lightbox : ${name}`, async () => {
        const problems = await lightboxProblems(defect());
        for (const fragment of expected) {
            assert.ok(problems.some(p => p.includes(fragment)), `attendu « ${fragment} », obtenu ${JSON.stringify(problems)}`);
        }
    });
}

// Un écouteur qui plante est signalé, l'événement continue : Échap ferme encore.
test('page factice : un écouteur keydown de ui.js qui plante est signalé, la lightbox se comporte comme avant', async () => {
    const ui = broken(UI_JS, beforeEnd("    document.addEventListener('keydown', () => { throw new Error('boum'); });"));
    assert.deepEqual(await lightboxProblems(ui), [`${UI_JS} plante sur keydown : boum`]);
});

/* Contre-témoin : la tâche 10 (plan, l. 1814-1830) fait mesurer la barre
   à ui.js (ResizeObserver, getBoundingClientRect) et publie --header-h sur
   <html>. Ce bloc, étranger à la lightbox, ne doit rien y changer. */
const TASK10_BAR = [
    '    // ─── Barre : liseré au décollement, hauteur publiée ───',
    "    const header = document.querySelector('header');",
    '    if (header) {',
    "        const onScroll = () => header.classList.toggle('stuck', scrollY > 8);",
    "        addEventListener('scroll', onScroll, { passive: true });",
    '        onScroll();',
    '',
    '        // --header-h sert à scroll-padding-top : la hauteur change',
    '        // avec la largeur (barre sur deux lignes sans JS, polices).',
    '        const publish = () => document.documentElement.style',
    "            .setProperty('--header-h', `${Math.round(header.getBoundingClientRect().height)}px`);",
    '        new ResizeObserver(publish).observe(header);',
    '        publish();',
    '    }',
    ''
];

// Avant la tâche 10, remplace le bloc « Liseré » ; après, se remplace lui-même.
// Fins de ligne du fichier gardées (core.autocrlf peut extraire en CRLF).
function withTask10Bar(ui) {
    const eol = ui.includes('\r\n') ? '\r\n' : '\n';
    return ui.replace(/ {4}\/\/ ─── (Liseré sous la barre|Barre : liseré)[^\n]*\n[\s\S]*?\r?\n {4}\}\r?\n/, () => TASK10_BAR.join(eol));
}

test('contre-témoin lightbox : ui.js avec le bloc « Barre » de la tâche 10 laisse la lightbox saine', async () => {
    const ui = withTask10Bar(readText(UI_JS));
    assert.ok(ui.includes('new ResizeObserver(publish).observe(header);'), 'bloc de la tâche 10 en place');
    assert.doesNotThrow(() => new Script(ui), 'ui.js reste du JavaScript valide');
    assert.deepEqual(await lightboxProblems({ [UI_JS]: ui }), []);
});

/* ─── Navigateur sans <dialog> ─────────────────────────────
   Safari avant 15.4 et Firefox avant 98 lisent <dialog> comme un élément
   inconnu : ni showModal() ni close(). Avant correction, le clic sur
   « DÉMO VIDÉO » bloquait le défilement (overflow: hidden) puis plantait
   sur showModal() : la page ne défilait plus. Attendu : la page reste
   défilable, aucun script ne plante, la vidéo s'ouvre quand même (dans
   l'onglet, lecteur du navigateur). */
async function noDialogProblems(replace = {}) {
    const out = [];
    try {
        const page = await makePage(replace, { dialogSupport: false }), { document } = page;
        for (const btn of document.querySelectorAll('.play-demo')) {
            const check = (ok, msg) => { if (!ok) out.push(`${btn.dataset.title} : ${msg}`); };
            const visited = page.visited.length;
            btn.focus();
            await page.press('Enter');
            check(document.body.style.overflow !== 'hidden', 'défilement de la page bloqué');
            check(page.visited.length > visited && page.visited.at(-1) === btn.dataset.video,
                `vidéo inaccessible (navigation : ${page.visited.slice(visited).join(', ') || 'aucune'})`);
            document.body.style.overflow = '';   // repartir d'une page défilable
        }
        out.push(...page.errors);
    } catch (e) {
        out.push(`plante : ${e.message}`);
    }
    return [...new Set(out)];
}

test('Projets, navigateur sans <dialog> : page défilable, aucun plantage, la vidéo s\'ouvre dans l\'onglet', async () => {
    assert.deepEqual(await noDialogProblems(), []);
});

const NO_DIALOG_WITNESSES = [
    ['test de showModal retiré',
        () => broken(LIGHTBOX_JS, /\r?\n[^\n]*typeof lightbox\.showModal[^\n]*/, ''),
        ['vidéo inaccessible', 'plante sur click : lightbox.showModal is not a function']],
    ['état d\'avant : sans test, défilement bloqué avant showModal()',
        () => broken(LIGHTBOX_JS, src => src.replace(/\r?\n[^\n]*typeof lightbox\.showModal[^\n]*/, '')
            .replace(/(lightbox\.showModal\(\);)(\r?\n\s*)(document\.body\.style\.overflow = 'hidden';)/, '$3$2$1')),
        ['défilement de la page bloqué', 'vidéo inaccessible', 'plante sur click : lightbox.showModal is not a function']],
    ['sortie sans ouvrir la vidéo',
        () => broken(LIGHTBOX_JS, 'location.assign(src);', ''), ['vidéo inaccessible (navigation : aucune)']]
];
for (const [name, defect, expected] of NO_DIALOG_WITNESSES) {
    test(`témoin sans <dialog> : ${name}`, async () => {
        const problems = await noDialogProblems(defect());
        for (const fragment of expected) {
            assert.ok(problems.some(p => p.includes(fragment)), `attendu « ${fragment} », obtenu ${JSON.stringify(problems)}`);
        }
    });
}

test('projets.css : dialog neutralisé, ouvert en flex, fond du top layer transparent', () => {
    const rules = loadCSS('assets/css/projets.css');
    const base = rulesFor(rules, '.video-lightbox', { media: null });
    assert.ok(base.some(r => r.decls['max-width'] === 'none' && r.decls.margin === '0' && r.decls.border === '0'));
    assert.deepEqual(base.filter(r => r.decls.display === 'none'), []);
    assert.ok(rulesFor(rules, '.video-lightbox[open]').some(r => r.decls.display === 'flex'));
    assert.ok(rulesFor(rules, '.video-lightbox::backdrop').some(r => r.decls.background === 'transparent'));
});

/* ─── Boîte du dialog : la cascade réelle ──────────────────
   Le test ci-dessus lit trois déclarations d'une règle : sans width ni
   height, le dialog retombait sur la taille de son contenu, en haut à
   gauche, et un clic hors de la boîte n'atteignait plus le voile ; il
   restait vert. Ici, valeurs que la page donne aux vrais éléments
   (toutes feuilles liées, helpers/cascade.mjs) par-dessus la feuille du
   navigateur pour <dialog> (spec HTML, section Rendu) recopiée
   ci-dessous : une propriété que l'auteur ne fixe plus reprend la valeur
   du navigateur, comme dans la page. Propriétés physiques (page de
   gauche à droite) ; :modal y est écrit [open], showModal() étant la
   seule ouverture (tests d'exécution plus haut). Puis une mise en page
   minimale d'un élément en position absolue ou fixe (CSS 2, 10.3.7 et
   10.6.4) : où tombe chaque boîte dans une fenêtre W×H. */
const UA_DIALOG = parseCSS(`
    dialog:not([open]) { display: none; }
    dialog { display: block; position: absolute; left: 0; right: 0; width: fit-content; height: fit-content;
             margin: auto; border: solid; padding: 1em; background: Canvas; color: CanvasText; }
    dialog[open] { position: fixed; overflow: auto; top: 0; bottom: 0;
                   max-width: calc(100% - 6px - 2em); max-height: calc(100% - 6px - 2em); }
`);
const INITIAL = {
    display: 'inline', position: 'static', 'z-index': 'auto', 'box-sizing': 'content-box', border: 'none',
    background: 'transparent', 'align-items': 'normal', 'justify-content': 'normal',
    left: 'auto', right: 'auto', top: 'auto', bottom: 'auto', width: 'auto', height: 'auto', 'max-width': 'none', 'max-height': 'none'
};
for (const side of ['top', 'right', 'bottom', 'left']) INITIAL[`margin-${side}`] = INITIAL[`padding-${side}`] = '0';

const EM = 16;   // police de la racine : seul le calc() du navigateur (2em) s'en sert
// Longueur en px : px, %, vw, vh, em, calc() fait de sommes et de différences ; NaN sinon (fit-content…).
function length(v, ref, view) {
    const calc = /^calc\((.*)\)$/.exec(v ?? '');
    if (calc) {
        const t = calc[1].trim().split(/\s+/);
        let sum = length(t[0], ref, view);
        for (let i = 1; i < t.length; i += 2) sum += ({ '+': 1, '-': -1 }[t[i]] ?? NaN) * length(t[i + 1], ref, view);
        return sum;
    }
    const m = /^(-?\d*\.?\d+)(px|%|vw|vh|em|rem)?$/.exec(v ?? '');
    if (!m) return NaN;
    const n = Number(m[1]);
    return m[2] === undefined ? (n === 0 ? 0 : NaN)
        : { px: n, '%': n * ref / 100, vw: n * view.W / 100, vh: n * view.H / 100, em: n * EM, rem: n * EM }[m[2]];
}
const isNone = v => /^(0(px)?|none)$/.test(v);

// [début, fin] de la boîte de bordure sur un axe du bloc conteneur
// (taille `size`) ; null si un bord est auto (position statique, non modélisée).
function span(get, size, view, [start, end, dim]) {
    const len = v => length(v, size, view), margin = v => v === 'auto' ? 0 : len(v);
    if (get(start) === 'auto' || get(end) === 'auto') return null;
    const a = len(get(start)), b = len(get(end)), m1 = get(`margin-${start}`), m2 = get(`margin-${end}`);
    const extra = get('box-sizing') === 'border-box' ? 0
        : len(get(`padding-${start}`)) + len(get(`padding-${end}`)) + (isNone(get('border')) ? 0 : 2 * 3);   // bordure medium
    const stretch = get(dim) === 'auto';
    let inner = stretch ? size - a - b - margin(m1) - margin(m2) - extra : len(get(dim));
    const max = get(`max-${dim}`) === 'none' ? Infinity : len(get(`max-${dim}`));
    const clamped = inner > max;
    if (clamped) inner = max;
    const outer = inner + extra, free = size - a - b - outer;
    let before;
    if (stretch && !clamped) before = margin(m1);
    else if (m1 === 'auto' && m2 === 'auto') before = free < 0 && start === 'left' ? 0 : free / 2;
    else if (m1 === 'auto') before = free - len(m2);
    else before = len(m1);
    return [a + before, a + before + outer];
}

const VIEWS = [{ W: 375, H: 667 }, { W: 820, H: 1180 }, { W: 1280, H: 800 }];
const AXES = [['en largeur', 'W', ['left', 'right', 'width']], ['en hauteur', 'H', ['top', 'bottom', 'height']]];
const round = x => Math.round(x * 100) / 100;
// Boîte exactement sur [0, size] ; une taille inconnue (NaN) ne couvre rien.
const covers = (box, size) => Boolean(box) && Math.abs(box[0]) <= .5 && Math.abs(box[1] - size) <= .5;
// Ordre de peinture entre le voile (absolu) et la boîte (élément flex du
// dialog) : un élément positionné, ou un élément flex dont z-index n'est
// pas auto, passe au-dessus des blocs ordinaires ; à égalité, l'ordre du DOM.
const layer = (get, flexItem) => {
    const z = get('z-index'), positioned = get('position') !== 'static';
    if (z !== 'auto' && (positioned || flexItem)) return Number(z);
    return positioned ? 0 : -Infinity;
};

function boxProblems(replace = {}) {
    const doc = loadPage(PAGE), rules = pageRules(doc, replace), out = [];
    const dialog = byId(doc, 'video-lightbox');
    const kids = dialog.children.filter(isEl);
    const [backdrop] = byClass(dialog, 'video-lightbox-backdrop'), [inner] = byClass(dialog, 'video-lightbox-inner');
    if (!backdrop || !inner) return ['voile ou boîte introuvable'];
    for (const view of VIEWS) {
        const at = `${view.W}×${view.H}`;
        const getter = node => prop =>
            cascaded(rules, node, prop, { width: view.W }) ?? cascaded(UA_DIALOG, node, prop, { width: view.W }) ?? INITIAL[prop];
        delete dialog.attrs.open;
        const closed = getter(dialog)('display');
        if (closed !== 'none') out.push(`${at}, fermé : display ${closed}, le dialog couvre la page`);
        // Sans <dialog> (Safari avant 15.4, Firefox avant 98) : élément inconnu,
        // en ligne par défaut, sans la feuille du navigateur ci-dessus.
        const unknown = cascaded(rules, dialog, 'display', { width: view.W }) ?? 'inline';
        if (unknown !== 'none') out.push(`${at}, fermé, navigateur sans <dialog> : display ${unknown}, le voile couvre la page`);

        dialog.attrs.open = '';
        const get = getter(dialog), getB = getter(backdrop), getI = getter(inner);
        if (get('display') !== 'flex' || get('align-items') !== 'center' || get('justify-content') !== 'center') {
            out.push(`${at} : ouvert en ${get('display')}, align-items ${get('align-items')}, justify-content ${get('justify-content')} : boîte pas centrée`);
        }
        if (get('position') !== 'fixed') out.push(`${at} : position ${get('position')}, le dialog suit le défilement`);
        if (!isNone(get('border'))) out.push(`${at} : bordure ${get('border')} : un clic dessus vise le dialog, pas le voile`);
        if (!/^(transparent|none)$/.test(get('background'))) out.push(`${at} : fond ${get('background')} sous le voile`);
        for (const [axis, key, keys] of AXES) {
            const size = view[key], box = span(get, size, view, keys);
            if (!covers(box, size)) {
                out.push(`${at} : dialog ${axis} sur ${box ? box.map(round).join(' à ') : '?'} px, pas 0 à ${size} : un clic hors de la boîte peut manquer le voile`);
            }
            // Le voile remplit le dialog (bordure nulle : boîte de remplissage = fenêtre).
            const veil = ['absolute', 'fixed'].includes(getB('position')) ? span(getB, size, view, keys) : null;
            if (!covers(veil, size)) {
                out.push(`${at} : voile ${axis} sur ${veil ? veil.map(round).join(' à ') : '?'} px, pas 0 à ${size}`);
            }
        }
        const above = layer(getI, true) - layer(getB, false);
        if (!(above > 0 || (above === 0 && kids.indexOf(inner) > kids.indexOf(backdrop)))) {
            out.push(`${at} : boîte sous le voile, un clic sur la vidéo ferme la lightbox`);
        }
    }
    return [...new Set(out)];
}

test('projets.css (cascade) : fermé, le dialog disparaît ; ouvert, il couvre la fenêtre, le voile le remplit, la boîte centrée passe au-dessus', () => {
    assert.deepEqual(boxProblems(), []);
});

// projets.css avec un défaut dans la règle `selector` (en début de ligne).
// css : texte de départ, pour enchaîner plusieurs défauts (brokenRule(…)[PROJETS_CSS]).
function brokenRule(selector, edit, css = readText(PROJETS_CSS)) {
    const start = css.indexOf(`\n${selector} {`), end = css.indexOf('}', start);
    assert.ok(start >= 0, `règle ${selector} introuvable`);
    const rule = css.slice(start, end), changed = edit(rule);
    assert.notEqual(changed, rule, `le défaut doit modifier ${selector}`);
    return { [PROJETS_CSS]: css.slice(0, start) + changed + css.slice(end) };
}
const drop = (...decls) => rule => decls.reduce((r, d) => r.replace(new RegExp(`\\r?\\n[ \\t]*${d.replace(/[.()%]/g, '\\$&')};`), ''), rule);
const add = decl => rule => `${rule}    ${decl};\n`;
const swap = (from, to) => rule => rule.replace(from, to);

const BOX_WITNESSES = [
    ['width retiré', '.video-lightbox', drop('width: 100%'), ['dialog en largeur']],
    ['height retiré', '.video-lightbox', drop('height: 100%'), ['dialog en hauteur']],
    ['width et height retirés', '.video-lightbox', drop('width: 100%', 'height: 100%'), ['dialog en largeur', 'dialog en hauteur']],
    ['max-width retiré', '.video-lightbox', drop('max-width: none'), ['dialog en largeur']],
    ['max-height retiré', '.video-lightbox', drop('max-height: none'), ['dialog en hauteur']],
    ['border retiré', '.video-lightbox', drop('border: 0'), ['bordure solid']],
    ['background retiré', '.video-lightbox', drop('background: transparent'), ['fond Canvas']],
    ['règle :not([open]) vidée', '.video-lightbox:not([open])', swap('display: none;', ''), ['fermé, navigateur sans <dialog> : display inline']],
    ['display: flex dans la règle :not([open])', '.video-lightbox:not([open])', swap('display: none', 'display: flex'),
        ['fermé : display flex', 'fermé, navigateur sans <dialog> : display flex']],
    ['[open] sans display: flex', '.video-lightbox[open]', drop('display: flex'), ['boîte pas centrée']],
    ['[open] sans centrage', '.video-lightbox[open]', drop('align-items: center', 'justify-content: center'), ['boîte pas centrée']],
    ['voile sans inset', '.video-lightbox-backdrop', drop('inset: 0'), ['voile en largeur', 'voile en hauteur']],
    ['boîte ni positionnée ni z-index', '.video-lightbox-inner', drop('position: relative', 'z-index: 1'), ['boîte sous le voile']]
];

for (const [name, selector, edit, expected] of BOX_WITNESSES) {
    test(`témoin boîte du dialog : ${name}`, () => {
        const problems = boxProblems(brokenRule(selector, edit));
        for (const fragment of expected) {
            assert.ok(problems.some(p => p.includes(fragment)), `attendu « ${fragment} », obtenu ${JSON.stringify(problems)}`);
        }
    });
}

// Contre-témoins : des écritures équivalentes passent, le test lit l'effet, pas le texte.
test('boîte du dialog : display: flex sur la règle de base, masqué fermé par :not([open]), passe', () => {
    assert.deepEqual(boxProblems(brokenRule('.video-lightbox', add('display: flex'))), []);
});

test('boîte du dialog : 100vw, hauteur auto entre inset 0, marges auto et position retirée (fixe par le navigateur) passent', () => {
    const variant = brokenRule('.video-lightbox', rule => [
        swap('width: 100%;', 'width: 100vw;'), swap('height: 100%;', 'height: auto;'),
        swap('margin: 0;', 'margin: auto;'), drop('position: fixed')
    ].reduce((r, f) => f(r), rule));
    assert.deepEqual(boxProblems(variant), []);
});

/* ─── La vidéo tient dans la fenêtre ───────────────────────
   Relevé dans Edge le 09/10 : la démo de Battle of Roles (1000×891,
   presque carrée) dépassait la fenêtre des portables. À 1366×768, le ×
   était en y -44 et les commandes du lecteur sous le bas de l'écran ;
   rien ne défilait (dialog en overflow: hidden, page bloquée) et le focus
   de showModal() tombait sur ce × invisible. Ici, pour chaque vidéo de la
   page (taille lue dans le fichier) et plusieurs fenêtres, mise en page
   minimale de la boîte d'après la cascade de la page : boîte centrée dans
   le dialog, titre d'une ligne (ou sa min-height), vidéo à la largeur de
   la boîte et à son rapport largeur/hauteur, max-height ; en colonne
   flex, la vidéo rétrécit si son min-height le permet (min-height: auto =
   sa propre hauteur). Tout ce que le visiteur doit voir (×, titre, vidéo
   et ses commandes) doit tenir dans la fenêtre. Une valeur hors de ce
   modèle lève « non géré » plutôt que d'être ignorée.
   Revue finale du lot 2 (Edge, 26/11) : le ×, en haut à droite de la
   boîte, mordait de 5,5 px sur le coin de la vidéo quand le titre tenait
   sur une ligne (toutes les démos à 768, 1024 et 1440 px), et le titre,
   en interligne 1, voyait ses deux lignes se toucher à 375 px. Le × ne
   recouvre plus ni la vidéo ni le texte du titre (titre d'une ligne : le
   pire cas), et l'interligne du titre est de 1,35 au moins. */
const FIT_VIEWS = [
    { W: 1366, H: 768 }, { W: 1280, H: 800 }, { W: 1536, H: 864 }, { W: 1440, H: 900 },
    { W: 812, H: 375 }, { W: 375, H: 667 }, { W: 820, H: 1180 }
];
const FIT_INITIAL = { 'flex-direction': 'row', flex: '0 1 auto', 'min-height': 'auto', overflow: 'visible' };

const splitArgs = s => {
    const out = [];
    let depth = 0, cur = '';
    for (const ch of s) {
        if (ch === '(') depth++;
        if (ch === ')') depth--;
        if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    return [...out, cur.trim()];
};
// Longueur en px : celles de length(), plus min(), max() et dvh, svh, lvh (= vh ici).
function px(v, ref, view) {
    const fn = /^(min|max)\((.*)\)$/.exec(v ?? '');
    if (fn) return Math[fn[1]](...splitArgs(fn[2]).map(a => px(a, ref, view)));
    const out = length(String(v).replace(/(\d)[dsl]vh\b/g, '$1vh'), ref, view);
    if (Number.isNaN(out)) throw new Error(`longueur non gérée : ${v}`);
    return out;
}
const borderWidth = v => {
    if (isNone(v)) return 0;
    const w = String(v).split(/\s+/).find(t => /^\d*\.?\d+px$/.test(t));
    return w ? parseFloat(w) : 3;   // medium
};
// flex : none, auto, ou « grow [shrink] [basis] » ; renvoie le facteur de rétrécissement.
function flexShrink(v) {
    if (v === 'none') return 0;
    if (v === 'auto') return 1;
    const nums = String(v).split(/\s+/).filter(t => /^\d*\.?\d+$/.test(t));
    if (!nums.length) throw new Error(`flex non géré : ${v}`);
    return nums.length > 1 ? Number(nums[1]) : 1;
}

function fitProblems(replace = {}) {
    const doc = loadPage(PAGE), rules = pageRules(doc, replace), out = [];
    const dialog = byId(doc, 'video-lightbox');
    const [inner] = byClass(dialog, 'video-lightbox-inner'), [title] = byClass(dialog, 'video-lightbox-title');
    const [close] = byClass(dialog, 'video-lightbox-close'), video = byId(dialog, 'video-lightbox-player');
    if (!inner || !title || !close || !video) return ['boîte, titre, × ou lecteur introuvable'];
    const clips = byClass(doc, 'play-demo').map(b => ({
        name: b.attrs['data-video'].split('/').pop(), ...mp4Size(readFileSync(new URL(b.attrs['data-video'], ROOT)))
    }));
    if (!clips.length) return ['aucune vidéo'];
    dialog.attrs.open = '';
    for (const view of FIT_VIEWS) {
        const getter = node => prop => {
            const v = cascaded(rules, node, prop, { width: view.W }) ?? cascaded(UA_DIALOG, node, prop, { width: view.W });
            return v ?? (prop in FIT_INITIAL ? FIT_INITIAL[prop] : INITIAL[prop]);
        };
        const getD = getter(dialog), getI = getter(inner), getT = getter(title), getX = getter(close), getV = getter(video);
        // Dialog : la fenêtre entière (test précédent) ; boîte de contenu = fenêtre moins le padding
        if (getD('display') !== 'flex' || getD('flex-direction') !== 'row') {
            throw new Error(`dialog non géré : ${getD('display')} ${getD('flex-direction')}`);
        }
        const ai = getD('align-items');
        if (!['center', 'safe center', 'flex-start', 'start'].includes(ai)) throw new Error(`align-items non géré : ${ai}`);
        if (!/^(hidden|clip)$/.test(getD('overflow'))) throw new Error(`overflow du dialog non géré : ${getD('overflow')}`);
        const cw = view.W - px(getD('padding-left'), view.W, view) - px(getD('padding-right'), view.W, view);
        const y0 = px(getD('padding-top'), view.W, view), ch = view.H - y0 - px(getD('padding-bottom'), view.W, view);
        // Boîte : largeur, bordure, padding (box-sizing de la page)
        const borderBox = getI('box-sizing') === 'border-box';
        const ib = borderWidth(getI('border')), pad = side => px(getI(`padding-${side}`), cw, view);
        const chromeX = pad('left') + pad('right') + 2 * ib, chromeY = pad('top') + pad('bottom') + 2 * ib;
        const icw = px(getI('width'), cw, view) - (borderBox ? chromeX : 0);
        const maxI = getI('max-height') === 'none' ? Infinity : px(getI('max-height'), ch, view) - (borderBox ? chromeY : 0);
        // Titre : une ligne de font-size × line-height (padding vertical
        // compris), ou sa min-height (boîte de bordure), plus ses marges
        const fontSize = px(getT('font-size'), 16, view);
        // Le raccourci font est lu par la cascade (fontParts) : une seule lecture.
        const lh = getT('line-height');
        const lineH = /^\d*\.?\d+$/.test(lh ?? '') ? Number(lh) * fontSize : px(lh, fontSize, view);
        if (lineH < 1.35 * fontSize - 1e-9) out.push(`${view.W}×${view.H} : titre en interligne ${lh}, ses lignes se touchent (1,35 au moins)`);
        const minT = getT('min-height'), titleMt = px(getT('margin-top'), icw, view);
        const titleH = Math.max(lineH + px(getT('padding-top'), icw, view) + px(getT('padding-bottom'), icw, view),
            minT === 'auto' ? 0 : px(minT, icw, view));
        const titleBlock = titleMt + titleH + px(getT('margin-bottom'), icw, view);
        for (const clip of clips) {
            const where = `${view.W}×${view.H}, ${clip.name} (${Math.round(clip.width)}×${Math.round(clip.height)})`;
            // Vidéo : élément remplacé, hauteur auto, rapport largeur/hauteur du fichier
            if (getV('height') !== 'auto') throw new Error(`hauteur de vidéo non gérée : ${getV('height')}`);
            const maxW = getV('max-width') === 'none' ? Infinity : px(getV('max-width'), icw, view);
            const maxHv = getV('max-height');
            if (/%/.test(maxHv)) throw new Error(`max-height en % sur la vidéo non géré : ${maxHv}`);
            const maxH = maxHv === 'none' ? Infinity : px(maxHv, 0, view);
            let vh;
            if (getV('width') === 'auto') {
                vh = clip.height * Math.min(1, maxW / clip.width, maxH / clip.height);
            } else {
                vh = Math.min(Math.min(px(getV('width'), icw, view), maxW) * clip.height / clip.width, maxH);
            }
            // Boîte : hauteur du contenu, plafonnée ; en colonne flex, la vidéo rétrécit
            // Élément flex du dialog : son display est « blockifié » (inline devient block)
            const display = { inline: 'block', 'inline-block': 'block', 'inline-flex': 'flex' }[getI('display')] ?? getI('display');
            if (display === 'flex') {
                if (getI('flex-direction') !== 'column') throw new Error(`flex-direction non géré : ${getI('flex-direction')}`);
                const minV = getV('min-height') === 'auto' ? vh : px(getV('min-height'), 0, view);
                const over = titleBlock + vh - maxI;
                if (over > 0 && flexShrink(getV('flex')) > 0) vh = Math.max(minV, vh - over);
            } else if (display !== 'block') {
                throw new Error(`display de la boîte non géré : ${display}`);
            }
            const innerH = Math.min(titleBlock + vh, maxI) + chromeY, free = ch - innerH;
            const top = ai === 'center' ? y0 + free / 2 : ai === 'safe center' ? y0 + Math.max(0, free / 2) : y0;
            const x = top + ib + px(getX('top'), innerH, view), xh = px(getX('height'), innerH, view);
            const vTop = top + ib + pad('top') + titleBlock, vBottom = vTop + vh;
            const r = Math.round;
            // × en position absolue dans la boîte de remplissage (haut, droite) ;
            // la vidéo et le titre sur la largeur du contenu, le texte du titre
            // dans son propre padding.
            const pbW = icw + pad('left') + pad('right');
            const xRight = pbW - px(getX('right'), pbW, view), xLeft = xRight - px(getX('width'), pbW, view);
            const recouvre = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
            const enLargeur = (a0, a1) => recouvre(xLeft, xRight, a0, a1) > 0;
            const surVideo = recouvre(x, x + xh, vTop, vBottom);
            if (surVideo > 0 && enLargeur(pad('left'), pad('left') + icw)) out.push(`${where} : × sur la vidéo (${+surVideo.toFixed(2)} px)`);
            const tTop = top + ib + pad('top') + titleMt;
            if (recouvre(x, x + xh, tTop, tTop + titleH) > 0
                && enLargeur(pad('left') + px(getT('padding-left'), icw, view), pad('left') + icw - px(getT('padding-right'), icw, view))) {
                out.push(`${where} : × sur le texte du titre`);
            }
            if (x < 0 || x + xh > view.H) out.push(`${where} : × en y ${r(x)} à ${r(x + xh)}, hors de la fenêtre`);
            if (top + ib + pad('top') < 0) out.push(`${where} : titre au-dessus de la fenêtre (boîte en y ${r(top)})`);
            if (vTop < 0) out.push(`${where} : haut de la vidéo en y ${r(vTop)}, hors de la fenêtre`);
            if (vBottom > view.H) out.push(`${where} : bas de la vidéo en y ${r(vBottom)}, commandes sous la fenêtre (${view.H})`);
        }
    }
    return out;
}

test('projets.css (mise en page) : ×, titre et vidéo avec ses commandes tiennent dans la fenêtre, portables et téléphone en paysage compris', () => {
    assert.deepEqual(fitProblems(), []);
});

// Témoins : chaque défaut, appliqué à projets.css, doit être signalé. Positions
// de la boîte au titre de 32 px (26/11) ; avec l'ancien titre de 10,5 px, le ×
// était en y -44 à -12 et le bas de la vidéo en y 886. Titre à 11 px depuis le
// lot 3 (spec 5.4) : le × mord de 5 px (interligne 1) ou 5,15 px (1,35) sur la
// vidéo quand le titre perd sa hauteur minimale.
const BATTLE_1366 = '1366×768, battle-of-roles.mp4 (999×890)';
const FIT_WITNESSES = [
    ['boîte sans max-height', () => brokenRule('.video-lightbox-inner', drop('max-height: 100%')),
        [`${BATTLE_1366} : × en y -50 à -18, hors de la fenêtre`, 'commandes sous la fenêtre']],
    ['vidéo sans min-height: 0 (rétrécissement bloqué)', () => brokenRule('.video-lightbox video', swap(' min-height: 0;', '')),
        [`${BATTLE_1366} : bas de la vidéo en y 908, commandes sous la fenêtre (768)`]],
    ['boîte en bloc, sans colonne flex', () => brokenRule('.video-lightbox-inner', drop('display: flex', 'flex-direction: column')),
        [`${BATTLE_1366} : bas de la vidéo en y 908, commandes sous la fenêtre (768)`]],
    ['vidéo en flex: none', () => brokenRule('.video-lightbox video', swap(' min-height: 0;', ' min-height: 0; flex: none;')),
        [`${BATTLE_1366} : bas de la vidéo en y 908, commandes sous la fenêtre (768)`]],
    // Revue finale du lot 2 : × à 12 px du haut, titre d'une ligne en interligne 1.
    ['ancien × et ancien titre', () => brokenRule('.video-lightbox-close', swap('top: 16px; right: 16px;', 'top: 12px; right: 12px;'),
        brokenRule('.video-lightbox-title', rule => drop('display: flex', 'align-items: center', 'min-height: 32px')(rule).replace('11px/1.35', '11px/1'))[PROJETS_CSS]),
        ['1440×900, sniper.mp4 (1280×720) : × sur la vidéo (5 px)', '375×667 : titre en interligne 1, ses lignes se touchent']],
    ['titre sans min-height', () => brokenRule('.video-lightbox-title', drop('min-height: 32px')),
        ['1440×900, aithan.mp4 (1280×720) : × sur la vidéo (5.15 px)']],
    ['titre en interligne 1.2', () => brokenRule('.video-lightbox-title', swap('11px/1.35', '11px/1.2')),
        ['375×667 : titre en interligne 1.2, ses lignes se touchent']],
    ['texte du titre sous le × (padding-right retiré)', () => brokenRule('.video-lightbox-title', drop('padding-right: 40px')),
        ['820×1180, battle-of-roles.mp4 (999×890) : × sur le texte du titre']]
];
for (const [name, defect, expected] of FIT_WITNESSES) {
    test(`témoin mise en page de la lightbox : ${name}`, () => {
        const problems = fitProblems(defect());
        for (const fragment of expected) {
            assert.ok(problems.some(p => p.includes(fragment)), `attendu « ${fragment} », obtenu ${JSON.stringify(problems)}`);
        }
    });
}

// Contre-témoin : autre correction valable (vidéo plafonnée à la hauteur de
// l'écran, largeur auto, sans colonne flex) ; le test lit l'effet, pas le texte.
test('mise en page de la lightbox : vidéo plafonnée en dvh, largeur auto, sans colonne flex, passe', () => {
    const inner = brokenRule('.video-lightbox-inner', drop('max-height: 100%', 'display: flex', 'flex-direction: column'));
    const variant = brokenRule('.video-lightbox video', swap('width: 100%; min-height: 0;',
        'width: auto; max-width: 100%; max-height: calc(100dvh - 44px - 34px - 44px); margin: 0 auto;'), inner[PROJETS_CSS]);
    assert.deepEqual(fitProblems(variant), []);
});

/* ─── Sans JavaScript ──────────────────────────────────────
   Seul video-lightbox.js relie les boutons « DÉMO VIDÉO » au lecteur : sans
   JavaScript, ils restaient visibles et ne faisaient rien (revue finale du
   lot 2), alors que le site doit rester utilisable sans lui. Ils sont
   masqués tant que html n'a pas la classe js (posée en tête de page), et
   visibles avec. */
export function ecartsSansJs(doc, rules = pageRules(doc)) {
    const out = [], html = byTag(doc, 'html')[0], avant = html.attrs.class;
    try {
        for (const js of [false, true]) {
            html.attrs.class = js ? 'js' : '';
            for (const b of byClass(doc, 'play-demo')) {
                for (const width of [375, 1440]) {
                    const d = cascaded(rules, b, 'display', { width }) ?? 'inline';
                    if (js === (d === 'none')) out.push(`${js ? 'avec' : 'sans'} JS, ${width} px, ${b.attrs['data-video']} : display ${d}`);
                }
            }
        }
    } finally {
        html.attrs.class = avant;
    }
    return out;
}

test('Projets : boutons de démo masqués sans JavaScript, visibles avec', () => {
    const doc = loadPage(PAGE);
    assert.ok(byClass(doc, 'play-demo').length > 0, 'aucun bouton de démo');
    assert.deepEqual(ecartsSansJs(doc), []);
});

test('témoin : boutons de démo masqués aussi avec JavaScript, signalés', () => {
    const doc = loadPage(PAGE), css = `${readText(PROJETS_CSS)}\n.play-demo { display: none; }\n`;
    assert.ok(ecartsSansJs(doc, pageRules(doc, { [PROJETS_CSS]: css })).some(e => e.startsWith('avec JS, 1440 px, assets/video/aithan.mp4 : display none')));
});
