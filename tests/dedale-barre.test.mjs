import { test, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { servirSite, ouvrirEdge, ETAT, SANS_EDGE } from './helpers/dedale-banc.mjs';

// Fenêtre d'ordinateur de 720 px ou moins (la moitié d'un écran de 1280, 1366 ou 1440 px), avec sa barre de défilement
// classique de 15 px. La bulle de Dédale faisait calc(100vw - 16px) de large, et 100vw compte la barre : accrochée à
// 8 px du bord droit de la page, elle sortait de 7 px à gauche, sa bordure gauche hors de la fenêtre, au menu comme en
// visite (revue finale du lot 4). Les autres tests ne pouvaient pas le voir : leur Edge est lancé sans barres de
// défilement (--hide-scrollbars) et le banc émule un téléphone sous 768 px. Celui-ci garde ses barres.
let site, edge;
// Montés devant le premier test qui tourne, pas dans before (voir dedale-fichiers.test.mjs).
beforeEach(async () => { if (SANS_EDGE) return; site ??= await servirSite(); edge ??= await ouvrirEdge({ barres: true }); });
after(async () => { try { await edge?.fermer(); } finally { await site?.fermer(); } });
afterEach(async () => { if (edge) assert.deepEqual(await edge.erreursNeuves(), [], 'erreurs de la page'); });

// [largeur de la barre de défilement, bord gauche de la bulle, écart entre son bord droit et celui de la page], en px.
const BULLE = `(() => {
    const u = document.querySelector('.dedale-bulle').getBoundingClientRect(), l = document.documentElement.clientWidth;
    return [innerWidth - l, Math.round(u.left * 10) / 10, Math.round((l - u.right) * 10) / 10];
})()`;
async function ordinateur(largeur, hauteur) {
    await edge.page.send('Emulation.setDeviceMetricsOverride', { width: largeur, height: hauteur, deviceScaleFactor: 1, mobile: false });
    await edge.reduit(false);
    await edge.souris(1, 1);
    await edge.aller(site.base + 'index.html', { dedale: false });
    await edge.ev('localStorage.clear(), sessionStorage.clear()');
    await edge.aller(site.base + 'index.html');
}

for (const [largeur, hauteur] of [[683, 728], [700, 800], [720, 800]]) {
    test(`fenêtre d'ordinateur de ${largeur} × ${hauteur} px avec barre de défilement : la bulle tient dans la page, à 8 px de chaque bord, au menu comme en visite`, { skip: SANS_EDGE }, async () => {
        await ordinateur(largeur, hauteur);
        await edge.clic('.dedale-robot');
        assert.equal((await edge.ev(ETAT)).etat, 'menu');
        const menu = await edge.ev(BULLE);
        // Le contrôle n'est pas vide : la barre de défilement est là.
        assert.ok(menu[0] >= 10, `barre de défilement de ${menu[0]} px`);
        assert.deepEqual(menu.slice(1), [8, 8], `menu : bulle à ${menu[1]} px du bord gauche et ${menu[2]} px du bord droit de la page`);
        await edge.clic('.dedale-choix > *', 'Visite guidée (1 min)');
        await edge.attendre(`document.querySelector('.dedale').dataset.mode === 'bas' && !document.querySelector('.dedale-boite').getAnimations().length`, 'visite, Dédale rangé en bas');
        const visite = await edge.ev(BULLE);
        assert.deepEqual(visite.slice(1), [8, 8], `visite : bulle à ${visite[1]} px du bord gauche et ${visite[2]} px du bord droit de la page`);
        assert.ok(await edge.ev('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), 'défilement horizontal');
    });
}

// Au-dessus de 720 px, la bulle a sa largeur d'ordinateur (340 px) : la barre de défilement n'y change rien.
test('fenêtre d\'ordinateur de 1000 × 800 px avec barre de défilement : bulle de 340 px, dans la page', { skip: SANS_EDGE }, async () => {
    await ordinateur(1000, 800);
    await edge.clic('.dedale-robot');
    const [barre, gauche, droite, largeur] = await edge.ev(`[...${BULLE}, document.querySelector('.dedale-bulle').getBoundingClientRect().width]`);
    assert.ok(barre >= 10 && gauche >= 8 && droite >= 8, `barre ${barre} px, bulle à ${gauche} px du bord gauche et ${droite} px du bord droit`);
    assert.equal(largeur, 340);
});
