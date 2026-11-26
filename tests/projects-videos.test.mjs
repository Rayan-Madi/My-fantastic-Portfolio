import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT, loadPage, all, hasClass } from './helpers/html.mjs';
import { mp4Size, mp4Pistes, mp4Duree, mp4Codecs } from './helpers/mp4.mjs';
import { webpSize, fauxWebp } from './helpers/webp.mjs';

// Spec 4.4 : démos en 720p, 20 à 40 s, sans son ; exception AITHAN (assistant
// vocal), dont la démo garde le son. Battle of Roles garde sa vidéo d'avant
// (14 s, 999×890), hors de ces règles par décision du lot 2.
const NOUVELLES = { 'assets/video/sniper.mp4': { son: false }, 'assets/video/aithan.mp4': { son: true } };
const lire = chemin => readFileSync(new URL(chemin, ROOT));

test('témoin : pistes et durée lues dans un vrai MP4 du dépôt', () => {
    const battle = lire('assets/video/battle-of-roles.mp4');
    assert.deepEqual(mp4Pistes(battle), ['vide']);
    assert.ok(mp4Duree(battle) > 13 && mp4Duree(battle) < 15);
});

for (const [chemin, { son }] of Object.entries(NOUVELLES)) {
    test(`${chemin} : 1280x720, 20 à 40 s, ${son ? 'avec' : 'sans'} son`, () => {
        const buf = lire(chemin);
        assert.deepEqual(mp4Size(buf), { width: 1280, height: 720 });
        const d = mp4Duree(buf);
        assert.ok(d >= 20 && d <= 40, `${d} s`);
        assert.deepEqual(mp4Pistes(buf).sort(), son ? ['soun', 'vide'] : ['vide']);
    });
}

test('fiches Sniper et AITHAN : bouton de démo branché sur ces vidéos et leurs affiches', () => {
    const boutons = Object.fromEntries(all(loadPage('mesprojets.html'), n => hasClass(n, 'play-demo'))
        .map(b => [b.attrs['data-video'], b.attrs]));
    assert.equal(boutons['assets/video/sniper.mp4']?.['data-poster'], 'assets/img/sniper-poster.webp');
    assert.equal(boutons['assets/video/aithan.mp4']?.['data-poster'], 'assets/img/aithan-poster.webp');
    // Revue finale du lot 2 : « filmés dans le moteur du jeu » contredisait la fiche
    // (« écrit en Three.js sans moteur de jeu »).
    assert.equal(boutons['assets/video/sniper.mp4']['data-title'], 'Sniper, plans tournés dans le jeu');
    assert.equal(boutons['assets/video/aithan.mp4']['data-title'], 'AITHAN, deux questions et ses réponses (avec le son)');
});

/* Affiche : les proportions de sa vidéo. Le lecteur est en preload="none" :
   avant les métadonnées, c'est l'affiche qui lui donne sa taille, et une
   autre proportion le ferait sauter au lancement de la lecture. Les
   nouvelles démos (spec 4.4, 720p) ont une affiche à la taille même de la
   vidéo, 1280x720. Battle of Roles garde son affiche d'avant (1000x890
   pour 999x890). Le contenu de chaque affiche (une image de sa propre
   vidéo) n'est pas vérifié ici : il l'a été à l'œil (tâche 6). */
export function ecartAffiche(affiche, video, { memeTaille = false } = {}) {
    const a = webpSize(affiche), v = mp4Size(video);
    const dit = `affiche ${a.width}x${a.height}, vidéo ${Math.round(v.width)}x${Math.round(v.height)}`;
    if (Math.abs(a.width / a.height / (v.width / v.height) - 1) > 0.01) return `${dit} : autres proportions`;
    if (memeTaille && (a.width !== v.width || a.height !== v.height)) return `${dit} : autre taille`;
    return null;
}

test('témoin : ancienne affiche de Sniper (1280x546) ou vignette 16:10 en affiche d\'AITHAN, signalées', () => {
    assert.match(ecartAffiche(fauxWebp(1280, 546), lire('assets/video/sniper.mp4')), /autres proportions/);
    assert.match(ecartAffiche(fauxWebp(1152, 720), lire('assets/video/aithan.mp4')), /autres proportions/);
    assert.match(ecartAffiche(fauxWebp(640, 360), lire('assets/video/aithan.mp4'), { memeTaille: true }), /autre taille/);
    assert.equal(ecartAffiche(fauxWebp(1000, 890), lire('assets/video/battle-of-roles.mp4')), null);
});

test('chaque démo : affiche aux proportions de sa vidéo, à sa taille pour Sniper et AITHAN', () => {
    const ecarts = [];
    for (const b of all(loadPage('mesprojets.html'), n => hasClass(n, 'play-demo'))) {
        const video = b.attrs['data-video'], affiche = b.attrs['data-poster'];
        const e = affiche ? ecartAffiche(lire(affiche), lire(video), { memeTaille: video in NOUVELLES }) : 'pas d\'affiche';
        if (e) ecarts.push(`${video} : ${e}`);
    }
    assert.deepEqual(ecarts, []);
});

