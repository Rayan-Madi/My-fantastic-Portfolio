// Lecture minimale du Markdown pour les tests : blocs (titres, code
// délimité, texte) puis, dans le texte hors code, images, liens et adresses
// nues. Suffisante pour le README, pas un parseur CommonMark. Aucune
// dépendance.

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const ITEM = /^ {0,3}(?:[-*+]|\d+[.)])\s+/;

/**
 * Blocs dans l'ordre : { type: 'heading' | 'code' | 'text', section, … }.
 * `section` est le titre qui précède le bloc. Un bloc de texte est un
 * paragraphe ou une puce de liste (`item: true`), lignes de suite comprises.
 */
export function parseMarkdown(src) {
    const blocks = [];
    let section = '', fence = null, para = null;
    for (const line of src.split(/\r?\n/)) {
        if (fence) {
            const t = line.trim();
            if (t.startsWith(fence.mark) && t === fence.mark[0].repeat(t.length)) {
                blocks.push({ type: 'code', lang: fence.lang, lines: fence.lines, section });
                fence = null;
            } else {
                fence.lines.push(line);
            }
            continue;
        }
        const f = FENCE.exec(line);
        if (f) {
            fence = { mark: f[1], lang: f[2], lines: [] };
            para = null;
            continue;
        }
        const h = HEADING.exec(line);
        if (h) {
            section = h[2];
            blocks.push({ type: 'heading', level: h[1].length, text: h[2], section });
            para = null;
            continue;
        }
        if (!line.trim()) { para = null; continue; }
        if (para && !ITEM.test(line)) { para.text += '\n' + line.trim(); continue; }
        para = { type: 'text', item: ITEM.test(line), text: line.replace(ITEM, '').trim(), section };
        blocks.push(para);
    }
    // Bloc de code jamais fermé : il court jusqu'à la fin du document.
    if (fence) blocks.push({ type: 'code', lang: fence.lang, lines: fence.lines, section });
    return blocks;
}

// Points de code des entités nommées courantes.
const NAMED = {
    amp: 0x26, lt: 0x3c, gt: 0x3e, quot: 0x22, apos: 0x27, nbsp: 0xa0,
    mdash: 0x2014, ndash: 0x2013, hellip: 0x2026, laquo: 0xab, raquo: 0xbb
};

/** Entités HTML qu'un rendu Markdown décode : nommées courantes, &#…; et &#x…;. */
export function decodeEntities(s) {
    return s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (m, dec, hex, name) => {
        const code = name ? NAMED[name.toLowerCase()] : dec ? Number(dec) : Number.parseInt(hex, 16);
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    });
}

const CODE_SPAN = /(`+)[\s\S]*?\1/g;
const IMAGE = /!\[([^\]]*)\]\(\s*<?([^\s)>]+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
const LINK = /\[([^\]]*)\]\(\s*<?([^\s)>]+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
const AUTOLINK = /<([a-z][a-z0-9+.-]*:[^\s<>]+)>/gi;
const BARE = /\bhttps?:\/\/[^\s<>()[\]`]+/gi;

/**
 * Contenu en ligne d'un bloc de texte : images { alt, src }, liens { text,
 * href } (liens Markdown, liens entre chevrons, adresses nues comme GitHub
 * les rend) et texte rendu. Le code en ligne n'est ni un lien ni une image.
 */
export function inline(src) {
    const images = [], links = [];
    let rest = src.replace(CODE_SPAN, ' ');
    rest = rest.replace(IMAGE, (_, alt, url) => { images.push({ alt, src: url }); return ' '; });
    rest = rest.replace(LINK, (_, label, href) => { links.push({ text: label, href }); return ` ${label} `; });
    rest = rest.replace(AUTOLINK, (_, href) => { links.push({ text: href, href }); return ' '; });
    for (const m of rest.matchAll(BARE)) {
        const href = m[0].replace(/[.,;:!?'"]+$/, '');
        links.push({ text: href, href });
    }
    return { images, links, text: decodeEntities(rest) };
}

/** Blocs d'une section (titre exact), sans le titre lui-même. */
export const sectionBlocks = (blocks, title) => blocks.filter(b => b.section === title && b.type !== 'heading');

/** Lignes de commande des blocs de code d'une liste de blocs. */
export const commands = blocks => blocks.filter(b => b.type === 'code')
    .flatMap(b => b.lines.map(l => l.trim()).filter(Boolean));
