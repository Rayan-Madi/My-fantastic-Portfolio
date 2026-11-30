// Analyse CSS minimale pour les tests : règles et blocs @ englobants.
import { EXTERNAL, all, text, readText } from './html.mjs';

function parseDecls(src) {
    const decls = {};
    for (const part of src.split(';')) {
        const i = part.indexOf(':');
        if (i > 0) decls[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim().replace(/\s+/g, ' ');
    }
    return decls;
}

export function parseCSS(src) {
    const rules = [], stack = [];
    let buf = '';
    const inStyleRule = () => stack.length > 0 && !stack[stack.length - 1].startsWith('@');
    for (const ch of src.replace(/\/\*[\s\S]*?\*\//g, '')) {
        if (ch === '{') {
            stack.push(buf.trim().replace(/\s+/g, ' '));
            buf = '';
        } else if (ch === '}') {
            const prelude = stack.pop();
            if (prelude !== undefined && !prelude.startsWith('@')) {
                rules.push({
                    selectors: prelude.split(',').map(s => s.trim()),
                    decls: parseDecls(buf),
                    at: stack.filter(p => p.startsWith('@'))
                });
            }
            buf = '';
        } else if (ch === ';' && !inStyleRule()) {
            buf = '';   // instruction hors règle (@import…) : ignorée
        } else {
            buf += ch;
        }
    }
    return rules;
}

export const loadCSS = rel => parseCSS(readText(rel));

// Règles des feuilles locales liées par la page et de ses blocs <style>,
// dans l'ordre du document ; une feuille externe (Google Fonts, tâche 9)
// n'est pas lue : elle ne déclare que des @font-face. `replace` substitue
// le texte d'une feuille liée (témoins).
export function pageRules(doc, replace = {}) {
    return all(doc, n => n.tag === 'style' || (n.tag === 'link' && n.attrs.rel === 'stylesheet' && !EXTERNAL.test(n.attrs.href)))
        .flatMap(n => parseCSS(n.tag === 'style' ? text(n) : replace[n.attrs.href] ?? readText(n.attrs.href)));
}

export function rulesFor(rules, selector, { media } = {}) {
    return rules.filter(r => r.selectors.includes(selector) && (
        media === undefined ? true
            : media === null ? r.at.length === 0
                : r.at.some(a => a.includes(media))));
}

/** Propriétés personnalisées de :root (hors @media) d'une feuille, par
    défaut base.css : { '--bg': '#14171c', … }. */
export const jetons = (css = readText('assets/css/base.css')) => Object.assign({}, ...parseCSS(css)
    .filter(r => r.selectors.includes(':root') && !r.at.length)
    .map(r => Object.fromEntries(Object.entries(r.decls).filter(([k]) => k.startsWith('--')))));
