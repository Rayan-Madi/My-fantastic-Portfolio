// Cascade minimale pour les tests : quelle valeur une propriété reçoit
// pour un élément de la page, à une largeur d'écran donnée. Sélecteurs
// simples (:target d'après le fragment de l'adresse), spécificité, ordre,
// !important, style en ligne, @media de largeur et de mouvement réduit,
// @container de largeur (env.container, lu seulement là où il compte),
// quelques raccourcis (font, flex-flow, place-self, inset, overflow,
// margin, padding, scroll-margin, scroll-padding, transition, all) et
// alias logiques (margin-inline, padding-block, inline-size…). Les
// pseudo-éléments à argument (::view-transition-old(root)) sont lus et ne
// visent aucun élément. Pas de mise en page, pas d'héritage. Toute syntaxe
// inconnue lève une erreur « non géré » : un test qui échoue bruyamment
// plutôt qu'une règle ignorée.
import { parseCSS } from './css.mjs';

const isEl = n => n && !n.tag.startsWith('#');
const parentEl = el => isEl(el.parent) ? el.parent : null;
const siblings = el => el.parent ? el.parent.children.filter(isEl) : [el];
const classes = el => (el.attrs.class || '').split(/\s+/).filter(Boolean);

/* ─── Sélecteurs ───────────────────────────────────────── */

// Découpe « a > b c » en [{ comb, compound }] au niveau 0 des parenthèses.
function parseComplex(sel) {
    const parts = [], s = sel.trim();
    let i = 0, comb = null;
    while (i < s.length) {
        let space = false;
        while (s[i] === ' ') { i++; space = true; }
        if ('>+~'.includes(s[i])) {
            comb = s[i++];
            while (s[i] === ' ') i++;
        } else if (space && parts.length) {
            comb = ' ';
        }
        const start = i;
        let depth = 0;
        while (i < s.length && (depth > 0 || !' >+~'.includes(s[i]))) {
            if ('(['.includes(s[i])) depth++;
            else if (')]'.includes(s[i])) depth--;
            i++;
        }
        if (i === start) throw new Error(`sélecteur non géré : ${sel}`);
        parts.push({ comb: parts.length ? comb : null, compound: parseCompound(s.slice(start, i), sel) });
        comb = null;
    }
    return parts;
}

const SIMPLE = /(\*|[a-z][\w-]*)|\.([\w-]+)|#([\w-]+)|\[\s*([\w-]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([\w-]+))\s*)?\]|::([\w-]+)(?:\([^()]*\))?|:([\w-]+)(?:\(((?:[^()]|\([^()]*\))*)\))?/iy;

const LEGACY = /^(before|after|first-line|first-letter)$/i;   // :before = ::before

function parseCompound(src, sel) {
    const out = [], re = new RegExp(SIMPLE.source, 'iy');
    while (re.lastIndex < src.length) {
        const at = re.lastIndex, m = re.exec(src);
        if (!m || m.index !== at) throw new Error(`sélecteur non géré : ${sel}`);
        if (m[1]) out.push(m[1] === '*' ? { kind: 'any' } : { kind: 'tag', name: m[1].toLowerCase() });
        else if (m[2]) out.push({ kind: 'class', name: m[2] });
        else if (m[3]) out.push({ kind: 'id', name: m[3] });
        else if (m[4]) out.push({ kind: 'attr', name: m[4].toLowerCase(), value: m[5] ?? m[6] ?? m[7] });
        else if (m[8]) out.push({ kind: 'pseudo-element', name: m[8] });
        else if (LEGACY.test(m[9]) && m[10] === undefined) out.push({ kind: 'pseudo-element', name: m[9].toLowerCase() });
        else out.push({ kind: 'pseudo', name: m[9].toLowerCase(), arg: m[10] });
    }
    return out;
}

