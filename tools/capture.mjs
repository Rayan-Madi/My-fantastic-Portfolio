// Captures de page entière avec Edge sans interface, piloté par le protocole
// DevTools : vraie émulation mobile sous 768 px, WebGL logiciel pour que
// la galaxie apparaisse. Aucune dépendance.
//
// À chaque largeur, la page entière est prise écran par écran, à la vraie
// taille de la fenêtre (375 x 812 en téléphone, 900 px de haut au-delà),
// comme le visiteur la voit en défilant : <fichier>-1.png, <fichier>-2.png, …
// (accueil-375-1.png, accueil-1440-1.png). Une image d'un seul tenant
// trahirait le rendu : rendue hors fenêtre (captureBeyondViewport), elle ne
// peint le fond fixe du site (halos et grain, body::before et ::after) que
// sur le premier écran, avec une couture nette en dessous ; prise en
// agrandissant la fenêtre, elle étirerait ce fond et les blocs en 100vh ; et
// la galaxie, sous le premier écran à 375 px et dont scene.js arrête la
// boucle hors écran, sortirait vide. Chaque écran est donc pris après un
// défilement jusqu'à lui et 900 ms pour que la scène se dessine.
// La barre de navigation, collée en haut, cache le haut de chaque écran à
// partir du deuxième : l'outil mesure cette bande dans la page et avance d'un
// écran moins sa hauteur et moins OVERLAP, pour que ce qu'elle cache soit vu
// en bas de l'écran précédent et qu'une ligne de texte coupée en bas d'un
// écran soit entière en haut du suivant. Le dernier écran est ramené au bas
// de la page.
//
//   node tools/capture.mjs <url> <fichier.png> <largeur>
//   node tools/capture.mjs --serie <url-de-base> <dossier>
import { execFile, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const EDGE = process.env.EDGE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PAGES = [['accueil', ''], ['projets', 'mesprojets'], ['contact', 'contact']];
const WIDTHS = [375, 768, 1024, 1440];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = promisify(execFile);
// Recouvrement entre deux écrans, en px CSS, en plus de la bande
// cachée par la barre : deux lignes de texte courant.
const OVERLAP = 48;

// Fait défiler toute la page pour déclencher les apparitions au scroll,
// revient en haut, puis rend la mesure de débordement horizontal.
const SCROLL_THROUGH = `(async () => {
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y < h; y += innerHeight / 2) {
        scrollTo({ top: y, behavior: 'instant' });
        await new Promise(r => setTimeout(r, 150));
    }
    scrollTo({ top: 0, behavior: 'instant' });
    await new Promise(r => setTimeout(r, 900));
    const el = document.documentElement;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
})()`;

// Hauteur de la bande que les éléments fixes ou collants cachent en haut de
// l'écran (la barre de navigation) : le bas le plus bas de ceux qui touchent
// le haut de l'écran. Un élément qui descend sous la moitié de l'écran est un
// fond ou un calque plein écran, pas une barre : il ne compte pas.
const TOP_BAND = `(() => {
    let band = 0;
    for (const el of document.querySelectorAll('body *')) {
        const p = getComputedStyle(el).position;
        if (p !== 'fixed' && p !== 'sticky') continue;
        const r = el.getBoundingClientRect();
        if (r.top <= 1 && r.bottom <= innerHeight / 2) band = Math.max(band, r.bottom);
    }
    return Math.ceil(band);
})()`;

function connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    const pending = new Map(), waits = [];
    let id = 0;
    ws.onmessage = ev => {
        const m = JSON.parse(ev.data);
        if (m.id) {
            const p = pending.get(m.id);
            pending.delete(m.id);
            if (m.error) p.rej(new Error(m.error.message)); else p.res(m.result);
        } else {
            waits.filter(w => w.method === m.method).forEach(w => w.res(m.params));
        }
    };
    return {
        ready: new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; }),
        send: (method, params = {}) => new Promise((res, rej) => {
            const i = ++id;
            pending.set(i, { res, rej });
            ws.send(JSON.stringify({ id: i, method, params }));
        }),
        once: method => new Promise(res => waits.push({ method, res }))
    };
}

/** Pid des processus dont la ligne de commande contient `chemin`. */
export async function processusDe(chemin) {
    // Un chemin vide est dans toutes les lignes : close() attendrait puis
    // arrêterait tous les processus du poste.
    if (!chemin) throw new Error('processusDe : chemin vide');
    if (process.platform !== 'win32') {
        const { stdout } = await run('ps', ['-A', '-o', 'pid=', '-o', 'args=']);
        return stdout.split('\n').filter(l => l.includes(chemin)).map(l => Number(l.trim().split(/\s+/)[0]));
    }
    // Le chemin passe par l'environnement : écrit sur la ligne de commande de
    // PowerShell, il le ferait se trouver lui-même, et la console abîmerait
    // un chemin accentué.
    const { stdout } = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        'Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:CAPTURE_CHEMIN) } | ForEach-Object { $_.ProcessId }'],
        { env: { ...process.env, CAPTURE_CHEMIN: chemin }, windowsHide: true });
    return stdout.split(/\s+/).filter(Boolean).map(Number);
}

// En vie ? process.kill(pid, 0) n'envoie rien : ESRCH si le processus est sorti.
const vivant = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

/* Attend la sortie de tous les processus qui nomment `chemin` sur leur ligne
   de commande, en relisant la liste tant qu'elle n'est pas vide (un enfant a
   pu naître entre-temps) ; arrête ceux qui vivent encore au bout d'`attente`. */
