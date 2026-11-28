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
