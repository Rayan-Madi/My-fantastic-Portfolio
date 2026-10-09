import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rect16x10, tailleSortie, parseRect, MAX_OCTETS } from '../tools/vignette.mjs';
import { webpSize } from './helpers/webp.mjs';

const EDGE = process.env.EDGE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('rectangle 16:10 centré : le plus grand possible dans l\'image', () => {
    assert.deepEqual(rect16x10(1920, 1080), { x: 96, y: 0, l: 1728, h: 1080 });
    assert.deepEqual(rect16x10(1088, 680), { x: 0, y: 0, l: 1088, h: 680 });
    const r = rect16x10(1900, 941);
    assert.equal(r.l, 1505);
    assert.ok(Math.abs(r.l / r.h - 1.6) <= 0.01);
    assert.ok(r.x + r.l <= 1900 && r.y + r.h <= 941);
});

test('rectangle imposé : vérifié dans l\'image et en 16:10', () => {
    assert.deepEqual(rect16x10(1440, 900, { x: 80, y: 50, l: 1280, h: 800 }), { x: 80, y: 50, l: 1280, h: 800 });
    assert.throws(() => rect16x10(1440, 900, { x: 200, y: 0, l: 1280, h: 800 }), /hors de l'image/);
    assert.throws(() => rect16x10(1440, 900, { x: 0, y: 0, l: 1000, h: 800 }), /pas en 16:10/);
});

test('taille de sortie : jamais agrandie, 16:10 exact, plafonnée', () => {
    assert.deepEqual(tailleSortie(1728), { largeur: 1280, hauteur: 800 });
    assert.deepEqual(tailleSortie(1088), { largeur: 1088, hauteur: 680 });
    assert.deepEqual(tailleSortie(1086), { largeur: 1080, hauteur: 675 });
    assert.deepEqual(tailleSortie(2000, 960), { largeur: 960, hauteur: 600 });
});

test('--rect lu en entiers positifs, sinon erreur claire', () => {
    assert.deepEqual(parseRect('406,78,1088,680'), { x: 406, y: 78, l: 1088, h: 680 });
    assert.throws(() => parseRect('406,78,1088'), /x,y,l,h/);
    assert.throws(() => parseRect('a,0,10,10'), /x,y,l,h/);
});

test('encodage réel par Edge : WebP 16:10 de 150 Ko au plus', { skip: !existsSync(EDGE) && 'Edge absent' }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'vignette-'));
    try {
        const out = join(dir, 'banniere.webp');
        const r = spawnSync(process.execPath, ['tools/vignette.mjs', 'assets/img/og-banner.png', out], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
        assert.equal(r.status, 0, r.stderr);
        const buf = readFileSync(out);
        assert.deepEqual(webpSize(buf), { width: 1008, height: 630 });
        assert.ok(buf.length <= MAX_OCTETS, `${buf.length} octets`);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

/* Relevé le 09/10 : un rectangle refusé ferme Edge juste après son démarrage.
   Edge garde alors son profil verrouillé 600 à 650 ms après Browser.close,
   close() n'attendait que 500 ms avant de le supprimer, et l'EBUSY de cette
   suppression remplaçait l'erreur de l'outil (4 lancements sur 6, mesuré).
   Trois lancements à la suite : la course ne se perd pas à tous les coups. */
test('rectangle refusé : l\'erreur de l\'outil arrive telle quelle, profil d\'Edge supprimé', { skip: !existsSync(EDGE) && 'Edge absent' }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'vignette-'));
    try {
        for (let k = 1; k <= 3; k++) {
            const r = spawnSync(process.execPath, ['tools/vignette.mjs', 'assets/img/og-banner.png', join(dir, 'x.webp'), '--rect', '0,0,1200,630'], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
            assert.equal(r.status, 1, `lancement ${k} : ${r.stderr}`);
            assert.match(r.stderr, /rectangle 1200x630 pas en 16:10/, `lancement ${k}`);
        }
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