async function attendreSortie(chemin, attente) {
    const limite = Date.now() + attente;
    for (let pids = await processusDe(chemin); pids.length; pids = await processusDe(chemin)) {
        while (pids.some(vivant) && Date.now() < limite) await sleep(50);
        if (Date.now() < limite) continue;
        for (const pid of pids.filter(vivant)) {
            try { process.kill(pid); } catch { /* sorti entre-temps */ }
        }
        const fin = Date.now() + 5000;
        while (pids.some(vivant) && Date.now() < fin) await sleep(50);
        return;
    }
}

export async function launch() {
    const port = 9300 + Math.floor(Math.random() * 600);
    const profile = mkdtempSync(join(tmpdir(), 'capture-'));
    const proc = spawn(EDGE, [
        '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
        '--no-first-run', '--hide-scrollbars', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        'about:blank'
    ], { stdio: 'ignore' });
    const exited = new Promise(res => proc.once('exit', res));
    const json = async path => {
        for (let i = 0; i < 100; i++) {
            try {
                const r = await fetch(`http://127.0.0.1:${port}${path}`);
                if (r.ok) return r.json();
            } catch { /* Edge démarre encore */ }
            await sleep(100);
        }
        throw new Error('Edge ne répond pas');
    };
    const browser = connect((await json('/json/version')).webSocketDebuggerUrl);
    const page = connect((await json('/json/list')).find(t => t.type === 'page').webSocketDebuggerUrl);
    await Promise.all([browser.ready, page.ready]);
    await page.send('Page.enable');
    return {
        page,
        // `attente` : ce qu'Edge a pour sortir avant d'être arrêté (tests).
        async close({ attente = 10000 } = {}) {
            await browser.send('Browser.close').catch(() => {});
            // Browser.close répond tout de suite, mais Edge écrit encore dans
            // son profil jusqu'à sa sortie, 600 à 700 ms plus tard (mesuré le
            // 09/10) : la suppression attend cette sortie. Tué s'il traîne.
            const timer = setTimeout(() => proc.kill(), attente);
            await exited;
            clearTimeout(timer);
            // Ses enfants peuvent lui survivre : sous charge, le
            // crashpad-handler, dont la base est dans le profil, vivait encore
            // après la sortie de l'outil (revue de la tâche 2, lot 2). Tous
            // nomment le profil sur leur ligne de commande : ils sont attendus.
            await attendreSortie(profile, attente);
            rmSync(profile, { recursive: true, force: true });
        }
    };
}

// `wait` remplace les pauses (tests). Rend la liste des fichiers écrits.
export async function capture(page, url, out, width, { wait = sleep } = {}) {
    const mobile = width < 768;
    await page.send('Emulation.setDeviceMetricsOverride',
        { width, height: mobile ? 812 : 900, deviceScaleFactor: mobile ? 2 : 1, mobile });
    await page.send('Emulation.setTouchEmulationEnabled', mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
    const loaded = page.once('Page.loadEventFired');
    await page.send('Page.navigate', { url });
    await loaded;
    await wait(2000);
    const { result } = await page.send('Runtime.evaluate', { expression: SCROLL_THROUGH, awaitPromise: true, returnByValue: true });
    const m = result.value;
    const files = [];
    const stem = out.replace(/\.png$/i, '');
    const evaluate = async expression =>
        (await page.send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
    // Défile jusqu'à `top` ; rend la position réelle (le navigateur la ramène
    // au bas de la page), la hauteur de l'écran et celle de la page.
    const scroll = top => evaluate(`(scrollTo({ top: ${top}, behavior: 'instant' }),
        { y: scrollY, vh: innerHeight, h: document.documentElement.scrollHeight })`);
    let at = await scroll(0);
    for (let k = 1; ; k++) {
        await wait(900);
        const shot = await page.send('Page.captureScreenshot', { format: 'png' });
        files.push(`${stem}-${k}.png`);
        writeFileSync(files.at(-1), Buffer.from(shot.data, 'base64'));
        if (at.y + at.vh >= at.h) break;   // cet écran montre le bas de la page
        // Écran suivant : un écran plus bas, moins la bande que la barre
        // collée y cache (mesurée une fois à cette position), moins OVERLAP.
        await scroll(at.y + at.vh);
        const band = await evaluate(TOP_BAND);
        const next = await scroll(at.y + at.vh - band - OVERLAP);
        if (next.y <= at.y) throw new Error(`${out} : le défilement n'avance plus à ${at.y} px`);
        at = next;
    }
    console.log(`${files.join(', ')}  ${m.scrollWidth > m.clientWidth ? `DÉBORDEMENT HORIZONTAL (${m.scrollWidth} > ${m.clientWidth})` : 'ok'}`);
    return files;
}

async function main(args) {
    const edge = await launch();
    try {
        if (args[0] === '--serie') {
            const [, base, dir] = args;
            mkdirSync(dir, { recursive: true });
            for (const [name, path] of PAGES) {
                for (const width of WIDTHS) await capture(edge.page, new URL(path, base).href, join(dir, `${name}-${width}.png`), width);
            }
        } else {
            const [url, out, width = '1440'] = args;
            await capture(edge.page, url, out, Number(width));
        }
    } finally {
        await edge.close();
    }
}

// Lancé en ligne de commande seulement : un test peut importer capture().
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
