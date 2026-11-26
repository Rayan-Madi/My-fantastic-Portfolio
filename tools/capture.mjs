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
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
    let id = 0, fermee = null;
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
    // Edge mort : plus rien ne répondra. Sans ce rejet, un appel ou une
    // attente d'événement en cours attendrait sans fin, et les suivants aussi
    // (send sur une connexion fermée ne lève rien). Revue de la tâche 1, 24/11.
    ws.onclose = () => {
        fermee = new Error('Edge ne répond plus : connexion DevTools fermée');
        for (const p of pending.values()) p.rej(fermee);
        pending.clear();
        for (const w of waits.splice(0)) w.rej(fermee);
    };
    return {
        ready: new Promise((res, rej) => {
            ws.onopen = res;
            // Une Error, pas l'ErrorEvent du WebSocket : l'outil qui la reçoit
            // n'afficherait que « [object ErrorEvent] » (revue de la tâche 1, 25/11).
            ws.onerror = ev => rej(new Error(`connexion DevTools impossible (${wsUrl})${ev?.message ? ` : ${ev.message}` : ''}`));
        }),
        send: (method, params = {}) => new Promise((res, rej) => {
            if (fermee) return rej(fermee);
            const i = ++id;
            pending.set(i, { res, rej });
            ws.send(JSON.stringify({ id: i, method, params }));
        }),
        once: method => {
            const attente = new Promise((res, rej) => fermee ? rej(fermee) : waits.push({ method, res, rej }));
            // Rejet marqué comme traité : un appelant qui n'attend plus
            // l'événement (sa commande a échoué avant) ne fait pas tomber le
            // processus ; celui qui l'attend reçoit quand même l'erreur.
            attente.catch(() => {});
            return attente;
        }
    };
}

/** Pid des processus dont la ligne de commande contient `chemin`. Le
    listage a `delai` ms pour répondre : un WMI figé faisait pendre close()
    sans fin (revue finale du lot 2). Passé ce délai, il est arrêté et
    processusDe échoue en le disant. */
export async function processusDe(chemin, { delai = 10000 } = {}) {
    // Un chemin vide est dans toutes les lignes : close() attendrait puis
    // arrêterait tous les processus du poste.
    if (!chemin) throw new Error('processusDe : chemin vide');
    const lister = async (commande, args, options = {}) => {
        try {
            return (await run(commande, args, { ...options, timeout: delai, killSignal: 'SIGKILL' })).stdout;
        } catch (e) {
            if (e.killed) throw new Error(`processusDe : listage des processus sans réponse après ${delai} ms (${commande} arrêté)`);
            throw e;
        }
    };
    if (process.platform !== 'win32') {
        const stdout = await lister('ps', ['-A', '-o', 'pid=', '-o', 'args=']);
        return stdout.split('\n').filter(l => l.includes(chemin)).map(l => Number(l.trim().split(/\s+/)[0]));
    }
    // Le chemin passe par l'environnement : écrit sur la ligne de commande de
    // PowerShell, il le ferait se trouver lui-même, et la console abîmerait
    // un chemin accentué.
    const stdout = await lister('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        'Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:CAPTURE_CHEMIN) } | ForEach-Object { $_.ProcessId }'],
        { env: { ...process.env, CAPTURE_CHEMIN: chemin }, windowsHide: true });
    return stdout.split(/\s+/).filter(Boolean).map(Number);
}

/* Attend la sortie de tous les processus qui nomment `chemin` sur leur ligne
   de commande, d'après une liste relue à chaque tour (un enfant a pu naître
   entre-temps) ; au bout d'`attente`, arrête ceux de la dernière liste.
   Jamais sur une liste ancienne : Windows redonne vite le pid d'un processus
   sorti, et process.kill(pid, 0) dit seulement qu'un processus porte ce pid.
   Un enfant d'Edge sorti dont le pid passait à un processus sans rapport
   faisait attendre close() jusqu'au bout, puis ce processus était arrêté à
   sa place (revue de la tâche 1, 25/11). Reste l'intervalle entre la lecture
   de la liste et l'arrêt (moins d'une seconde, contre `attente` avant).
   `lister` remplace processusDe (tests). */
