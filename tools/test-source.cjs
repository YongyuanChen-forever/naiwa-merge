// Use an isolated fixture tree. No WeChat, live account or player data.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'naiwa-check-'));
const cwd = path.join(tmp, 'naiwa-1.1.8');
try {
    fs.cpSync(path.join(root, 'development'), tmp, {recursive:true});
    fs.cpSync(path.join(root, 'assets'), path.join(tmp, 'naiwa-map2-animals/assets'), {recursive:true});
    const cases = fs.readdirSync(cwd).filter(f => f.endsWith('-tests.cjs'));
    cases.push('server/client.test.mjs', 'server/farm.test.mjs');
    const r = spawnSync(process.execPath, ['--test', ...cases], {cwd, stdio:'inherit', env:{...process.env, FARM_COMPILED:'0', STAR_COMPILED:'0', SLING_COMPILED:'0'}});
    if (r.error) throw r.error;
    process.exitCode = r.status ?? 1;
} finally {
    if (path.dirname(tmp) === path.resolve(os.tmpdir()) && path.basename(tmp).startsWith('naiwa-check-')) fs.rmSync(tmp, {recursive:true,force:true});
}
