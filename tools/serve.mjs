// Serveur statique de développement : sert le site comme Netlify le
// servirait (adresses courtes, règles de _redirects, page 404), sans
// cache. Aucune dépendance.
//
//   node tools/serve.mjs                  http://127.0.0.1:4173/
//   node tools/serve.mjs --lent=/assets/vendor/   retarde ce dossier de 5 s
//   HOST=0.0.0.0 node tools/serve.mjs     ouvert au réseau local (téléphone)
//
// Ajouter ?nojs à une adresse sert la page sans aucun script.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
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

async function resolveFile(base, pathname) {
    let path;
    try { path = decodeURIComponent(pathname); } catch { return null; }
    const candidates = path.endsWith('/') ? [path + 'index.html'] : [path, path + '.html'];
    for (const candidate of candidates) {
        const full = normalize(join(base, candidate));
        if (!full.startsWith(base)) return null;
        try {
            if ((await stat(full)).isFile()) return full;
        } catch { /* candidat suivant */ }
    }
    return null;
}

async function send(res, file, status, nojs) {
    const headers = { 'Cache-Control': 'no-store' };
    if (!file) {
        res.writeHead(status, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end(String(status));
    }
    const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
    let body = await readFile(file);
    if (nojs && type.startsWith('text/html')) body = Buffer.from(stripScripts(body.toString('utf8')));
    res.writeHead(status, { ...headers, 'Content-Type': type });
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
                return send(res, await resolveFile(base, rule.to), rule.status, nojs);
            }
            if (file) return send(res, file, 200, nojs);
            return send(res, await resolveFile(base, '/404.html'), 404, nojs);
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
    const lent = arg('lent');
    const server = createSiteServer({ slow: lent ? { prefix: lent, ms: 5000 } : null });
    server.listen(port, host, () => {
        console.log(`Portfolio servi sur http://${host}:${port}/${lent ? `  (retard de 5 s sur ${lent})` : ''}`);
    });
}
