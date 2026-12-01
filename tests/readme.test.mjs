import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, EXTERNAL, PAGES, readText, loadPage, parseHTML, byTag, fileExists } from './helpers/html.mjs';
import { parseMarkdown, inline, decodeEntities, sectionBlocks, commands } from './helpers/markdown.mjs';
import { parseRedirects } from '../tools/serve.mjs';

// Spec 3.8 : README réécrit (stack réelle, lien vers le site, aperçu,
// lancement local, commande de test). Chaque affirmation est vérifiée
// contre le dépôt, en lançant ce qui peut l'être, pas contre un texte figé.

const README = readText('README.md');
const SECTION = { stack: 'Stack', local: 'Lancer en local', tests: 'Tests', organisation: 'Organisation' };
// Spec 8.1 : « La même commande figure dans le README ».
const TEST_COMMAND = 'node --test "tests/**/*.test.mjs"';
// Plan : tout le code doit tourner sur Node 22 ; `node --test` suivi d'un
// motif glob demande déjà Node 21.
const NODE_MIN = 22;
const CADRATIN = String.fromCodePoint(0x2014);

const prose = blocks => blocks.filter(b => b.type === 'text').map(b => inline(b.text));

/** Lien vers le site : l'adresse canonique de l'accueil, cible d'un lien hors code et hors image. */
function lienDuSite(md) {
    const canonical = byTag(loadPage('index.html'), 'link').find(l => l.attrs.rel === 'canonical')?.attrs.href;
    assert.ok(canonical, 'index.html sans <link rel="canonical">');
    const hrefs = prose(parseMarkdown(md)).flatMap(p => p.links.map(l => l.href));
    assert.ok(hrefs.includes(canonical),
        `lien du site absent : ${canonical} n'est la cible d'aucun lien (liens : ${hrefs.join(', ') || 'aucun'})`);
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SIGNATURES = {
    '.png': b => b.subarray(0, 8).equals(PNG) && b.readUInt32BE(16) > 0 && b.readUInt32BE(20) > 0,
    '.jpg': b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
    '.jpeg': b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
    '.webp': b => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
    '.gif': b => /^GIF8[79]a$/.test(b.toString('ascii', 0, 6))
};

/** Aperçu : au moins une image, avec texte alternatif, fichier du dépôt dont les octets sont bien une image. */
function apercu(md) {
    const images = prose(parseMarkdown(md)).flatMap(p => p.images);
    assert.ok(images.length > 0, 'aperçu absent : aucune image dans le README');
    for (const { alt, src } of images) {
        assert.ok(alt.trim(), `aperçu : ${src} sans texte alternatif`);
        assert.ok(!EXTERNAL.test(src), `aperçu : ${src} hors du dépôt, invérifiable`);
        const rel = decodeURI(src.replace(/^\.?\//, ''));
        assert.ok(fileExists(rel), `aperçu : ${src} introuvable dans le dépôt`);
        const signature = SIGNATURES[extname(rel).toLowerCase()];
        assert.ok(signature?.(readFileSync(new URL(rel, ROOT))), `aperçu : ${src} n'est pas une image lisible`);
    }
}

// Stack : chaque puce doit nommer un élément de cette table, et la preuve
// de chaque élément se lit dans le dépôt. Une puce sans preuve (React,
// MySQL…) fait tomber le test, un élément réel absent du README aussi.
const STACK = [
    {
        nom: 'HTML, CSS et JavaScript sans build',
        cle: /\bHTML\b/,
        preuve(puce) {
            assert.match(puce, /sans framework/, `stack : « ${puce} » ne dit pas « sans framework »`);
            // package.json : le type des modules pour Node et des raccourcis
            // vers node, rien à installer ni à construire.
            const pkg = fileExists('package.json') ? JSON.parse(readText('package.json')) : {};
            const deps = Object.keys(pkg).filter(k => /dependencies$/i.test(k));
            assert.deepEqual(deps, [], `stack : package.json déclare ${deps.join(', ')}, donc des dépendances`);
            const etapes = Object.entries(pkg.scripts ?? {})
                .filter(([nom, cmd]) => !/^node\s/.test(cmd) || /build|install|prepare/i.test(nom)).map(([nom]) => nom);
            assert.deepEqual(etapes, [], `stack : package.json lance une installation ou un build : ${etapes.join(', ')}`);
            for (const page of [...PAGES, '404.html']) {
                for (const { attrs: { src } } of byTag(loadPage(page), 'script')) {
                    if (src) assert.ok(!EXTERNAL.test(src) && fileExists(src), `stack : ${page} charge ${src}, hors du dépôt`);
                }
            }
        }
    },
    {
        nom: 'Three.js',
        cle: /Three\.js/,
        async preuve(puce) {
            const annonce = /\br(\d+)\b/.exec(puce)?.[1];
            assert.ok(annonce, `stack : « ${puce} » sans numéro de version Three.js (rNNN)`);
            const { REVISION } = await import(new URL('assets/vendor/three.module.min.js', ROOT));
            assert.equal(annonce, REVISION, `Three.js : le README annonce r${annonce}, le dépôt embarque r${REVISION}`);
            assert.match(readText('assets/js/scene.js'), /from '\.\.\/vendor\/three\.module\.min\.js'/,
                'Three.js : scene.js n\'importe pas la copie du dépôt');
        }
    },
    {
        nom: 'Formspree',
        cle: /Formspree/,
        preuve() {
            const cibles = byTag(loadPage('contact.html'), 'form')
                .map(f => URL.canParse(f.attrs.action ?? '') ? new URL(f.attrs.action).hostname : '');
            assert.ok(cibles.includes('formspree.io'), `Formspree : aucun formulaire de contact.html ne l'appelle (${cibles.join(', ')})`);
        }
    },
    {
        nom: 'Netlify',
        cle: /Netlify/,
        preuve(puce) {
            assert.ok(parseRedirects(readText('_redirects')).length > 0, 'Netlify : _redirects absent ou vide');
            if (/GitHub Pages/.test(puce)) assert.ok(fileExists('_config.yml'), 'GitHub Pages : _config.yml absent');
        }
    }
];

async function stackReelle(md) {
    const puces = sectionBlocks(parseMarkdown(md), SECTION.stack)
        .filter(b => b.type === 'text' && b.item).map(b => inline(b.text).text);
    assert.ok(puces.length > 0, `stack : aucune puce dans « ${SECTION.stack} »`);
    const couverts = new Set();
    for (const puce of puces) {
        const elements = STACK.filter(e => e.cle.test(puce));
        assert.ok(elements.length > 0, `stack : puce sans preuve dans le dépôt : « ${puce} »`);
        for (const e of elements) {
            await e.preuve(puce);
            couverts.add(e);
        }
    }
    const absents = STACK.filter(e => !couverts.has(e)).map(e => e.nom);
    assert.deepEqual(absents, [], `stack : élément réel absent du README : ${absents.join(', ')}`);
}

// Ligne écrite sur stderr par tests/helpers/listen-anywhere.mjs.
const MARK = 'ECOUTE ';
const PRELOAD = new URL('./helpers/listen-anywhere.mjs', import.meta.url).href;
const lignes = s => s.split('\n').slice(0, -1);

/** Lance `node <args>` depuis la racine, comme le README, avec le préchargement : annonce, écoute demandée, écoute réelle. */
async function lancer(args) {
    const env = { ...process.env };
    delete env.PORT;
    delete env.HOST;
    const child = spawn(process.execPath, ['--import', PRELOAD, ...args], { cwd: fileURLToPath(ROOT), env });
    let out = '', err = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    const ferme = new Promise(r => child.on('close', r));
    const arreter = async () => { child.kill(); await ferme; };
    try {
        const ecoute = await new Promise((resolve, reject) => {
            const voir = () => {
                const ligne = lignes(err).find(l => l.startsWith(MARK));
                const annonce = /https?:\/\/\S+/.exec(lignes(out).join('\n'))?.[0];
                if (ligne && annonce) resolve({ annonce, ...JSON.parse(ligne.slice(MARK.length)) });
            };
            child.stdout.on('data', d => { out += d; voir(); });
            child.stderr.on('data', d => { err += d; voir(); });
            const echec = message => reject(new assert.AssertionError({ message: `lancement local : node ${args.join(' ')} ${message}` }));
            ferme.then(code => echec(`s'est arrêté avant d'écouter (code ${code}) : ${err.trim()}`));
            setTimeout(() => echec('n\'écoute toujours pas après 10 s'), 10000).unref();
        });
        return { ...ecoute, arreter };
    } catch (e) {
        await arreter();
        throw e;
    }
}

/**
 * Lancement local : la commande du README, lancée telle quelle, annonce
 * l'adresse que le README dit d'ouvrir, y écoute vraiment, sert l'accueil,
 * applique _redirects et sert ?nojs sans script, comme le README l'écrit.
 */
async function lancementLocal(md) {
    const blocs = sectionBlocks(parseMarkdown(md), SECTION.local);
    const cmds = commands(blocs);
    assert.equal(cmds.length, 1, `lancement local : une commande attendue dans « ${SECTION.local} », trouvé ${cmds.length}`);
    const [prog, ...args] = cmds[0].split(/\s+/);
    assert.equal(prog, 'node', `lancement local : « ${cmds[0]} » ne se lance pas avec node`);
    const adresse = prose(blocs).flatMap(p => p.links.map(l => l.href))
        .find(h => /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])[:/]/.test(h));
    assert.ok(adresse, `lancement local : aucune adresse locale à ouvrir dans « ${SECTION.local} »`);
    const serveur = await lancer(args);
    try {
        assert.equal(adresse, serveur.annonce,
            `lancement local : le README dit d'ouvrir ${adresse}, « ${cmds[0]} » annonce ${serveur.annonce}`);
        const annonce = new URL(serveur.annonce);
        assert.deepEqual({ port: Number(annonce.port), host: annonce.hostname }, serveur.demande,
            'lancement local : l\'adresse annoncée n\'est pas celle où le serveur demande à écouter');
        const { host, port } = serveur.reel;
        const base = `http://${host.includes(':') ? `[${host}]` : host}:${port}`;
        const accueil = await fetch(new URL(annonce.pathname, base));
        assert.equal(accueil.status, 200, `lancement local : ${adresse} répond ${accueil.status}`);
        assert.ok(byTag(parseHTML(await accueil.text()), 'script').length > 0, 'lancement local : l\'accueil n\'a aucun script');
        const nojs = await fetch(new URL(`${annonce.pathname}?nojs`, base));
        assert.equal(byTag(parseHTML(await nojs.text()), 'script').length, 0, 'lancement local : ?nojs sert encore des scripts');
        const regles = parseRedirects(readText('_redirects')).filter(r => r.force && !r.from.includes('*'));
        assert.ok(regles.length > 0, 'lancement local : aucune règle forcée sans joker dans _redirects');
        for (const { from, status } of regles) {
            const res = await fetch(new URL(from, base), { redirect: 'manual' });
            await res.arrayBuffer();
            assert.equal(res.status, status, `lancement local : ${from} répond ${res.status}, _redirects dit ${status}`);
        }
    } finally {
        await serveur.arreter();
    }
}

/** Version de Node : une seule, dans « Lancer en local », entre le minimum du dépôt et celle qui fait passer les tests. */
function versionDeNode(md) {
    const texte = prose(sectionBlocks(parseMarkdown(md), SECTION.local)).map(p => p.text).join('\n');
    const versions = [...texte.matchAll(/\bNode(?:\.js)?\s+(\d+)/g)].map(m => Number(m[1]));
    assert.equal(versions.length, 1, `version de Node : une attendue dans « ${SECTION.local} », trouvé ${versions.join(', ') || 'aucune'}`);
    const courante = Number(process.versions.node.split('.')[0]);
    assert.ok(versions[0] >= NODE_MIN && versions[0] <= courante,
        `version de Node annoncée : ${versions[0]}, attendue entre ${NODE_MIN} (minimum du dépôt) et ${courante} (celle des tests)`);
}

/** Commande de test : celle de la spec, dans un bloc de code de « Tests ». */
function commandeDeTest(md) {
    const cmds = commands(sectionBlocks(parseMarkdown(md), SECTION.tests));
    assert.ok(cmds.includes(TEST_COMMAND),
        `commande de test absente des blocs de code de « ${SECTION.tests} » (trouvé : ${cmds.join(' | ') || 'rien'})`);
}

// Outils : chaque fichier de tools/ a ses mots dans la puce `tools/` de
// « Organisation ». Revue de la tâche 9 du lot 3 : la puce pouvait revenir
// à son texte d'avant la bannière sans qu'aucun test ne tombe. Un outil
// ajouté sans mots ici, ou tu par le README, fait tomber le test.
const OUTILS = {
    'serve.mjs': /serveur de développement/,
    'capture.mjs': /captures d'écran/,
    'vignette.mjs': /vignettes des projets/,
    'banniere.mjs': /bannière de partage/
};

function outilsNommes(md, fichiers = readdirSync(new URL('tools/', ROOT)).sort()) {
    const puce = sectionBlocks(parseMarkdown(md), SECTION.organisation)
        .find(b => b.type === 'text' && b.item && b.text.startsWith('`tools/`'))?.text.replace(/\s+/g, ' ');
    assert.ok(puce, `outils : pas de puce \`tools/\` dans « ${SECTION.organisation} »`);
    const sansMots = fichiers.filter(f => !OUTILS[f]);
    assert.deepEqual(sansMots, [], `outils : ${sansMots.join(', ')} dans tools/, sans mots attendus dans ce test`);
    const disparus = Object.keys(OUTILS).filter(f => !fichiers.includes(f));
    assert.deepEqual(disparus, [], `outils : ${disparus.join(', ')} attendu dans tools/, absent du dépôt`);
    const tus = fichiers.filter(f => !OUTILS[f].test(puce));
    assert.deepEqual(tus, [], `outils : la puce \`tools/\` ne dit rien de ${tus.map(f => `${f} (${OUTILS[f].source})`).join(', ')}`);
}

/** Aucun tiret cadratin, ni écrit tel quel, ni en entité (&mdash;, &#8212;, &#x2014;). */
function sansTiretCadratin(md) {
    const rendu = decodeEntities(md);
    const i = rendu.indexOf(CADRATIN);
    assert.equal(i, -1, `tiret cadratin dans le README : « ${rendu.slice(Math.max(0, i - 25), i + 25)} »`);
}

const VERIFS = [
    ['lien vers le site, l\'adresse canonique de l\'accueil', lienDuSite],
    ['aperçu, une image du dépôt avec texte alternatif', apercu],
    ['stack réelle, chaque puce prouvée par le dépôt', stackReelle],
    ['lancement local, la commande sert le site à l\'adresse donnée', lancementLocal],
    ['version de Node, celle que le dépôt exige', versionDeNode],
    ['commande de test, celle de la spec', commandeDeTest],
    ['outils, chaque fichier de tools/ nommé dans « Organisation »', outilsNommes],
    ['sans tiret cadratin, même en entité', sansTiretCadratin]
];

for (const [nom, verif] of VERIFS) {
    test(`README : ${nom}`, { timeout: 20000 }, () => verif(README));
}

/* ─── Témoins ──────────────────────────────────────────────
   Chaque défaut, appliqué au README, doit faire tomber sa vérification,
   et pour la raison attendue (message). Les défauts D1 à D6 et X1 à X6
   sont ceux de la revue de la tâche 14. */

const LF = README.replace(/\r\n/g, '\n');
const remplace = (de, vers) => md => {
    assert.ok(md.includes(de), `témoin périmé : « ${de} » n'est plus dans le README`);
    return md.replace(de, vers);
};
const ANCIENNE_STACK = [
    '- **HTML5**, **CSS3** : structure et styles responsives',
    '- **JavaScript** : interactivité côté client',
    '- **React** : pour des projets dynamiques',
    '- **Python** : scripts et backend',
    '- **MySQL** : gestion de bases de données',
    '- **PowerShell** : automatisation et scripting',
    '- **Figma** : prototypage UI/UX'
].join('\n');
const SITE = 'https://madirayanportfolio.netlify.app/';
const IMAGE = '![Aperçu du portfolio](assets/img/og-banner.png)';

const TEMOINS = [
    ['D1 lien du site retiré', lienDuSite, remplace(`En ligne : ${SITE}\n`, ''), /lien du site absent/],
    ['X6 adresse du site seulement dans celle d\'un fichier', lienDuSite,
        remplace(`En ligne : ${SITE}\n`, `En ligne : ${SITE}assets/img/og-banner.png\n`), /lien du site absent/],
    ['adresse du site seulement en code', lienDuSite, remplace(`En ligne : ${SITE}\n`, `En ligne : \`${SITE}\`\n`), /lien du site absent/],
    ['adresse du site seulement en image', lienDuSite,
        md => remplace(IMAGE, `![Aperçu](${SITE})`)(remplace(`En ligne : ${SITE}\n`, '')(md)), /lien du site absent/],
    ['D6 aperçu retiré', apercu, remplace(`${IMAGE}\n`, ''), /aperçu absent/],
    ['X2 aperçu vers un fichier absent', apercu, remplace(IMAGE, '![Aperçu du portfolio](assets/img/absente.png)'), /introuvable/],
    ['aperçu vers un fichier qui n\'est pas une image', apercu, remplace(IMAGE, '![Aperçu du portfolio](index.html)'), /pas une image/],
    ['aperçu sans texte alternatif', apercu, remplace(IMAGE, '![](assets/img/og-banner.png)'), /sans texte alternatif/],
    ['D5 et X1 ancienne stack, tirets cadratins remplacés', stackReelle,
        md => md.replace(/(## Stack\n\n)[\s\S]*?(?=\n## )/, `$1${ANCIENNE_STACK}\n`), /puce sans preuve.*HTML5/],
    ['puce React ajoutée à la stack réelle', stackReelle,
        remplace('- Formspree pour', '- React pour les composants.\n- Formspree pour'), /puce sans preuve.*React/],
    ['Three.js d\'une autre version', stackReelle, remplace('(r169)', '(r160)'), /annonce r160, le dépôt embarque r169/],
    ['Formspree retiré de la stack', stackReelle,
        remplace('- Formspree pour le formulaire de contact.\n', ''), /élément réel absent du README : Formspree/],
    ['D2 commande de lancement retirée', lancementLocal,
        remplace('```bash\nnode tools/serve.mjs\n```\n', ''), /une commande attendue.*trouvé 0/],
    ['X3 mauvais port dans l\'adresse à ouvrir', lancementLocal,
        remplace('http://127.0.0.1:4173/', 'http://127.0.0.1:8080/'), /dit d'ouvrir http:\/\/127\.0\.0\.1:8080\/, .* annonce http:\/\/127\.0\.0\.1:4173\//],
    ['commande lancée sur un autre port que l\'adresse donnée', lancementLocal,
        remplace('node tools/serve.mjs\n', 'node tools/serve.mjs --port=4174\n'), /annonce http:\/\/127\.0\.0\.1:4174\//],
    ['script de lancement inexistant', lancementLocal,
        remplace('node tools/serve.mjs\n', 'node tools/serveur.mjs\n'), /arrêté avant d'écouter/],
    ['X5 Node 18', versionDeNode, remplace('Node 22 ou plus récent', 'Node 18 ou plus récent'), /Node annoncée : 18/],
    ['D3 commande de test retirée', commandeDeTest, remplace(`\`\`\`bash\n${TEST_COMMAND}\n\`\`\`\n`, ''), /commande de test absente/],
    ['motif de test sans guillemets', commandeDeTest,
        remplace(TEST_COMMAND, 'node --test tests/**/*.test.mjs'), /commande de test absente/],
    ['puce tools/ d\'avant la bannière de partage', outilsNommes,
        remplace('captures d\'écran, vignettes des projets et bannière de partage.', 'captures d\'écran et vignettes des projets.'),
        /la puce `tools\/` ne dit rien de banniere\.mjs \(bannière de partage\)/],
    ['puce tools/ retirée', outilsNommes, md => md.replace(/^- `tools\/` :.*\n/m, ''), /pas de puce `tools\/` dans « Organisation »/],
    ['D4 tiret cadratin', sansTiretCadratin, remplace('Site personnel : projets', `Site personnel ${CADRATIN} projets`), /tiret cadratin/],
    ['X4 tiret cadratin en entité nommée', sansTiretCadratin, remplace('Site personnel : projets', 'Site personnel &mdash; projets'), /tiret cadratin/],
    ['tiret cadratin en entité numérique', sansTiretCadratin, remplace('Site personnel : projets', 'Site personnel &#x2014; projets'), /tiret cadratin/]
];

for (const [nom, verif, defaut, raison] of TEMOINS) {
    test(`témoin : ${nom}, est signalé`, { timeout: 20000 }, async () => {
        const md = defaut(LF);
        assert.notEqual(md, LF, 'témoin sans effet sur le README');
        await assert.rejects(async () => verif(md), { name: 'AssertionError', message: raison });
    });
}

test('témoin : un fichier de tools/ sans mots attendus, ou un outil attendu absent de tools/, est signalé', () => {
    const outils = Object.keys(OUTILS).sort();
    assert.doesNotThrow(() => outilsNommes(LF, outils));
    assert.throws(() => outilsNommes(LF, [...outils, 'nouveau.mjs']), { name: 'AssertionError', message: /nouveau\.mjs dans tools\/, sans mots attendus/ });
    assert.throws(() => outilsNommes(LF, outils.filter(f => f !== 'serve.mjs')), { name: 'AssertionError', message: /serve\.mjs attendu dans tools\/, absent du dépôt/ });
});
