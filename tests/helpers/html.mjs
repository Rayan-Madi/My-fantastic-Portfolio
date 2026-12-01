// Analyse HTML minimale pour les tests : suffisante pour les pages du
// site, pas un parseur conforme. Aucune dépendance.
import { existsSync, readFileSync } from 'node:fs';
import { decodeEntities } from './entites.mjs';

export const ROOT = new URL('../../', import.meta.url);
export const PAGES = ['index.html', 'mesprojets.html', 'contact.html'];

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style']);
const TAG = /<!--[\s\S]*?-->|<![^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/g;
const ATTR = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
/** Adresse hors du site : schéma (https:, mailto:…) ou « // » sans schéma. */
export const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

// Valeur d'attribut comme le navigateur la lit : toutes les entités
// décodées, une fois (helpers/entites.mjs) ; une entité nommée inconnue lève
// une erreur.
const decode = s => decodeEntities(s, { strict: true });

function parseAttrs(src) {
    const attrs = {};
    for (const m of src.matchAll(ATTR)) attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
    return attrs;
}

export function parseHTML(src) {
    const root = { tag: '#root', attrs: {}, children: [], parent: null };
    const re = new RegExp(TAG.source, 'g');
    let cur = root, last = 0, m;
    while ((m = re.exec(src))) {
        if (m.index > last) cur.children.push({ tag: '#text', text: src.slice(last, m.index), parent: cur });
        last = re.lastIndex;
        if (m[1]) {
            const name = m[1].toLowerCase();
            let n = cur;
            while (n !== root && n.tag !== name) n = n.parent;
            if (n !== root) cur = n.parent;
            continue;
        }
        if (!m[2]) continue;
        const el = { tag: m[2].toLowerCase(), attrs: parseAttrs(m[3] || ''), children: [], parent: cur };
        cur.children.push(el);
        if (RAW.has(el.tag)) {
            const end = src.toLowerCase().indexOf(`</${el.tag}`, last);
            const stop = end === -1 ? src.length : end;
            el.children.push({ tag: '#text', text: src.slice(last, stop), parent: el });
            const close = src.indexOf('>', stop);
            last = re.lastIndex = close === -1 ? src.length : close + 1;
        } else if (!VOID.has(el.tag) && !m[4]) {
            cur = el;
        }
    }
    if (last < src.length) cur.children.push({ tag: '#text', text: src.slice(last), parent: cur });
    return root;
}

export function* descendants(node) {
    for (const c of node.children) {
        if (c.tag === '#text') continue;
        yield c;
        yield* descendants(c);
    }
}

export const all = (node, pred) => [...descendants(node)].filter(pred);
export const hasClass = (n, cls) => (n.attrs.class || '').split(/\s+/).includes(cls);
export const byClass = (node, cls) => all(node, n => hasClass(n, cls));
export const byTag = (node, tag) => all(node, n => n.tag === tag);
export const byId = (node, id) => all(node, n => n.attrs.id === id)[0] ?? null;
export const text = node => node.tag === '#text' ? node.text : node.children.map(text).join('');
export const norm = s => s.replace(/\s+/g, ' ').trim();
/** Projet d'un élément : data-project de sa vignette (accueil) ou id de sa fiche (Projets). */
export const projetDe = n => {
    while (n && !n.attrs['data-project'] && !hasClass(n, 'project-section')) n = n.parent;
    return n?.attrs['data-project'] ?? n?.attrs.id;
};

export const readText = rel => readFileSync(new URL(rel, ROOT), 'utf8');
export const readBytes = rel => readFileSync(new URL(rel, ROOT));
export const loadPage = rel => parseHTML(readText(rel));
export const fileExists = rel => existsSync(new URL(rel.replace(/^\//, ''), ROOT));
/** Ids d'un texte HTML : `id="…"` seul, pas `data-id="…"` ni `aria-id="…"`. */
export const idsIn = text => new Set([...text.matchAll(/(?<![\w-])id="([^"]+)"/g)].map(m => m[1]));
export const idsInFile = rel => idsIn(readText(rel));

/** Références locales d'une page : href, src, poster, data-video, data-poster, data-captions. */
export function localRefs(doc) {
    const refs = [];
    for (const el of descendants(doc)) {
        for (const attr of ['href', 'src', 'poster', 'data-video', 'data-poster', 'data-captions']) {
            const value = el.attrs[attr];
            if (!value || EXTERNAL.test(value)) continue;
            refs.push({ tag: el.tag, attr, value });
        }
    }
    return refs;
}

/** Références qui ne mènent à rien : fichier absent, ou fragment sans id correspondant. */
export function brokenRefs(page, doc, exists = fileExists, idsOf = idsInFile) {
    const broken = [];
    for (const { value } of localRefs(doc)) {
        const [path, frag] = value.split('#');
        // « #x » seul vise la page courante ; la racine du site (« / », « /#x ») est index.html.
        const file = path === '' ? page : (path.replace(/^\//, '') || 'index.html');
        if (!exists(file)) { broken.push(value); continue; }
        if (frag && !idsOf(file).has(frag)) broken.push(value);
    }
    return broken;
}
