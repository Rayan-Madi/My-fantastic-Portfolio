// Ce que le visiteur lit ou entend sur une page (spec 5.7, 5.8, 5.9) : le
// texte visible, hors <script>, <style>, <template> et commentaires (que
// parseHTML ne garde pas), le <title>, les <meta> de description et de
// partage, et les attributs lus : alt, aria-label, title, placeholder et
// data-title (titre de la lightbox). Entités décodées, espaces réduits.
// textesLus lit morceau par morceau (un texte par nœud, par attribut, par
// meta) ; passagesLus relit le seul texte visible, par passages entiers.
import { norm } from './html.mjs';

const MUETS = new Set(['script', 'style', 'template']);
const ATTRIBUTS = ['alt', 'aria-label', 'title', 'placeholder', 'data-title'];
const META = /^(description|og:title|og:description|twitter:title|twitter:description)$/;
const decoder = s => s.replace(/&nbsp;/g, '\u00a0').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const nom = n => `<${n.tag}${n.attrs.class ? '.' + n.attrs.class.trim().split(/\s+/)[0] : ''}>`;

/** [{ ou, texte }] : où le texte est lu (élément, attribut ou meta) et le texte. */
export function textesLus(doc) {
    const out = [];
    const lire = (ou, texte) => { const t = norm(decoder(texte ?? '')); if (t) out.push({ ou, texte: t }); };
    const visiter = n => {
        for (const c of n.children) {
            if (c.tag === '#text') { lire(nom(n), c.text); continue; }
            if (MUETS.has(c.tag)) continue;
            for (const a of ATTRIBUTS) lire(`${nom(c)} ${a}`, c.attrs[a]);
            const cle = c.attrs.name ?? c.attrs.property;
            if (c.tag === 'meta' && META.test(cle ?? '')) lire(`meta ${cle}`, c.attrs.content);
            visiter(c);
        }
    };
    visiter(doc);
    return out;
}

// Balises en ligne : elles ne coupent pas une phrase (le visiteur lit
// « En <strong>recherche</strong> » d'un trait).
const EN_LIGNE = new Set(['a', 'b', 'em', 'i', 'span', 'strong']);

/**
 * Texte visible seul (ni attribut ni <meta> : voir textesLus), lu par
 * passages entiers : [{ ou, texte }], `ou` étant le bloc qui porte le
 * passage. Une balise en ligne ne coupe pas un passage, le bord de toute
 * autre balise le coupe. Un <br> vaut un espace ; avec `lignes`, il coupe
 * aussi (une entrée par ligne affichée).
 */
export function passagesLus(doc, { lignes = false } = {}) {
    const out = [];
    const visiter = bloc => {
        let passage = '';
        const clore = () => {
            const t = norm(decoder(passage));
            if (t) out.push({ ou: nom(bloc), texte: t });
            passage = '';
        };
        const suivre = n => {
            for (const c of n.children) {
                if (c.tag === '#text') passage += c.text;
                else if (MUETS.has(c.tag)) continue;
                else if (c.tag === 'br') { if (lignes) clore(); else passage += ' '; }
                else if (EN_LIGNE.has(c.tag)) suivre(c);
                else { clore(); visiter(c); }
            }
        };
        suivre(bloc);
        clore();
    };
    visiter(doc);
    return out;
}
