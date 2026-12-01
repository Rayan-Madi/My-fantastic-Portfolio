// Pastille ou bouton posé en haut à droite d'une vignette, et textes écrits
// dans l'image de cette vignette : le modèle partagé par les fiches de
// Projets (bouton de démo, tests/projects-page.test.mjs) et les vignettes de
// l'accueil (badge, tests/projects-home.test.mjs). Sa boîte, tirée de la
// cascade (@container compris), se compare aux boîtes des textes relevées
// dans les images. Libellé en chasse fixe de 0,6 em, la plus large des
// polices de --mono (SF Mono, Menlo ; Consolas, sous Windows, fait 0,55 em),
// plus l'espacement des lettres ; icône de 1 em ; gap entre les éléments
// flex. Les boîtes de texte ont été relevées le 26/11 dans les images
// (pixels dont le canal le plus fort dépasse 70 sur leur fond sombre, dans
// chaque bloc de texte repéré à l'œil), en px de l'image d'origine : une
// vignette changée doit être relevée de nouveau, d'où l'empreinte de chaque
// fichier. Sniper n'a aucun texte dans son image.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ROOT, text, norm } from './html.mjs';
import { cascaded } from './cascade.mjs';

export const TEXTES_VIGNETTES = {
    sniper: { image: 'assets/img/sniper.webp', sha256: 'cb3e77b4524f', taille: [1280, 800], textes: {} },
    aithan: { image: 'assets/img/aithan.webp', sha256: '6883be33d334', taille: [1152, 720], textes: {
        '◆ RÉFLEXION': [551, 31, 620, 42], recall_memory: [531, 277, 642, 298] } },
    battle: { image: 'assets/img/battle-of-roles.webp', sha256: 'dc5ff5dd7999', taille: [1280, 800], textes: {
        'TROIS RÔLES · UN TRÔNE': [510, 33, 764, 40], 'Battle of Roles': [364, 70, 918, 150],
        'Chaque carte jouée…': [397, 166, 884, 183], "SE CONNECTER · S'INSCRIRE · JOUER EN INVITÉ": [339, 216, 907, 264],
        'Contempler le panthéon…': [510, 289, 769, 302], "L'ARÈNE DES RÔLES": [516, 402, 759, 418],
        'Survole-les…': [561, 433, 719, 445], 'MAGE': [317, 630, 468, 696], 'CHEVALIER': [542, 630, 739, 700], 'LOUP': [766, 630, 902, 700] } }
};
export const CHASSE = 0.6, MARGE_TEXTE = 2;
export const empreinte = rel => createHash('sha256').update(readFileSync(new URL(rel, ROOT))).digest('hex').slice(0, 12);
const longueur = (v, em) => {
    const m = /^(-?\d*\.?\d+)(px|em)?$/.exec(v ?? '');
    if (!m || (m[2] === undefined && Number(m[1]) !== 0)) throw new Error(`longueur non gérée : ${v}`);
    return Number(m[1]) * (m[2] === 'em' ? em : 1);
};