/* Spec 4.4 : démos en mp4 H.264. Une vidéo réencodée en HEVC (hvc1) à la
   même taille passerait tous les autres tests et ne se lirait pas dans
   Firefox. Codec lu dans le stsd de chaque piste : avc1 pour l'image,
   mp4a (AAC) pour le son d'AITHAN. */
const CODECS = { vide: 'avc1', soun: 'mp4a' };
export const ecartsCodecs = pistes => pistes
    .filter(p => CODECS[p.type] !== p.codec)
    .map(p => `piste ${p.type} en ${p.codec}, attendu ${CODECS[p.type] ?? 'aucune autre piste'}`);

test('chaque démo : image en H.264 (avc1), son en AAC (mp4a)', () => {
    const ecarts = [];
    for (const b of all(loadPage('mesprojets.html'), n => hasClass(n, 'play-demo'))) {
        const video = b.attrs['data-video'], pistes = mp4Codecs(lire(video));
        if (!pistes.some(p => p.type === 'vide')) ecarts.push(`${video} : aucune piste vidéo`);
        ecarts.push(...ecartsCodecs(pistes).map(e => `${video} : ${e}`));
    }
    assert.deepEqual(ecarts, []);
});

test('témoin : piste vidéo en HEVC (hvc1), son en Opus, signalés', () => {
    assert.deepEqual(ecartsCodecs([{ type: 'vide', codec: 'hvc1' }, { type: 'soun', codec: 'Opus' }]),
        ['piste vide en hvc1, attendu avc1', 'piste soun en Opus, attendu mp4a']);
    assert.deepEqual(ecartsCodecs(mp4Codecs(lire('assets/video/aithan.mp4'))), []);
});

/* Son : la démo d'AITHAN se lit avec le son (spec 4.4). Revue finale du
   lot 2 : le visiteur doit le savoir avant de cliquer, y compris au
   lecteur d'écran, qui lit l'aria-label du bouton et pas le titre de la
   lightbox. Le nom accessible finit par « , avec le son » si et seulement
   si la vidéo a une piste son. */
const AVEC_SON = ', avec le son';
export function ecartsSonAnnonce(boutons, pistesDe = v => mp4Pistes(lire(v))) {
    return boutons.flatMap(b => {
        const sonore = pistesDe(b.attrs['data-video']).includes('soun'), dit = (b.attrs['aria-label'] ?? '').endsWith(AVEC_SON);
        return sonore === dit ? [] : [`${b.attrs['data-video']} : ${sonore ? 'son non annoncé' : 'son annoncé sans piste son'} (« ${b.attrs['aria-label']} »)`];
    });
}

test('boutons de démo : « avec le son » dans le nom accessible si et seulement si la vidéo a du son', () => {
    assert.deepEqual(ecartsSonAnnonce(all(loadPage('mesprojets.html'), n => hasClass(n, 'play-demo'))), []);
});

test('témoin : son d\'AITHAN non annoncé, son annoncé sur une démo muette, signalés', () => {
    const bouton = (video, label) => ({ attrs: { 'data-video': video, 'aria-label': label } });
    assert.deepEqual(ecartsSonAnnonce([bouton('assets/video/aithan.mp4', 'Voir la démo vidéo d\'AITHAN')]),
        ['assets/video/aithan.mp4 : son non annoncé (« Voir la démo vidéo d\'AITHAN »)']);
    assert.deepEqual(ecartsSonAnnonce([bouton('assets/video/sniper.mp4', 'Voir la démo vidéo de Sniper, avec le son')]),
        ['assets/video/sniper.mp4 : son annoncé sans piste son (« Voir la démo vidéo de Sniper, avec le son »)']);
});

/* ─── Sous-titres de la démo d'AITHAN ──────────────────────
   Revue finale du lot 2 : les sous-titres incrustés dans la vidéo font
   environ 5 px de haut à 375 px, et les commandes du lecteur les
   couvrent. Une piste WebVTT les reprend, que le visiteur peut afficher
   à la taille du lecteur ; elle passe, comme la vidéo, par le bouton de
   démo (data-captions). Six repères, les six textes incrustés au montage
   (lot 2, médias du 24/11), chacun sur le temps où il est à l'image :
   début et fin relevés image par image dans aithan.mp4 (changements de
   la bande des sous-titres à 4,667, 9,333, 13,000, 15,700 et 22,600 s ;
   fin de la vidéo à 27,0 s). */
const TEXTES_AITHAN = [
    'Salut AITHAN, tu pourrais me rappeler mon plat préféré, s\'il te plaît ?',
    'Cherche dans sa mémoire (outil recall_memory) · accéléré ×2',
    'Selon nos conversations précédentes, votre plat préféré est les sushis.',
    'AITHAN, tu pourrais me décrire ce qu\'il y a sur ce CV, s\'il te plaît ?',
    'Lit le CV (outil read_document) · accéléré ×2',
    'Vous êtes un développeur full stack avec une expérience en développement web et mobile.'
];

