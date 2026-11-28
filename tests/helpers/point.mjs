// Point d'état : le span.status-dot posé devant « En alternance », dans la
// pastille de la barre (trois pages) et dans la ligne d'état du héros. Une
// seule lecture de sa structure pour les deux ; sa couleur, sa taille et sa
// fixité sont lues dans la cascade par tests/alternance.test.mjs.
import { descendants, hasClass, text, norm } from './html.mjs';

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
