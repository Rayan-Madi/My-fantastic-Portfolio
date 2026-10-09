import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { ROOT, readText } from './helpers/html.mjs';

/* Environnement Node des tests. Les modules ES du site gardent l'extension
   .js du navigateur. Sans champ "type" dans le package.json le plus proche
   (sans celui du dépôt, c'est celui d'un dossier parent de la machine),
   Node 22 les reconnaît à leur syntaxe et le signale sur stderr
   ([MODULE_TYPELESS_PACKAGE_JSON]) à chaque lancement des tests. Le
   package.json du dépôt les déclare modules : sortie des tests sans
   avertissement, quelle que soit la machine. */

// Modules ES du site que les tests importent tels quels.
const MODULES = ['assets/js/drag.js', 'assets/vendor/three.module.min.js'];
// Les commandes du README, en raccourcis npm.
const SCRIPTS = { test: 'node --test "tests/**/*.test.mjs"', serve: 'node tools/serve.mjs' };
const CHAMPS = ['private', 'type', 'scripts'];
const DEPENDANCES = /dependencies$/i;

/** Importe chaque module depuis `dir`, chacun dans un Node neuf (Node ne
    signale un package.json sans type qu'une fois par processus), sans option
    qui ferait taire les avertissements. Lignes d'avertissement de stderr,
    préfixées du module. */
function avertissements(dir) {
    const env = { ...process.env };
    delete env.NODE_OPTIONS;
    delete env.NODE_NO_WARNINGS;
    return MODULES.flatMap(m => {
        const { status, stderr } = spawnSync(process.execPath,
            ['--input-type=module', '-e', `await import(${JSON.stringify(`./${m}`)});`], { cwd: dir, env, encoding: 'utf8' });
        assert.equal(status, 0, `${m} ne s'importe pas : ${stderr}`);
        return stderr.split(/\r?\n/).filter(l => /warning|MODULE_TYPELESS/i.test(l)).map(l => `${m} : ${l}`);
    });
}

test('modules ES du site importés sous Node depuis le dépôt : aucun avertissement', () => {
    assert.deepEqual(avertissements(fileURLToPath(ROOT)), []);
});

/** Les modules du site et ce package.json, seuls dans un dossier temporaire. */
function avertissementsAvec(pkg) {
    const dir = mkdtempSync(join(tmpdir(), 'node-env-'));
    try {
        for (const m of MODULES) {
            mkdirSync(dirname(join(dir, m)), { recursive: true });
            copyFileSync(new URL(m, ROOT), join(dir, m));
        }
        writeFileSync(join(dir, 'package.json'), pkg);
        return avertissements(dir);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

test('témoin : package.json sans "type", l\'avertissement est vu pour chaque module', () => {
    const vus = avertissementsAvec('{ "private": true }\n');
    for (const m of MODULES) {
        assert.ok(vus.some(l => l.startsWith(`${m} : `) && l.includes('MODULE_TYPELESS_PACKAGE_JSON')), `${m} : ${JSON.stringify(vus)}`);
    }
});

test('contre-témoin : le package.json du dépôt hors du dépôt, aucun avertissement', () => {
    assert.deepEqual(avertissementsAvec(readText('package.json')), []);
});

/* ─── package.json ─────────────────────────────────────── */

// Le type des modules et deux raccourcis, rien à installer ni à publier.
function packageProblems(src) {
    let pkg;
    try { pkg = JSON.parse(src); } catch (e) { return [`JSON illisible : ${e.message}`]; }
    const out = [];
    if (pkg.type !== 'module') out.push(`type : ${JSON.stringify(pkg.type)}, attendu "module"`);
    if (pkg.private !== true) out.push(`private : ${JSON.stringify(pkg.private)}, attendu true`);
    const deps = Object.keys(pkg).filter(k => DEPENDANCES.test(k));
    if (deps.length) out.push(`dépendances déclarées : ${deps.join(', ')}`);
    const autres = Object.keys(pkg).filter(k => !CHAMPS.includes(k) && !DEPENDANCES.test(k));
    if (autres.length) out.push(`champs en trop : ${autres.join(', ')}`);
    if (!isDeepStrictEqual(pkg.scripts, SCRIPTS)) out.push(`scripts : ${JSON.stringify(pkg.scripts)}, attendu les commandes du README`);
    return out;
}

test('package.json : type "module", privé, sans dépendance, scripts du README', () => {
    assert.deepEqual(packageProblems(readText('package.json')), []);
});

const retouche = f => () => {
    const pkg = JSON.parse(readText('package.json'));
    f(pkg);
    return JSON.stringify(pkg, null, 4);
};
for (const [name, defaut, attendu] of [
    ['"type" retiré', retouche(p => { delete p.type; }), 'type : undefined'],
    ['"type": "commonjs"', retouche(p => { p.type = 'commonjs'; }), 'type : "commonjs"'],
    ['"private" retiré', retouche(p => { delete p.private; }), 'private : undefined'],
    ['dépendance ajoutée', retouche(p => { p.dependencies = { three: '0.169.0' }; }), 'dépendances déclarées : dependencies'],
    ['dépendance de développement ajoutée', retouche(p => { p.devDependencies = { vite: '^5.0.0' }; }), 'dépendances déclarées : devDependencies'],
    ['script de build ajouté', retouche(p => { p.scripts.build = 'vite build'; }), 'scripts : '],
    ['champ main ajouté', retouche(p => { p.main = 'index.js'; }), 'champs en trop : main'],
    ['virgule finale', () => readText('package.json').replace(/\}\s*$/, ',}'), 'JSON illisible']
]) {
    test(`témoin package.json : ${name}, est signalé`, () => {
        const found = packageProblems(defaut());
        assert.ok(found.some(p => p.startsWith(attendu)), `attendu « ${attendu} », signalé : ${JSON.stringify(found)}`);
    });
}

test('contre-témoin package.json : mêmes valeurs, autre indentation et CRLF, accepté', () => {
    const src = JSON.stringify(JSON.parse(readText('package.json')), null, 2).replace(/\n/g, '\r\n');
    assert.deepEqual(packageProblems(src), []);
});
