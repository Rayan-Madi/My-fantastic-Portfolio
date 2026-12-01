// Entités HTML, décodées comme le navigateur les affiche : un seul décodeur
// pour les pages (html.mjs, textes.mjs) et pour le README (markdown.mjs).
// Avant la revue finale du lot 3, les pages n'en décodaient que six : un
// tiret cadratin écrit &mdash; ou &#8212;, une apostrophe écrite &rsquo;,
// passaient sous les garde-fous des textes (tirets, appel à l'embauche).

// Points de code des entités nommées courantes (noms sensibles à la casse).
const NAMED = {
    amp: 0x26, lt: 0x3c, gt: 0x3e, quot: 0x22, apos: 0x27, nbsp: 0xa0,
    mdash: 0x2014, ndash: 0x2013, hellip: 0x2026, laquo: 0xab, raquo: 0xbb,
    lsquo: 0x2018, rsquo: 0x2019, sbquo: 0x201a, ldquo: 0x201c, rdquo: 0x201d, bdquo: 0x201e,
    middot: 0xb7, bull: 0x2022, minus: 0x2212, times: 0xd7, deg: 0xb0, euro: 0x20ac,
    copy: 0xa9, reg: 0xae, trade: 0x2122, shy: 0xad, thinsp: 0x2009, ensp: 0x2002, emsp: 0x2003,
    agrave: 0xe0, acirc: 0xe2, ccedil: 0xe7, egrave: 0xe8, eacute: 0xe9, ecirc: 0xea, euml: 0xeb,
    icirc: 0xee, iuml: 0xef, ocirc: 0xf4, ugrave: 0xf9, ucirc: 0xfb, uuml: 0xfc, oelig: 0x153,
    Agrave: 0xc0, Acirc: 0xc2, Ccedil: 0xc7, Egrave: 0xc8, Eacute: 0xc9, Ecirc: 0xca, OElig: 0x152
};
// Entités nommées lues sans tenir compte de la casse par l'ancien décodeur
// du README (&MDASH; n'existe pas en HTML) : seul le nom exact compte ici.

/**
 * Texte où chaque entité (&nom;, &#…;, &#x…;) est remplacée par son
 * caractère. Une entité nommée absente de la table, ou un point de code
 * invalide, est laissée telle quelle (ce que fait un rendu Markdown), sauf
 * avec `strict` : elle lève alors une erreur, pour qu'un texte de page ne
 * soit jamais lu autrement que le navigateur l'affiche.
 */
export function decodeEntities(s, { strict = false } = {}) {
    return s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z][a-z0-9]*));/gi, (m, dec, hex, name) => {
        const code = name ? NAMED[name] : dec ? Number(dec) : Number.parseInt(hex, 16);
        if (code > 0 && code <= 0x10ffff) return String.fromCodePoint(code);
        if (strict) throw new Error(`entité HTML non gérée : ${m} (à ajouter à tests/helpers/entites.mjs)`);
        return m;
    });
}
