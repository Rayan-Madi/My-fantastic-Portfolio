// Serveur statique de développement : sert le site comme Netlify le
// servirait (adresses courtes, règles de _redirects, page 404), sans
// cache. Aucune dépendance.
//
//   node tools/serve.mjs                  http://127.0.0.1:4173/
//   node tools/serve.mjs --port=4174      autre port (la variable PORT marche aussi)
//   node tools/serve.mjs --lent=assets/vendor/    retarde ce dossier de 5 s
//   HOST=0.0.0.0 node tools/serve.mjs     ouvert au réseau local (téléphone)
//
// Pour --lent, écrire le préfixe sans barre initiale : Git Bash réécrit un
// argument qui commence par « / » en chemin Windows (C:/Program Files/Git/…).
// « /assets/vendor/ » reste accepté hors de Git Bash, ou avec MSYS_NO_PATHCONV=1.
//
// Ajouter ?nojs à une adresse sert la page sans aucun script. Les requêtes
// partielles (Range) sont servies, Safari iOS en a besoin pour lire un mp4.
// Les fichiers cachés (.git, .claude, …) répondent 404, y compris sous leur
// nom court Windows (GIT~1, CLAUDE~1) : la garde regarde aussi le vrai nom.
// Rien n'est servi hors du site : ni par « .. », ni par une jonction ou un
// lien qui pointe dehors, même caché derrière son nom court (SORTIE~1).
// Limite connue : une jonction cachée vers un dossier visible du site,
// atteinte par son nom court (LIEN~1 pour .lien), sert ce dossier visible,
// que son vrai nom sert déjà.
import { createServer } from 'node:http';
import { lstat, readFile, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('..', import.meta.url));

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.mp4': 'video/mp4',
    '.vtt': 'text/vtt; charset=utf-8',
    '.pdf': 'application/pdf',
    '.md': 'text/markdown; charset=utf-8',
    '.yml': 'text/yaml; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8'
};

/** Règles de _redirects : « origine destination code », « ! » pour forcer. */
export function parseRedirects(text) {
    return text.split(/\r?\n/)
        .map(line => line.trim())
        .filter(line => line && !line.startsWith('#'))
        .map(line => {
            const [from, to, code = '301'] = line.split(/\s+/);
            return { from, to, status: Number.parseInt(code, 10), force: code.endsWith('!') };
        });
}

/** Première règle qui couvre le chemin ; « /dossier/* » couvre tout le dossier. */
export function matchRule(rules, pathname) {
    return rules.find(r => r.from.endsWith('/*')
        ? pathname.startsWith(r.from.slice(0, -1))
        : pathname === r.from) ?? null;
}

/** Retire tous les scripts : la page se comporte comme sans JavaScript. */
export function stripScripts(html) {
    return html.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '');
}

/** Préfixe de --lent avec exactement une barre initiale : « assets/x/ » et « /assets/x/ » donnent « /assets/x/ ». */
export function normalizePrefix(value) {
    return '/' + value.replace(/^\/+/, '');
}

/**
 * Git Bash réécrit un argument qui commence par « / » en chemin Windows
 * (« --lent=/assets/vendor/ » arrive en « --lent=C:/Program Files/Git/assets/vendor/ »).
 * Un « : » ou un antislash trahit cette réécriture : renvoie l'avertissement, sinon null.
 */
export function avertissementLent(value) {
    if (!/[:\\]/.test(value)) return null;
    return `Attention : --lent a reçu « ${value} », un chemin Windows et non un chemin du site. `
        + 'Le shell (Git Bash, par exemple) a sans doute réécrit la barre initiale : aucun retard ne s\'appliquera. '
        + 'Écrivez le préfixe sans barre initiale (--lent=assets/vendor/) '
        + 'ou lancez la commande avec MSYS_NO_PATHCONV=1 devant.';
}

// « . » et « .. » ne sont pas des noms : la garde de remontée plus bas s'en charge.
const estCache = segment => segment.startsWith('.') && segment !== '.' && segment !== '..';

/**
 * Vrai si le fichier trouvé est caché sous son vrai nom. Sous Windows,
 * l'adresse peut l'atteindre sans aucun point : nom court 8.3 (SECRET~1 pour
 * .secret, GIT~1 pour .git), éventuellement suivi de « ::$DATA ». realpath de
 * fs/promises (natif) rend le nom long sur le disque, contrairement à
 * realpathSync en JavaScript.
 */
async function cacheSurLeDisque(base, full) {
    return relative(await realpath(base), await realpath(full)).split(sep).some(estCache);
}

/**
 * Vrai si le chemin est hors de la racine : « .. » seul ou en tête (un nom
 * comme « ..x » reste dedans), ou chemin absolu, ce que relative() rend pour
 * un autre disque Windows.
 */
export function horsDuSite(racine, chemin) {
    const rel = relative(racine, chemin);
    return rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel);
}

