import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT, loadPage, all, hasClass } from './helpers/html.mjs';
import { mp4Size, mp4Pistes, mp4Duree } from './helpers/mp4.mjs';
import { webpSize } from './helpers/webp.mjs';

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
    assert.equal(boutons['assets/video/sniper.mp4']['data-title'], 'Sniper, plans filmés dans le moteur du jeu');
    assert.equal(boutons['assets/video/aithan.mp4']['data-title'], 'AITHAN, deux questions et ses réponses (avec le son)');
});

/* Affiche : les proportions de sa vidéo. Le lecteur est en preload="none" :
   avant les métadonnées, c'est l'affiche qui lui donne sa taille, et une
   autre proportion le ferait sauter au lancement de la lecture. Les
   nouvelles démos (spec 4.4, 720p) ont une affiche à la taille même de la
   vidéo, 1280x720. Battle of Roles garde son affiche d'avant (1000x890
   pour 999x890). */
export function ecartAffiche(affiche, video, { memeTaille = false } = {}) {
    const a = webpSize(affiche), v = mp4Size(video);
    const dit = `affiche ${a.width}x${a.height}, vidéo ${Math.round(v.width)}x${Math.round(v.height)}`;
    if (Math.abs(a.width / a.height / (v.width / v.height) - 1) > 0.01) return `${dit} : autres proportions`;
    if (memeTaille && (a.width !== v.width || a.height !== v.height)) return `${dit} : autre taille`;
    return null;
}

// En-tête WebP étendu (VP8X) de la taille voulue : assez pour webpSize.
const fauxWebp = (w, h) => {
    const b = Buffer.alloc(30);
    b.write('RIFF', 0); b.write('WEBP', 8); b.write('VP8X', 12);
    b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3);
    return b;
};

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
