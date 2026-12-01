// Bannière de partage (og:image des trois pages, aperçu du README) :
// 1200 x 630, aux couleurs de :root dans base.css et dans les polices du
// site, rendue par Edge sans interface. Aucune dépendance.
//
//   node tools/banniere.mjs [cible.png]        par défaut assets/img/og-banner.png
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { evaluer, launch, lancerPuisFermer } from './capture.mjs';

export const LARGEUR = 1200, HAUTEUR = 630;
const CIBLE = 'assets/img/og-banner.png';
const BASE_CSS = new URL('../assets/css/base.css', import.meta.url);
const POLICE = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&display=swap';
const USAGE = 'usage : node tools/banniere.mjs [cible.png]';
const UTILES = ['--bg', '--text', '--muted', '--dim', '--accent', '--orange', '--mono', '--display'];

/** Propriétés personnalisées du premier bloc :root d'une feuille (commentaires retirés). */
export function jetons(css) {
    const racine = /:root\s*\{([^}]*)\}/.exec(css.replace(/\/\*[\s\S]*?\*\//g, ''));
    if (!racine) throw new Error('bloc :root introuvable');
    return Object.fromEntries([...racine[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(m => [m[1], m[2].trim().replace(/\s+/g, ' ')]));
}

/** Page HTML de la bannière : textes du premier écran, couleurs et polices du site. */
export function gabarit(j) {
    for (const k of UTILES) if (!j[k]) throw new Error(`jeton ${k} absent de base.css`);
    return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<link rel="stylesheet" href="${POLICE}">
<style>
    * { box-sizing: border-box; }
    html, body { margin: 0; width: ${LARGEUR}px; height: ${HAUTEUR}px; overflow: hidden; }
    /* Un fond sombre éclairé d'une seule source, le halo rose du haut du site */
    body {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 64px 80px 56px;
        background: radial-gradient(ellipse 75% 70% at 50% -12%, rgba(244, 63, 110, .30) 0%, transparent 64%), ${j['--bg']};
        color: ${j['--text']};
        font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    }
    .logo { display: flex; align-items: center; gap: 14px; margin: 0; font: 700 26px/1 ${j['--display']}; letter-spacing: -.01em; }
    .logo::before { content: ""; width: 16px; height: 16px; border-radius: 3px; background: ${j['--accent']}; box-shadow: 0 0 0 5px rgba(244, 63, 110, .16); }
    .kicker { margin: 0 0 22px; font: 600 22px/1.4 ${j['--mono']}; letter-spacing: .08em; text-transform: uppercase; color: ${j['--muted']}; }
    h1 { margin: 0; font: 700 72px/1.05 ${j['--display']}; letter-spacing: -.035em; }
    h1 em { font-style: normal; color: ${j['--accent']}; }
    .etat { display: flex; align-items: center; gap: 14px; margin: 28px 0 0; font-size: 24px; color: ${j['--muted']}; }
    .etat::before { content: ""; width: 10px; height: 10px; border-radius: 50%; background: ${j['--orange']}; }
    .site { margin: 0; font: 500 20px/1 ${j['--mono']}; letter-spacing: .04em; color: ${j['--dim']}; }
</style>
</head>
<body>
    <p class="logo">RM</p>
    <main>
        <p class="kicker">Rayan Madi · Développeur full-stack</p>
        <h1>Je construis des applications <em>qui tiennent.</em></h1>
        <p class="etat">En alternance chez Maestro Media · Paris</p>
    </main>
    <p class="site">madirayanportfolio.netlify.app</p>
</body>
</html>
`;
}

// `lancer` remplace launch, `processus` remplace process (tests).
export async function main(args, { lancer = launch, processus = process } = {}) {
    const [cible = CIBLE, ...reste] = args;
    if (reste.length || !/\.png$/i.test(cible)) throw new Error(USAGE);
    const html = gabarit(jetons(readFileSync(BASE_CSS, 'utf8')));
    await lancerPuisFermer(lancer, async ({ page }) => {
        await page.send('Emulation.setDeviceMetricsOverride', { width: LARGEUR, height: HAUTEUR, deviceScaleFactor: 1, mobile: false });
        const charge = page.once('Page.loadEventFired');
        await page.send('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` });
        await charge;
        // Sans Space Grotesk, le titre retomberait sur la police système :
        // la bannière n'est pas écrite (police chargée depuis Google Fonts).
        const police = await evaluer(page, `document.fonts.load('700 72px "Space Grotesk"', 'Je construis').then(f => f.length > 0)`);
        if (!police) throw new Error('Space Grotesk non chargée (réseau ?) : bannière non écrite');
        const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: LARGEUR, height: HAUTEUR, scale: 1 } });
        const png = Buffer.from(data, 'base64');
        writeFileSync(cible, png);
        console.log(`${cible} : ${LARGEUR}x${HAUTEUR}, ${png.length} octets`);
    }, { processus });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