/**
 * Vrai si un lien du chemin (jonction, lien symbolique) mène hors du site.
 * Sans lien, le fichier est là où l'adresse le place, et la garde de
 * remontée l'a déjà vérifié. Un lien sort, lui, sans aucun « .. » dans
 * l'adresse, et sans aucun point quand il est caché derrière son nom court
 * (SORTIE~1 pour .sortie). Seuls les liens sont donc regardés ici : chaque
 * garde a sa part, et son test qui tombe sans elle.
 */
async function lienQuiSort(base, full) {
    const realBase = await realpath(base);
    let courant = base;
    for (const segment of relative(base, full).split(sep)) {
        courant = join(courant, segment);
        if ((await lstat(courant)).isSymbolicLink() && horsDuSite(realBase, await realpath(courant))) return true;
    }
    return false;
}

async function resolveFile(base, pathname) {
    let path;
    try { path = decodeURIComponent(pathname); } catch { return null; }
    // Aucun fichier caché (.git, .claude, …), même ouvert au réseau local.
    // Sous Windows, l'antislash sépare aussi les segments.
    if (path.split(/[\\/]/).some(estCache)) return null;
    const candidates = path.endsWith('/') ? [path + 'index.html'] : [path, path + '.html'];
    for (const candidate of candidates) {
        const full = normalize(join(base, candidate));
        if (!full.startsWith(base)) return null;
        try {
            if (!(await stat(full)).isFile()) continue;
        } catch { continue; }
        return await cacheSurLeDisque(base, full) || await lienQuiSort(base, full) ? null : full;
    }
    return null;
}

/**
 * Plage « bytes=début-fin », « bytes=début- » ou « bytes=-n » (les n derniers
 * octets). Renvoie { start, end }, 'hors' si elle sort du fichier, ou null
 * pour servir le fichier entier (pas d'en-tête, plages multiples, illisible).
 */
function byteRange(header, size) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
    if (!m || (m[1] === '' && m[2] === '')) return null;
    if (m[1] !== '' && m[2] !== '' && Number(m[2]) < Number(m[1])) return null;
    const start = m[1] === '' ? Math.max(size - Number(m[2]), 0) : Number(m[1]);
    const end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
    return start >= size ? 'hors' : { start, end };
}

async function send(req, res, file, status, nojs) {
    const headers = { 'Cache-Control': 'no-store' };
    if (!file) {
        res.writeHead(status, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end(String(status));
    }
    const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
    let body = await readFile(file);
    const rewritten = nojs && type.startsWith('text/html');
    if (rewritten) body = Buffer.from(stripScripts(body.toString('utf8')));
    headers['Accept-Ranges'] = 'bytes';
    // Une plage ne s'applique qu'à une réponse 200 non réécrite par ?nojs.
    const range = status === 200 && !rewritten ? byteRange(req.headers.range, body.length) : null;
    if (range === 'hors') {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${body.length}` });
        return res.end();
    }
    headers['Content-Type'] = type;
    if (range) {
        res.writeHead(206, {
            ...headers,
            'Content-Range': `bytes ${range.start}-${range.end}/${body.length}`,
            'Content-Length': range.end - range.start + 1
        });
        return res.end(body.subarray(range.start, range.end + 1));
    }
    res.writeHead(status, { ...headers, 'Content-Length': body.length });
    res.end(body);
}

export function createSiteServer({ root = SITE, slow = null } = {}) {
    const base = normalize(root.endsWith(sep) ? root : root + sep);
    return createServer(async (req, res) => {
        try {
            const url = new URL(req.url, 'http://localhost');
            if (slow && url.pathname.startsWith(slow.prefix)) await new Promise(r => setTimeout(r, slow.ms));
            const nojs = url.searchParams.has('nojs');
            const redirects = await readFile(join(base, '_redirects'), 'utf8').catch(() => '');
            const file = await resolveFile(base, url.pathname);
            const rule = matchRule(parseRedirects(redirects), url.pathname);
            if (rule && (rule.force || !file)) {
                if (rule.status >= 300 && rule.status < 400) {
                    res.writeHead(rule.status, { Location: rule.to, 'Cache-Control': 'no-store' });
                    return res.end();
                }
                return await send(req, res, await resolveFile(base, rule.to), rule.status, nojs);
            }
            if (file) return await send(req, res, file, 200, nojs);
            return await send(req, res, await resolveFile(base, '/404.html'), 404, nojs);
        } catch (err) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end(String(err));
        }
    });
}

const isMain = process.argv[1]
    && normalize(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();

if (isMain) {
    const arg = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
    const port = Number(arg('port') ?? process.env.PORT ?? 4173);
    const host = process.env.HOST ?? '127.0.0.1';
    const brut = arg('lent');
    const avertissement = brut ? avertissementLent(brut) : null;
    if (avertissement) console.warn(avertissement);
    const lent = brut ? normalizePrefix(brut) : null;
    const server = createSiteServer({ slow: lent ? { prefix: lent, ms: 5000 } : null });
    server.listen(port, host, () => {
        console.log(`Portfolio servi sur http://${host}:${port}/${lent ? `  (retard de 5 s sur ${lent})` : ''}`);
    });
}
