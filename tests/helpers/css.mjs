// Analyse CSS minimale pour les tests : règles et blocs @ englobants.
import { readText } from './html.mjs';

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

export function rulesFor(rules, selector, { media } = {}) {
    return rules.filter(r => r.selectors.includes(selector) && (
        media === undefined ? true
            : media === null ? r.at.length === 0
                : r.at.some(a => a.includes(media))));
}