const splitList = list => {
    const out = [];
    let depth = 0, cur = '';
    for (const ch of list) {
        if (ch === '(') depth++;
        if (ch === ')') depth--;
        if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    return [...out, cur.trim()];
};

// :nth-child(an+b) : even, odd, n, 2n+1, 3…
function nth(arg, pos) {
    const a = arg.replace(/\s+/g, '').toLowerCase();
    if (a === 'even') return pos % 2 === 0;
    if (a === 'odd') return pos % 2 === 1;
    const m = /^([+-]?\d*)n([+-]\d+)?$|^([+-]?\d+)$/.exec(a);
    if (!m) throw new Error(`argument non géré : :nth-*(${arg})`);
    if (m[3] !== undefined) return pos === Number(m[3]);
    const step = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
    const off = Number(m[2] || 0);
    return step === 0 ? pos === off : (pos - off) / step >= 0 && (pos - off) % step === 0;
}

// Pseudo-classes d'état : la page est lue au repos (ni survol, ni focus).
const AT_REST = new Set(['hover', 'focus', 'focus-visible', 'focus-within', 'active']);

// state.target : fragment de l'adresse (sans « # »), pour :target.
function matchSimple(el, s, state) {
    switch (s.kind) {
        case 'any': return true;
        case 'tag': return el.tag === s.name;
        case 'class': return classes(el).includes(s.name);
        case 'id': return el.attrs.id === s.name;
        case 'attr': return s.name in el.attrs && (s.value === undefined || el.attrs[s.name] === s.value);
        case 'pseudo-element': return false;   // vise ::before/::after, pas l'élément
    }
    if (AT_REST.has(s.name)) return false;
    if (s.name === 'target') return state.target !== undefined && el.attrs.id === state.target;
    const sib = siblings(el), pos = sib.indexOf(el) + 1;
    const ofType = sib.filter(n => n.tag === el.tag), posType = ofType.indexOf(el) + 1;
    switch (s.name) {
        case 'root': return el.tag === 'html';
        case 'not': return !splitList(s.arg).some(sel => matches(el, sel, state));
        case 'first-child': return pos === 1;
        case 'last-child': return pos === sib.length;
        case 'only-child': return sib.length === 1;
        case 'first-of-type': return posType === 1;
        case 'last-of-type': return posType === ofType.length;
        case 'nth-child': return nth(s.arg, pos);
        case 'nth-of-type': return nth(s.arg, posType);
    }
    throw new Error(`pseudo-classe non gérée : :${s.name}`);
}

function matchFrom(el, parts, k, state) {
    if (!parts[k].compound.every(s => matchSimple(el, s, state))) return false;
    if (k === 0) return true;
    const step = { ' ': parentEl, '>': parentEl, '+': prevEl, '~': prevEl }[parts[k].comb];
    const once = parts[k].comb === '>' || parts[k].comb === '+';
    for (let n = step(el); n; n = once ? null : step(n)) if (matchFrom(n, parts, k - 1, state)) return true;
    return false;
}

function prevEl(el) {
    const sib = siblings(el);
    return sib[sib.indexOf(el) - 1] ?? null;
}

/**
 * L'élément (nœud de helpers/html.mjs) est-il visé par ce sélecteur ?
 * state = { target } : fragment de l'adresse ; sans lui, :target ne vise rien.
 */
export function matches(el, selector, state = {}) {
    const parts = parseComplex(selector);
    return matchFrom(el, parts, parts.length - 1, state);
}

/** Spécificité [ids, classes/attributs/pseudo-classes, types/pseudo-éléments]. */
export function specificity(selector) {
    const spec = [0, 0, 0];
    for (const { compound } of parseComplex(selector)) {
        for (const s of compound) {
            if (s.kind === 'id') spec[0]++;
            else if (s.kind === 'class' || s.kind === 'attr') spec[1]++;
            else if (s.kind === 'tag' || s.kind === 'pseudo-element') spec[2]++;
            else if (s.kind === 'pseudo' && s.name === 'not') {
                const inner = splitList(s.arg).map(specificity).sort(compare).at(-1);
                inner.forEach((v, i) => { spec[i] += v; });
            } else if (s.kind === 'pseudo') spec[1]++;
        }
    }
    return spec;
}

/* ─── @media et @container ─────────────────────────────── */

// @container sans nom, conditions de largeur jointes par and : env.container
// est la largeur de la boîte de contenu du conteneur (aucune mise en page ici).
function containerMatches(prelude, env) {
    const conditions = prelude.slice(10).trim().split(/\s+and\s+/i);
    return conditions.every(c => {
        const w = /^\((max|min)-width:\s*(\d+(?:\.\d+)?)px\)$/i.exec(c);
        if (!w) throw new Error(`requête de conteneur non gérée : ${prelude}`);
        if (typeof env.container !== 'number') throw new Error('largeur du conteneur requise (env.container) pour évaluer ' + prelude);
        return w[1].toLowerCase() === 'max' ? env.container <= Number(w[2]) : env.container >= Number(w[2]);
    });
}

function mediaMatches(prelude, env) {
    if (!prelude.startsWith('@media')) throw new Error(`bloc @ non géré : ${prelude}`);
    return prelude.slice(6).split(',').some(q => q.trim().replace(/^only\s+/i, '').split(/\s+and\s+/i).every(c => {
        if (/^(all|screen)$/i.test(c)) return true;
        if (/^print$/i.test(c)) return false;
        const w = /^\((max|min)-width:\s*(\d+(?:\.\d+)?)px\)$/i.exec(c);
        if (w) {
            if (typeof env.width !== 'number') throw new Error('largeur d\'écran requise pour évaluer ' + prelude);
            return w[1].toLowerCase() === 'max' ? env.width <= Number(w[2]) : env.width >= Number(w[2]);
        }
        const rm = /^\(prefers-reduced-motion:\s*(reduce|no-preference)\)$/i.exec(c);
        if (rm) return (rm[1].toLowerCase() === 'reduce') === Boolean(env.reducedMotion);
        throw new Error(`requête média non gérée : ${c}`);
    }));
}

/* ─── Raccourcis ───────────────────────────────────────── */

const WIDE = /^(inherit|initial|unset|revert|revert-layer)$/i;

const tokens = v => {
    const out = [];
    let depth = 0, cur = '';
    for (const ch of v) {
        if (ch === '(') depth++;
        if (ch === ')') depth--;
        if (/\s/.test(ch) && depth === 0) { if (cur) out.push(cur); cur = ''; } else cur += ch;
    }
    return cur ? [...out, cur] : out;
};

const SIZE = /^((?:\d*\.?\d+)(?:px|r?em|%|pt|vw|vh|ch|ex)|(?:xx?-|xxx-)?(?:small|large)|medium|smaller|larger|(?:calc|clamp|min|max)\(.*\))(?:\/.*)?$/i;
// inset : 1 à 4 valeurs, dans l'ordre haut, droite, bas, gauche
const four = (t, i) => t[i] ?? (i === 3 ? t[1] ?? t[0] : t[0]);
// transition : liste à virgules « propriété durée fonction délai » ; le
// premier temps est la durée. Un var() y est lu comme fonction de temps
// (seul usage du site : var(--ease)).
const TIME = /^[+-]?(?:\d*\.)?\d+m?s$/i;
const EASING = /^(?:ease(?:-in|-out|-in-out)?|linear|step-start|step-end|normal|allow-discrete|(?:cubic-bezier|steps|linear|var)\(.*\))$/i;
const eachTransition = (v, pick) => splitList(v).map(item => pick(tokens(item))).join(', ');

// font : [style || variante || graisse || étirement]? taille [/ hauteur de
// ligne]? famille. Seules quatre propriétés longues en sont tirées
// (font-size, font-weight, line-height, font-family, voir SHORTHANDS) :
// pour elles, ce que le raccourci ne nomme pas revient à normal.
// font-style, font-variant et font-stretch n'en sont pas tirés : un font
// posé après eux ne les remet pas à normal ici, comme il le ferait dans le
// navigateur (aucun test ne les lit). Un mot-clé système (caption, menu…)
// n'est pas géré.
const WEIGHT = /^(bold|bolder|lighter|[1-9]\d{0,2}|1000)$/i;
function fontParts(v) {
    const t = tokens(v), i = t.findIndex(x => SIZE.test(x));
    if (i < 0) throw new Error(`raccourci font non géré : ${v}`);
    const size = SIZE.exec(t[i])[1], rest = t.slice(i + 1);
    let lh = t[i].slice(size.length);   // '', '/1.9' ou '/'
    if (!lh && rest[0]?.startsWith('/')) lh = rest.shift();
    if (lh === '/') lh += rest.shift() ?? '';
    if (lh === '/' || !rest.length) throw new Error(`raccourci font non géré : ${v}`);
    return {
        weight: t.slice(0, i).find(x => WEIGHT.test(x)) ?? 'normal',
        size,
        lineHeight: lh ? lh.slice(1) : 'normal',
        family: rest.join(' ')
    };
}

// propriété longue -> { raccourci: valeur longue extraite de la valeur du raccourci }
const SHORTHANDS = {
    'font-size': { font: v => fontParts(v).size },
    'font-weight': { font: v => fontParts(v).weight },
    'line-height': { font: v => fontParts(v).lineHeight },
    'font-family': { font: v => fontParts(v).family },
    'flex-wrap': { 'flex-flow': v => tokens(v).find(t => /^(no)?wrap(-reverse)?$/i.test(t)) ?? 'nowrap' },
    'justify-self': { 'place-self': v => tokens(v)[1] ?? tokens(v)[0] },
    'align-self': { 'place-self': v => tokens(v)[0] },
    // overflow : une valeur pour les deux axes, ou x puis y
    'overflow-x': { overflow: v => tokens(v)[0] },
    'overflow-y': { overflow: v => tokens(v)[1] ?? tokens(v)[0] },
    top: { inset: v => four(tokens(v), 0) },
    right: { inset: v => four(tokens(v), 1) },
    bottom: { inset: v => four(tokens(v), 2) },
    left: { inset: v => four(tokens(v), 3) },
    // propriété absente : all ; durée absente : 0s
    'transition-property': { transition: v => eachTransition(v, t => t.find(x => !TIME.test(x) && !EASING.test(x)) ?? 'all') },
    'transition-duration': { transition: v => eachTransition(v, t => t.find(x => TIME.test(x)) ?? '0s') },
    // Alias logiques : page en français, écriture horizontale de gauche à droite
    width: { 'inline-size': v => v },
    'max-width': { 'max-inline-size': v => v }
};

// margin, padding, scroll-margin, scroll-padding : 1 à 4 valeurs comme
// inset, et leurs alias logiques (-block : haut puis bas, -inline : gauche
// puis droite).
const same = v => v;
const second = v => tokens(v)[1] ?? tokens(v)[0];
for (const box of ['margin', 'padding', 'scroll-margin', 'scroll-padding']) {
    SHORTHANDS[`${box}-top`] = { [box]: v => four(tokens(v), 0), [`${box}-block`]: v => tokens(v)[0], [`${box}-block-start`]: same };
    SHORTHANDS[`${box}-right`] = { [box]: v => four(tokens(v), 1), [`${box}-inline`]: second, [`${box}-inline-end`]: same };
    SHORTHANDS[`${box}-bottom`] = { [box]: v => four(tokens(v), 2), [`${box}-block`]: second, [`${box}-block-end`]: same };
    SHORTHANDS[`${box}-left`] = { [box]: v => four(tokens(v), 3), [`${box}-inline`]: v => tokens(v)[0], [`${box}-inline-start`]: same };
}

function longhand(name, prop, value) {
    if (name === prop) return value;
    if (name === 'all') return WIDE.test(value) ? value : undefined;
    const extract = SHORTHANDS[prop]?.[name];
    if (!extract) return undefined;
    return WIDE.test(value) ? value : extract(value);
}

/* ─── Cascade ──────────────────────────────────────────── */

function compare(a, b) {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
}

/**
 * Valeur déclarée gagnante de `prop` pour `el`, ou undefined si aucune
 * règle ne la fixe. `rules` vient de parseCSS (feuilles concaténées dans
 * l'ordre des <link>) ; env = { width, reducedMotion, target, container },
 * target étant le fragment de l'adresse pour :target, container la largeur
 * de la boîte de contenu du conteneur des requêtes @container.
 */
export function cascaded(rules, el, prop, env = {}) {
    if (typeof env.width !== 'number') throw new Error('largeur d\'écran requise (env.width)');
    let best = null;
    const offer = (name, raw, spec, order, index) => {
        const important = /!\s*important$/i.test(raw);
        const value = longhand(name, prop, raw.replace(/\s*!\s*important$/i, ''));
        if (value === undefined) return;
        const key = [important ? 1 : 0, ...spec, order, index];
        if (!best || compare(key, best.key) >= 0) best = { key, value };
    };
    rules.forEach((rule, order) => {
        if (rule.at.some(a => a.startsWith('@keyframes'))) return;
        const conteneurs = rule.at.filter(a => a.startsWith('@container'));
        if (!rule.at.filter(a => !conteneurs.includes(a)).every(a => mediaMatches(a, env))) return;
        const specs = rule.selectors.filter(s => matches(el, s, env)).map(specificity);
        if (!specs.length) return;
        // @container : évalué seulement si la règle déclare la propriété
        // demandée (env.container n'est exigée que là où elle compte).
        if (conteneurs.length) {
            const declare = Object.entries(rule.decls)
                .some(([name, raw]) => longhand(name, prop, raw.replace(/\s*!\s*important$/i, '')) !== undefined);
            if (!declare || !conteneurs.every(a => containerMatches(a, env))) return;
        }
        const spec = [0, ...specs.sort(compare).at(-1)];
        Object.entries(rule.decls).forEach(([name, raw], i) => offer(name, raw, spec, order, i));
    });
    if (el.attrs.style) {
        Object.entries(parseCSS(`*{${el.attrs.style}}`)[0].decls)
            .forEach(([name, raw], i) => offer(name, raw, [1, 0, 0, 0], rules.length, i));
    }
    return best?.value;
}
