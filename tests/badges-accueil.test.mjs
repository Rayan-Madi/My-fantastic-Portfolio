import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, parseHTML, byClass, byTag, readText, text, norm } from './helpers/html.mjs';
import { pageRules } from './helpers/css.mjs';
import { cascaded } from './helpers/cascade.mjs';
import { TEXTES_VIGNETTES, touches, vignetteNonLue } from './helpers/vignettes.mjs';

/* Revue finale du lot 3 : sur l'accueil, le badge « DÉMO » de la vignette de
   Battle of Roles recouvrait la fin du mot « Roles » écrit dans l'image dès
   que la vignette faisait moins de 254 px de large (262 px avec une police à
   chasse de 0,6 em) : tablettes en portrait et en paysage, petits portables.
   Passé de 9 à 11 px au lot 3 sans compensation, il mordait de 5 à 12 px sur
   le mot (mesuré dans Edge). La fiche de Projets avait déjà ce garde-fou
   (tests/projects-page.test.mjs), la vignette de l'accueil aucun.

   Même modèle (helpers/vignettes.mjs) : la boîte du badge, tirée de la
   cascade (@container compris), reste à 2 px au moins de chaque texte écrit
   dans l'image, pour chaque largeur de cadre de 203 px (colonne de 205 px de
   la grille, moins ses bordures) à 430 px (une seule colonne, juste avant
   d'en avoir deux). Dans un cadre étroit, le badge de démo ne garde que son
   icône ; son mot reste dans la page pour les lecteurs d'écran (sorti de la
   boîte, pas masqué). Le badge « EN LIGNE » de FEMED garde son mot : son
   image est une carte, sans titre à recouvrir, et ses textes ne sont pas
   relevés. */
const CADRES = [203, 430];
const LARGEURS = [375, 768, 820, 1024, 1440];
const SANS_RELEVE = ['femed'];
const ETROIT = 203;

export function badgesSurTexte(doc = loadPage('index.html'), rules = pageRules(doc), cadres = CADRES) {
    const out = [], lus = [];
    for (const carte of byClass(doc, 'project-card')) {
        const id = carte.attrs['data-project'], [cadre] = byClass(carte, 'project-cover'), [b] = cadre ? byClass(cadre, 'badge') : [];
        if (!b) { out.push(`${id} : vignette sans badge`); continue; }
        if (SANS_RELEVE.includes(id)) continue;
        lus.push(id);
        const nonLue = vignetteNonLue(id, byTag(cadre, 'img')[0]);
        if (nonLue) { out.push(nonLue); continue; }
        // Les règles @container ne valent que si le cadre est un conteneur.
        const sansConteneur = LARGEURS.filter(width => cascaded(rules, cadre, 'container-type', { width }) !== 'inline-size');
        if (sansConteneur.length) out.push(`${id} : .project-cover n'est pas un conteneur (container-type: inline-size) à ${sansConteneur.join(', ')} px`);
        for (const [cle, ws] of touches(rules, b, TEXTES_VIGNETTES[id], LARGEURS, cadres)) out.push(`${id} : ${cle}, cadres de ${Math.min(...ws)} à ${Math.max(...ws)} px`);
        // Le mot du badge reste lu : jamais display: none ni visibility: hidden.
        for (const mot of byTag(b, 'span')) {
            for (const width of LARGEURS) for (const container of cadres) {
                const env = { width, container };
                if (cascaded(rules, mot, 'display', env) === 'none' || cascaded(rules, mot, 'visibility', env) === 'hidden') {
                    out.push(`${id} : « ${norm(text(mot))} » retiré aux lecteurs d'écran dans un cadre de ${container} px, à ${width} px`);
                }
            }
        }
    }
    return { lus, ecarts: [...new Set(out)] };
}

test('accueil : le badge de chaque vignette reste à 2 px au moins du texte écrit dans son image, cadres de 203 à 430 px, et son mot reste lu', () => {
    assert.deepEqual(badgesSurTexte(), { lus: ['sniper', 'aithan', 'battle'], ecarts: [] });
});

const ACCUEIL_CSS = 'assets/css/accueil.css';
const avecFeuille = edit => {
    const doc = loadPage('index.html'), src = readText(ACCUEIL_CSS), casse = edit(src);
    assert.notEqual(casse, src, 'le défaut doit modifier la feuille');
    return badgesSurTexte(doc, pageRules(doc, { [ACCUEIL_CSS]: casse })).ecarts;
};
const BLOC = /@container \(max-width: 280px\) \{[\s\S]*?\n\}/;

test('témoin : badge de démo gardé avec son mot dans un cadre étroit (règle du lot 3 avant correction), signalé sur « Battle of Roles »', () => {
    assert.deepEqual(avecFeuille(s => s.replace(BLOC, '')),
        ['battle : « DÉMO » sur « Battle of Roles », cadres de 203 à 268 px', 'battle : « DÉMO » sur « Chaque carte jouée… », cadres de 203 à 245 px']);
});

test('témoin : seuil du cadre étroit trop bas (250 px), cadre qui n\'est plus un conteneur, mot du badge masqué aux lecteurs d\'écran, signalés', () => {
    assert.deepEqual(avecFeuille(s => s.replace('@container (max-width: 280px)', '@container (max-width: 250px)')),
        ['battle : « DÉMO » sur « Battle of Roles », cadres de 251 à 268 px']);
    assert.deepEqual(avecFeuille(s => s.replace(/(\.project-cover \{[^}]*?)\s*container-type: inline-size;/, '$1')),
        ['sniper', 'aithan', 'battle'].map(id => `${id} : .project-cover n'est pas un conteneur (container-type: inline-size) à ${LARGEURS.join(', ')} px`));
    const masque = avecFeuille(s => `${s}\n@container (max-width: 280px) { .badge-label { display: none; } }\n`);
    assert.deepEqual(masque, ['sniper', 'aithan', 'battle'].flatMap(id => LARGEURS.map(w => `${id} : « DÉMO » retiré aux lecteurs d'écran dans un cadre de ${ETROIT} px, à ${w} px`)));
});

test('témoin : vignette de Battle of Roles remplacée, ses textes sont à relever', () => {
    const src = readText('index.html'), casse = src.replace('src="assets/img/battle-of-roles.webp"', 'src="assets/img/sniper.webp"');
    assert.notEqual(casse, src, 'le défaut doit modifier la page');
    assert.deepEqual(badgesSurTexte(parseHTML(casse)).ecarts, ['battle : vignette assets/img/sniper.webp, textes relevés sur assets/img/battle-of-roles.webp']);
});