export async function attendreSortie(chemin, attente, { lister = processusDe } = {}) {
    const limite = Date.now() + attente;
    let pids = await lister(chemin);
    while (pids.length && Date.now() < limite) {
        await sleep(50);
        pids = await lister(chemin);
    }
    for (const pid of pids) {
        try { process.kill(pid); } catch { /* sorti entre-temps */ }
    }
    const fin = Date.now() + 5000;
    while (pids.length && Date.now() < fin) {
        await sleep(50);
        pids = await lister(chemin);
    }
}

export async function launch() {
    const profile = mkdtempSync(join(tmpdir(), 'capture-'));
    // Attend la sortie de tout ce qui nomme le profil, puis le supprime.
    const effacer = async attente => {
        // Ses enfants peuvent survivre à Edge : sous charge, le
        // crashpad-handler, dont la base est dans le profil, vivait encore
        // après la sortie de l'outil (revue de la tâche 2, lot 2). Tous
        // nomment le profil sur leur ligne de commande : ils sont attendus.
        await attendreSortie(profile, attente);
        // Edge tué, un fichier du profil peut rester verrouillé un
        // instant alors qu'aucun de ses processus ne vit plus (relevé le
        // 24/11 : EBUSY 1 fois sur 36 sous charge, supprimable 500 ms
        // après ; fin de processus ou analyse antivirus). Plus rien
        // n'écrit dans le profil : réessayer suffit (5,5 s au plus).
        rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    };
    // Raison de l'arrêt d'Edge (sortie, ou lancement impossible comme un
    // EDGE introuvable) : chaque attente du lancement la relit et échoue
    // tout de suite au lieu d'interroger un Edge qui n'est plus là.
    let arret = null;
    let proc = null;
    try {
        // Edge écrit aussi dans TEMP, hors de son profil, à chaque lancement :
        // extensions intégrées en .tmp de 162 Ko, scoped_dir*, Importer_0_4,
        // cv_debug.log (relevé le 24/11, revue de la tâche 1). Son TEMP est donc
        // un dossier du profil, supprimé avec lui. Les deux --disable-* coupent
        // la mise à jour des composants (la revue a relevé des tâches BITS
        // « Edge Component Updater » aux heures de ses lancements) et une partie
        // du réseau de fond : sans eux, des connexions HTTP en clair à chaque
        // lancement, aucune avec (sonde du 24/11, 2 lancements sur 2 chaque fois).
        const temp = join(profile, 'tmp');
        mkdirSync(temp);
        // Port 0 : Edge prend un port libre et l'écrit, avec le chemin de son
        // point DevTools, dans <profil>/DevToolsActivePort. Avant, launch()
        // tirait un port entre 9300 et 9899 sans vérifier à qui il était :
        // tenu par l'Edge d'une autre session (il y en avait un sur 9813),
        // l'outil travaillait dans ce navigateur et close() le fermait (revue
        // de la tâche 1, 25/11). Lu dans ce profil, le port est à cet Edge.
        proc = spawn(EDGE, [
            '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
            '--no-first-run', '--hide-scrollbars', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
            '--disable-component-update', '--disable-background-networking',
            'about:blank'
        ], { stdio: 'ignore', env: { ...process.env, TEMP: temp, TMP: temp } });
        proc.on('error', e => { arret ??= e; });
        proc.once('exit', (code, signal) => { arret ??= new Error(`Edge s'est arrêté avant d'ouvrir DevTools (code ${code ?? signal})`); });
        const exited = new Promise(res => proc.once('exit', res));
        // Relit `lire()` jusqu'à une valeur, 20 s au plus.
        const attendre = async (quoi, lire) => {
            const limite = Date.now() + 20000;
            for (;;) {
                if (arret) throw arret;
                try {
                    const v = await lire();
                    if (v) return v;
                } catch { /* Edge démarre encore */ }
                if (Date.now() > limite) throw new Error(`Edge ne répond pas : ${quoi} absent après 20 s`);
                await sleep(50);
            }
        };
        // Le port sur la première ligne, le chemin du navigateur sur la
        // seconde. Les deux sont exigés entiers : un fichier lu en cours
        // d'écriture est relu.
        const actif = await attendre('DevToolsActivePort', () => {
            const [port, chemin = ''] = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n').map(s => s.trim());
            return /^\d+$/.test(port) && /^\/devtools\/browser\/[\da-f-]{36}$/.test(chemin) && { hote: `127.0.0.1:${port}`, chemin };
        });
        const cible = await attendre('la page', async () => {
            const r = await fetch(`http://${actif.hote}/json/list`, { signal: AbortSignal.timeout(5000) });
            return (await r.json()).find(t => t.type === 'page' && t.webSocketDebuggerUrl?.startsWith(`ws://${actif.hote}/`));
        });
        const browser = connect(`ws://${actif.hote}${actif.chemin}`);
        const page = connect(cible.webSocketDebuggerUrl);
        await Promise.all([browser.ready, page.ready]);
        await page.send('Page.enable');
        return {
            page,
            // `attente` : ce qu'Edge a pour sortir avant d'être arrêté (tests).
            async close({ attente = 10000 } = {}) {
                // Edge écrit encore dans son profil jusqu'à sa sortie, 600 à
                // 700 ms après la réponse à Browser.close (mesuré le 09/10) : la
                // suppression attend cette sortie, pas la réponse. Tué s'il
                // traîne. Le garde-fou est armé d'abord : un Edge mort ou figé ne
                // répond jamais à Browser.close (revue de la tâche 1, 24/11).
                // Ce que les tests vérifient vraiment, c'est effacer() :
                // attendreSortie y attend tout processus qui nomme le profil,
                // Edge principal compris, et l'arrête au bout de l'attente.
                // L'attente de `exited` ci-dessous en est un cas particulier,
                // gardé comme documentation (revue finale du lot 2 : la
                // retirer ne fait tomber aucun test).
                const timer = setTimeout(() => proc.kill(), attente);
                browser.send('Browser.close').catch(() => {});
                await exited;
                clearTimeout(timer);
                await effacer(attente);
            }
        };
    } catch (e) {
        // Lancement raté à n'importe quelle étape : Edge arrêté, profil
        // supprimé, puis l'erreur (avant, Edge restait en vie et le profil
        // sur le disque, revue de la tâche 1, 25/11). Un nettoyage qui
        // échoue à son tour ne remplace pas l'erreur du lancement : la
        // sienne part sur stderr (revue finale du lot 2).
        proc?.kill();
        try {
            await effacer(10000);
        } catch (n) {
            console.error(`(erreur secondaire, au nettoyage du lancement raté : ${n?.message ?? n})`);
        }
        throw e;
    }
}

/* Joue `fn(edge)`, puis ferme Edge dans tous les cas. Relevé le 09/10 : avec
   `finally { await edge.close(); }`, une erreur de close() (un EBUSY sur le
   profil) remplaçait celle de l'outil (« rectangle 1200x630 pas en 16:10 »).
   La première erreur reste celle rendue : celle de close() part alors sur
   stderr, en secondaire, et n'est relancée que si `fn` a réussi. */
export async function puisFermer(edge, fn) {
    let echec = false;
    try {
        return await fn(edge);
    } catch (e) {
        echec = true;
        throw e;
    } finally {
        try {
            await edge.close();
        } catch (e) {
            if (!echec) throw e;
            console.error(`(erreur secondaire, à la fermeture d'Edge : ${e?.message ?? e})`);
        }
    }
}

/** Valeur d'une expression évaluée dans la page (promesse attendue) ;
    une exception levée dans la page devient une erreur ici. */
export async function evaluer(page, expression) {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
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

// `lancer` remplace launch (tests).
export async function main(args, { lancer = launch } = {}) {
    await puisFermer(await lancer(), async edge => {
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
    });
}

// Lancé en ligne de commande seulement : un test peut importer capture().
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
