// Vignettes des projets : recadre une image en 16:10, la réduit sans jamais
// l'agrandir, et l'encode en WebP de 150 Ko au plus avec le canevas d'Edge
// sans interface (Node n'a pas d'encodeur WebP, Windows non plus).
//
//   node tools/vignette.mjs <source> <cible.webp> [--rect x,y,l,h] [--largeur 1280]
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluer, launch, lancerPuisFermer } from './capture.mjs';

export const RATIO = 16 / 10;
export const MAX_OCTETS = 150 * 1024;
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const QUALITES = [0.9, 0.84, 0.78, 0.72, 0.66, 0.6, 0.55, 0.5];

/** Le rectangle imposé (vérifié), ou le plus grand rectangle 16:10 centré. */
export function rect16x10(largeur, hauteur, rect = null) {
    if (rect) {
        const { x, y, l, h } = rect;
        if (x + l > largeur || y + h > hauteur) throw new Error(`rectangle ${x},${y},${l},${h} hors de l'image ${largeur}x${hauteur}`);
        // l et h positifs d'abord : 0 / 0 donne NaN, qui passerait la
        // comparaison, et -16 / -10 donne 1,6.
        if (!(l > 0 && h > 0) || Math.abs(l / h - RATIO) > 0.01) throw new Error(`rectangle ${l}x${h} pas en 16:10`);
        return { x, y, l, h };
    }
    const l = Math.min(largeur, Math.floor(hauteur * RATIO));
    const h = Math.min(hauteur, Math.round(l / RATIO));
    return { x: Math.floor((largeur - l) / 2), y: Math.floor((hauteur - h) / 2), l, h };
}

/** Largeur multiple de 8 (hauteur entière en 16:10), plafonnée, jamais agrandie. */
export function tailleSortie(l, max = 1280) {
    const largeur = Math.floor(Math.min(l, max) / 8) * 8;
    return { largeur, hauteur: largeur * 5 / 8 };
}

/* Chaque champ en chiffres seuls : Number('') vaut 0, Number('0x10') 16,
   Number('1e3') 1000 et Number(' 1') 1, et « ,,1600,1000 » passait pour
   0,0,1600,1000 (revue finale du lot 2). */
export function parseRect(texte) {
    const v = String(texte).split(',');
    if (v.length !== 4 || v.some(k => !/^\d+$/.test(k))) throw new Error(`--rect attendu : x,y,l,h en entiers positifs, reçu « ${texte} »`);
    const [x, y, l, h] = v.map(Number);
    return { x, y, l, h };
}

// Exécuté dans la page : réduit window.__src et encode en WebP, en
// baissant la qualité jusqu'à passer sous le plafond. Un navigateur sans
// encodeur WebP rend un PNG (convertToBlob retombe sur image/png) : refusé,
// au lieu d'être écrit sous un nom en .webp. Le message d'échec est tiré du
// plafond et de la dernière qualité reçus (revue finale du lot 2).
export const ENCODE = `async (r, out, max, qualites) => {
    const canvas = new OffscreenCanvas(out.largeur, out.hauteur);
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(window.__src, r.x, r.y, r.l, r.h, 0, 0, out.largeur, out.hauteur);
    for (const quality of qualites) {
        const blob = await canvas.convertToBlob({ type: 'image/webp', quality });
        if (blob.type !== 'image/webp') return { erreur: 'pas encodé en WebP (' + blob.type + ')' };
        if (blob.size > max) continue;
        const octets = new Uint8Array(await blob.arrayBuffer());
        let s = '';
        for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
        return { b64: btoa(s), quality, octets: blob.size };
    }
    return { erreur: 'plus de ' + Math.round(max / 1024) + ' Ko même en qualité ' + String(qualites[qualites.length - 1]).replace('.', ',') };
}`;

const USAGE = 'usage : node tools/vignette.mjs <source> <cible.webp> [--rect x,y,l,h] [--largeur 1280]';

/* Options lues en une passe : --rect <x,y,l,h> et --largeur <entier ≥ 8>,
   une fois chacune au plus, valeur présente. Tout le reste lève le mode
   d'emploi : une option mal écrite (--rect=…), inconnue ou sans valeur
   était ignorée, et l'outil écrivait le recadrage centré en code 0 (revue
   finale du lot 2). */
export function lireOptions(opts) {
    const vues = {};
    for (let i = 0; i < opts.length; i += 2) {
        const [nom, valeur] = [opts[i], opts[i + 1]];
        if (nom !== '--rect' && nom !== '--largeur') throw new Error(`option inconnue « ${nom} » ; ${USAGE}`);
        if (nom in vues) throw new Error(`${nom} donnée deux fois ; ${USAGE}`);
        if (valeur === undefined || valeur.startsWith('--')) throw new Error(`${nom} sans valeur ; ${USAGE}`);
        vues[nom] = valeur;
    }
    const largeur = vues['--largeur'] ?? '1280';
    if (!/^\d+$/.test(largeur) || Number(largeur) < 8) throw new Error(`--largeur attendue en entier d'au moins 8, reçu « ${largeur} » ; ${USAGE}`);
    return { rect: vues['--rect'] === undefined ? null : parseRect(vues['--rect']), largeur: Number(largeur) };
}

// `lancer` remplace launch, `processus` remplace process (tests).
export async function main([source, cible, ...opts], { lancer = launch, processus = process } = {}) {
    if (!source || !cible?.toLowerCase().endsWith('.webp')) throw new Error(USAGE);
    const options = lireOptions(opts);
    const type = TYPES[extname(source).toLowerCase()];
    if (!type) throw new Error(`format non pris en charge : ${extname(source)}`);
    const b64 = readFileSync(source).toString('base64');
    await lancerPuisFermer(lancer, async edge => {
        const [w, h] = await evaluer(edge.page, `(async () => {
            const octets = Uint8Array.from(atob('${b64}'), c => c.charCodeAt(0));
            window.__src = await createImageBitmap(new Blob([octets], { type: '${type}' }));
            return [__src.width, __src.height];
        })()`);
        const r = rect16x10(w, h, options.rect);
        const out = tailleSortie(r.l, options.largeur);
        const res = await evaluer(edge.page, `(${ENCODE})(${JSON.stringify(r)}, ${JSON.stringify(out)}, ${MAX_OCTETS}, ${JSON.stringify(QUALITES)})`);
        if (res.erreur) throw new Error(res.erreur);
        writeFileSync(cible, Buffer.from(res.b64, 'base64'));
        console.log(`${cible} : ${out.largeur}x${out.hauteur}, ${res.octets} octets, qualité ${res.quality}, source ${w}x${h}, rectangle ${r.x},${r.y},${r.l},${r.h}`);
    }, { processus });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
