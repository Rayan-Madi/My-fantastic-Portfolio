import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT, loadPage, all, hasClass } from './helpers/html.mjs';
import { mp4Size, mp4Pistes, mp4Duree } from './helpers/mp4.mjs';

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
