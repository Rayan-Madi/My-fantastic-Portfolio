// Point d'état : le span.status-dot posé devant « En alternance », dans la
// pastille de la barre (trois pages) et dans la ligne d'état du héros. Une
// seule lecture, pour les deux, de sa structure et du conteneur flex qui lui
// donne sa taille ; sa couleur, ses 6 px déclarés et sa fixité sont lus dans
// la cascade par tests/alternance.test.mjs.
import { descendants, hasClass, text, norm } from './html.mjs';
import { cascaded } from './cascade.mjs';

/**
 * Point décoratif d'un lien : seul élément du lien, masqué aux lecteurs
 * d'écran, vide, placé avant le texte. Rend { point, ecarts } : le point
 * (null s'il n'est pas le seul élément du lien) et ce qui ne va pas, sans
 * préfixe ; `lien` nomme le lien dans le premier message (« la pastille »).
 */
export function pointDEtat(a, lien) {
    const dedans = [...descendants(a)];
    const point = dedans.length === 1 && dedans[0].tag === 'span' && hasClass(dedans[0], 'status-dot') ? dedans[0] : null;
    if (!point) return { point, ecarts: [`un seul élément attendu dans ${lien}, le point (span.status-dot)`] };
    const ecarts = [];
    if (point.attrs['aria-hidden'] !== 'true') ecarts.push('point sans aria-hidden="true"');
    if (norm(text(point))) ecarts.push('point avec du texte');
    if (a.children.find(n => n.tag !== '#text' || norm(n.text)) !== point) ecarts.push('le point doit précéder le texte');
    return { point, ecarts };
}

// Ce que le lien du point peut être sans en faire un conteneur flex : le
// point y reste un <span> en ligne.
const FLEX = ['flex', 'inline-flex'], SANS_FLEX = [undefined, 'inline', 'block', 'inline-block', 'none'];

/**
 * Raison pour laquelle le point est écrasé à cette largeur, ou null.
 * `.status-dot` (base.css) n'a pas de display à lui, et un <span> en ligne
 * ignore width et height : le point ne reçoit ses 6 px, son écart avec le
 * texte (gap) et son centrage (align-items) que comme enfant d'un conteneur
 * flex, son lien (`lien` le nomme dans le message). Mesuré dans Edge : sans
 * `display: inline-flex` sur le lien, le point passe de 6 × 6 px à 0 × 18 px
 * dans le héros, à 0 × 15 px dans la barre. Tout autre display, sur le lien
 * ou sur le point hors d'un conteneur flex, lève une erreur : ce modèle ne
 * saurait pas dire la taille du point.
 */
export function pointEcrase(rules, point, width, lien) {
    const [conteneur, propre] = [point.parent, point].map(el => cascaded(rules, el, 'display', { width }));
    if (FLEX.includes(conteneur)) return null;
    if (!SANS_FLEX.includes(conteneur)) throw new Error(`display non géré sur ${lien} : ${conteneur}`);
    if (![undefined, 'inline', 'none'].includes(propre)) throw new Error(`display du point non géré hors d'un conteneur flex : ${propre}`);
    return `display: ${conteneur ?? 'aucun'} sur ${lien}, flex ou inline-flex attendu`;
}
