// Valeur qu'un élément reçoit au-delà de la cascade seule (cascade.mjs ne
// fait pas l'héritage et ne lit pas var()) : valeur héritée du plus proche
// ancêtre, propriétés personnalisées résolues. Un seul calcul, partagé par
// les tests de Projets, de la pastille de la barre et du héros.
import { cascaded } from './cascade.mjs';

/** Valeur de `prop` pour `el`, déclarée sur lui ou héritée du plus proche ancêtre qui la fixe : { el, v }, ou null. */
export function herite(rules, el, prop, width) {
    for (let n = el; n && n.tag !== '#root'; n = n.parent) {
        const v = cascaded(rules, n, prop, { width });
        if (v !== undefined && v !== 'inherit') return { el: n, v };
    }
    return null;
}

/**
 * `valeur` où chaque var(--x) est remplacée par la valeur que `el` reçoit
 * (les propriétés personnalisées s'héritent), repli compris. Pour un jeton
 * de :root, passer l'élément <html>.
 */
export function resoudre(rules, el, valeur, width, prof = 0) {
    if (prof > 8) throw new Error(`var() en boucle : ${valeur}`);
    return valeur.replace(/var\((--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (_, nom, repli) => {
        const d = herite(rules, el, nom, width);
        if (!d && repli === undefined) throw new Error(`${nom} jamais définie`);
        return resoudre(rules, d ? d.el : el, d ? d.v : repli.trim(), width, prof + 1);
    });
}

// Propriétés longues tirées d'un raccourci (cascade.mjs) : une règle qui ne
// déclare que le raccourci compte pour elles.
const RACCOURCIS = { 'font-size': ['font'], 'font-weight': ['font'], 'line-height': ['font'], 'font-family': ['font'] };

/**
 * Lecture de la cascade pour toute une page, quand un test lit chaque
 * élément (revue finale du lot 3) : seules les règles qui déclarent la
 * propriété sont parcourues (leur ordre relatif est gardé, le résultat est
 * donc celui de cascaded), et chaque (élément, propriété, largeur) n'est lu
 * qu'une fois. Rend :
 * - get(el, prop, width) : valeur déclarée gagnante, comme cascaded() ;
 * - recu(el, prop, width) : valeur déclarée sur l'élément ou héritée du plus
 *   proche ancêtre qui la fixe, { el, v } ou null, comme herite() ;
 * - resoudre(valeur) : var() remplacées par les jetons de :root.
 * Les propriétés personnalisées doivent n'être déclarées que sur :root
 * (sinon var() dépendrait de l'élément : erreur). container : largeur du
 * conteneur des requêtes @container (large par défaut : libellés longs).
 */
export function lecteur(rules, { container = 1e9 } = {}) {
    const parProp = new Map(), lus = new Map();
    const regles = prop => {
        if (!parProp.has(prop)) {
            const noms = new Set([prop, 'all', ...(RACCOURCIS[prop] ?? [])]);
            parProp.set(prop, rules.filter(r => Object.keys(r.decls).some(d => noms.has(d))));
        }
        return parProp.get(prop);
    };
    const get = (el, prop, width) => {
        let m = lus.get(el);
        if (!m) lus.set(el, m = new Map());
        const cle = `${prop}@${width}`;
        if (!m.has(cle)) m.set(cle, cascaded(regles(prop), el, prop, { width, container }));
        return m.get(cle);
    };
    const recu = (el, prop, width) => {
        for (let n = el; n && n.tag !== '#root'; n = n.parent) {
            const v = get(n, prop, width);
            if (v !== undefined && v !== 'inherit') return { el: n, v };
        }
        return null;
    };
    const ailleurs = rules.filter(r => Object.keys(r.decls).some(d => d.startsWith('--')) && !r.selectors.every(s => s === ':root'));
    if (ailleurs.length) throw new Error(`propriété personnalisée déclarée hors de :root : ${ailleurs[0].selectors.join(', ')}`);
    const jetons = Object.assign({}, ...rules.filter(r => r.selectors.includes(':root') && !r.at.length).map(r => r.decls));
    const jeton = v => v.replace(/var\((--[\w-]+)\)/g, (_, j) => {
        if (jetons[j] === undefined) throw new Error(`${j} jamais définie`);
        return jeton(jetons[j]);
    });
    return { get, recu, resoudre: jeton };
}