// Temps WebVTT : (hh:)mm:ss.ttt, en secondes ; null si la forme est fausse.
const temps = s => {
    const m = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/.exec(s);
    return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000 : null;
};
/** Repères d'un fichier WebVTT : [{ debut, fin, texte }] (balises retirées) ; lève si le fichier n'est pas du WebVTT valide. */
export function lireWebVTT(src) {
    const blocs = src.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/);
    if (!/^WEBVTT(?:[ \t].*)?$/.test(blocs[0].split('\n')[0])) throw new Error('en-tête WEBVTT absent');
    return blocs.slice(1).filter(b => b.trim() && !/^(NOTE|STYLE|REGION)\b/.test(b)).map(b => {
        const lignes = b.split('\n');
        const i = lignes.findIndex(l => l.includes('-->'));
        if (i < 0 || i > 1) throw new Error(`bloc sans ligne de temps : ${lignes[0]}`);
        const [de, a] = lignes[i].split(/\s+-->\s+/), debut = temps(de), fin = temps(a?.split(/\s+/)[0] ?? '');
        if (debut === null || fin === null) throw new Error(`temps illisible : ${lignes[i]}`);
        if (!(fin > debut)) throw new Error(`repère vide ou à l'envers : ${lignes[i]}`);
        const texte = lignes.slice(i + 1).join(' ').replace(/<[^>]*>/g, '').trim();
        if (!texte) throw new Error(`repère sans texte : ${lignes[i]}`);
        return { debut, fin, texte };
    });
}

export function ecartsSousTitres(src, duree, textes = TEXTES_AITHAN) {
    let reperes;
    try { reperes = lireWebVTT(src); } catch (e) { return [`WebVTT invalide : ${e.message}`]; }
    const out = [];
    if (reperes.length !== textes.length) out.push(`${reperes.length} repères, attendu ${textes.length}`);
    reperes.forEach((r, i) => {
        if (r.texte !== textes[i]) out.push(`repère ${i + 1} : « ${r.texte} »`);
        if (i > 0 && r.debut < reperes[i - 1].fin) out.push(`repère ${i + 1} : commence avant la fin du précédent`);
        if (r.fin > duree + 1e-6) out.push(`repère ${i + 1} : finit à ${r.fin} s, après la vidéo (${duree} s)`);
    });
    return out;
}

test('AITHAN : piste de sous-titres WebVTT branchée sur le bouton, six repères dans les 27 s de la vidéo', () => {
    const [b] = all(loadPage('mesprojets.html'), n => hasClass(n, 'play-demo') && n.attrs['data-video'] === 'assets/video/aithan.mp4');
    assert.equal(b?.attrs['data-captions'], 'assets/video/aithan.vtt');
    assert.deepEqual(ecartsSousTitres(lire('assets/video/aithan.vtt').toString('utf8'), mp4Duree(lire('assets/video/aithan.mp4'))), []);
});

test('seules les démos parlées ont des sous-titres (Sniper et Battle of Roles sont muettes)', () => {
    const avec = all(loadPage('mesprojets.html'), n => hasClass(n, 'play-demo') && 'data-captions' in n.attrs).map(n => n.attrs['data-video']);
    assert.deepEqual(avec, ['assets/video/aithan.mp4']);
});

const VTT_JUSTE = `WEBVTT\n\n${TEXTES_AITHAN.map((t, i) => `${i + 1}\n00:00:0${i}.000 --> 00:00:0${i}.900\n<v X>${t}`).join('\n\n')}\n`;
const TEMOINS_VTT = [
    ['sans en-tête', s => s.replace('WEBVTT\n', ''), 'WebVTT invalide : en-tête WEBVTT absent'],
    ['temps à la virgule (SRT)', s => s.replace('00:00:02.000', '00:00:02,000'), 'WebVTT invalide : temps illisible'],
    ['un repère en moins', s => s.split('\n\n').slice(0, -1).join('\n\n'), '5 repères, attendu 6'],
    ['repères qui se chevauchent', s => s.replace('00:00:01.900', '00:00:02.500'), 'repère 3 : commence avant la fin du précédent'],
    ['dernier repère après la fin de la vidéo', s => s.replace('00:00:05.900', '00:00:27.100'), 'repère 6 : finit à 27.1 s, après la vidéo (27 s)'],
    ['texte changé', s => s.replace('les sushis', 'la pizza'), 'repère 3 : « Selon nos conversations précédentes, votre plat préféré est la pizza. »']
];
test('contre-témoin : une piste juste, en fins de ligne CRLF et avec BOM, acceptée', () => {
    assert.deepEqual(ecartsSousTitres(VTT_JUSTE, 27), []);
    assert.deepEqual(ecartsSousTitres(`﻿${VTT_JUSTE.replace(/\n/g, '\r\n')}`, 27), []);
});
for (const [nom, defaut, attendu] of TEMOINS_VTT) {
    test(`témoin des sous-titres : ${nom}, signalé`, () => {
        const vtt = defaut(VTT_JUSTE);
        assert.notEqual(vtt, VTT_JUSTE, 'le défaut doit modifier la piste');
        const ecarts = ecartsSousTitres(vtt, 27);
        assert.ok(ecarts.some(e => e.startsWith(attendu)), `attendu « ${attendu} », signalé : ${JSON.stringify(ecarts)}`);
    });
}