// Le bouton dans un cadre de largeur `container` : largeur, haut, retrait à
// droite, hauteur et libellé visible.
function bouton(rules, b, width, container) {
    const env = { width, container }, get = (el, p) => cascaded(rules, el, p, env);
    const fs = longueur(get(b, 'font-size'), 16);
    const lh = get(b, 'line-height'), ligne = /^\d*\.?\d+$/.test(lh) ? Number(lh) * fs : longueur(lh, fs);
    const ls = get(b, 'letter-spacing') === undefined ? 0 : longueur(get(b, 'letter-spacing'), fs);
    const bord = Number(/(\d*\.?\d+)px/.exec(get(b, 'border') ?? '0px')[1]);
    const pad = cote => longueur(get(b, `padding-${cote}`) ?? '0', fs);
    // Éléments flex : enfants affichés, et chaque suite de texte entre eux.
    const items = [];
    let suite = '';
    const fin = () => { if (norm(suite)) items.push({ texte: norm(suite) }); suite = ''; };
    for (const n of b.children) {
        if (n.tag === '#text') { suite += n.text; continue; }
        fin();
        // Masqué, ou sorti du flux (libellé gardé pour les lecteurs d'écran
        // mais retiré de la boîte, position: absolute) : pas un élément flex.
        if (get(n, 'display') === 'none' || get(n, 'position') === 'absolute') continue;
        // Icône : 1 em de sa propre taille de police si elle en déclare une.
        const fsIcone = get(n, 'font-size') === undefined ? fs : longueur(get(n, 'font-size'), fs);
        items.push(n.tag === 'svg' ? { icone: longueur(get(n, 'width'), fsIcone) } : { texte: norm(text(n)) });
    }
    fin();
    const largeur = 2 * bord + pad('left') + pad('right') + longueur(get(b, 'gap') ?? '0', fs) * (items.length - 1)
        + items.reduce((t, it) => t + (it.icone ?? [...it.texte].length * (CHASSE * fs + ls)), 0);
    return { largeur, haut: longueur(get(b, 'top'), fs), retrait: longueur(get(b, 'right'), fs),
             hauteur: 2 * bord + pad('top') + pad('bottom') + ligne, libelle: items.filter(it => it.texte).map(it => it.texte).join(' ') };
}

// Seuils des @container de la feuille : entre deux seuils, la cascade ne
// change pas ; le bouton n'est donc lu qu'une fois par plage (sinon, des
// dizaines de milliers de lectures de la cascade).
export const seuilsConteneur = rules => [...new Set(rules.flatMap(r => r.at).filter(a => a.startsWith('@container'))
    .flatMap(a => [...a.matchAll(/(\d+(?:\.\d+)?)px/g)].map(m => Number(m[1]))))];
export function boiteBouton(rules, b, width, container, memo) {
    const cle = [width, ...memo.seuils.map(s => (container <= s ? 1 : 0) + (container >= s ? 2 : 0))].join();
    if (!memo.lus.has(cle)) memo.lus.set(cle, bouton(rules, b, width, container));
    const { largeur, haut, retrait, hauteur, libelle } = memo.lus.get(cle);
    return { boite: [container - retrait - largeur, haut, container - retrait, haut + hauteur], libelle };
}

/**
 * Textes de l'image que la pastille `b` touche (à moins de MARGE_TEXTE px),
 * pour chaque largeur de cadre de cadres[0] à cadres[1] : Map « libellé sur
 * texte » -> largeurs de cadre. `v` : entrée de TEXTES_VIGNETTES.
 */
export function touches(rules, b, v, largeurs, cadres) {
    const out = new Map();   // « libellé sur texte » -> largeurs de cadre
    const memo = { seuils: seuilsConteneur(rules), lus: new Map() };
    for (const width of largeurs) {
        for (let w = cadres[0]; w <= cadres[1]; w++) {
            const { boite: [x0, y0, x1, y1], libelle } = boiteBouton(rules, b, width, w, memo);
            const k = w / v.taille[0];
            for (const [nom, [a0, b0, a1, b1]] of Object.entries(v.textes)) {
                const dx = Math.max(a0 * k - x1, x0 - a1 * k), dy = Math.max(b0 * k - y1, y0 - b1 * k);
                if (Math.max(dx, dy) < MARGE_TEXTE) {
                    const cle = `« ${libelle} » sur « ${nom} »`;
                    if (!out.get(cle)?.includes(w)) out.set(cle, [...(out.get(cle) ?? []), w]);
                }
            }
        }
    }
    return out;
}

/** Raison pour laquelle la vignette `img` du projet `id` ne peut pas être lue, ou null. */
export function vignetteNonLue(id, img) {
    const v = TEXTES_VIGNETTES[id];
    if (!v) return `${id} : textes de la vignette jamais relevés`;
    if (img?.attrs.src !== v.image) return `${id} : vignette ${img?.attrs.src}, textes relevés sur ${v.image}`;
    if (empreinte(v.image) !== v.sha256) return `${id} : ${v.image} a changé, ses textes sont à relever de nouveau`;
    return null;
}
