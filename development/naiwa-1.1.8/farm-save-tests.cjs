'use strict';
// Node 24. Run the actual FarmBook and save store on an isolated in-memory port.
const test = require('node:test');
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const staged = process.env.FARM_COMPILED === '1';
const assets = resolve(__dirname, staged ? require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'temp/naiwa-1.1.8/assets') : '../naiwa-map2-animals/assets');
const src = staged ? resolve(assets, 'scripts/physics-v2') : __dirname;
const store = pathToFileURL(resolve(assets, 'vendor/wechat-minigame-kit/src/store.js')).href;
registerHooks({ resolve(id, context, next) {
    if (id === './FarmCore') return { shortCircuit: true, url: new URL('./FarmCore.ts', context.parentURL).href };
    if (id === '../../vendor/wechat-minigame-kit/src/store.js') return { shortCircuit: true, url: store };
    return next(id, context);
} });
const { FarmBook, LOCALS, validFarm } = require(resolve(src, 'FarmBook.ts'));
const { CROPS } = require(resolve(src, 'FarmCore.ts'));
const T = Date.UTC(2026, 0, 1, 12);
const KEY = 'naiwa.garden.local:save';
const sow = { type: 'plant', slot: 0, crop: 0 };
const steal = { type: 'steal', slot: 0 };
const harvest = { type: 'harvest', slot: 0 };
function memory() {
    return {
        raw: undefined, writes: 0, fault: '',
        read(key) {
            assert.equal(key, KEY);
            if (this.fault === 'read') throw Error('read failed');
            return this.raw;
        },
        write(key, text) {
            assert.equal(key, KEY);
            this.writes++;
            if (this.fault === 'reject') return false;
            this.raw = text;
            if (this.fault === 'uncertain') throw Error('acknowledgment lost');
            return true;
        },
        get saved() { return JSON.parse(this.raw); },
    };
}

test('local neighbors and player have independent plots; inspection alone writes nothing', () => {
    const port = memory(), book = new FarmBook(port, T);
    assert.equal(!!book.issue, false);
    assert.equal(port.writes, 0);
    assert.deepEqual(LOCALS, ['奶兔', '奶狗', '奶蛙']);
    assert.equal(book.data.homes.length, LOCALS.length);
    assert.ok(book.data.self.plots.every(p => p === null));
    for (const home of book.data.homes) {
        assert.ok(validFarm(home));
        assert.equal(home.plots.filter(p => p.end <= T).length, 2);
        assert.ok(home.plots.every(p => p.taken.length === 0));
    }
    book.play(sow, T);
    assert.deepEqual([port.saved.namespace, port.saved.schemaVersion, port.saved.revision], ['naiwa.garden.local', 1, 1]);
    const later = new FarmBook(port, T + 30000);
    assert.deepEqual(later.data, book.data);
    later.play(harvest, T + 30000);
    assert.deepEqual([later.data.self.stock[0], port.saved.revision], [4, 2]);
    assert.match(later.play(harvest, T + 30000), /没有作物/);
    assert.equal(port.writes, 2);
});

test('visiting a local farm commits both sides at once and repeat picking stays blocked on reload', () => {
    const port = memory(), f = new FarmBook(port, T);
    f.play(steal, T, 0);
    assert.deepEqual([f.data.self.visits, f.data.self.stock[0], f.data.self.xp], [1, 1, 1]);
    assert.deepEqual(f.data.homes[0].plots[0].taken, ['我']);
    assert.deepEqual(f.data.homes[1].plots[0].taken, []);
    assert.deepEqual(port.saved.data, f.data);
    const restored = new FarmBook(port, T + 1);
    assert.match(restored.play(steal, T + 1, 0), /摘过/);
    assert.match(restored.play(harvest, T + 1, 0), /只能帮忙/);
    assert.equal(port.writes, 1);
    restored.play({ type: 'water', slot: 2 }, T + 1, 1);
    assert.ok(restored.data.homes[1].plots[2].wet);
    assert.equal(restored.data.self.xp, 2);
    assert.equal(port.writes, 2);
});

test('invalid target, rejected action or unripe crop cannot alter saves or poison later actions', () => {
    const port = memory(), f = new FarmBook(port, T);
    f.play(sow, T);
    for (const target of [LOCALS.length, -2, '0', 0.25, null, NaN, Infinity])
        assert.match(f.play(steal, T, target), /没有这位邻居/);
    assert.match(f.play(harvest, T), /没成熟/);
    assert.match(f.play({ type: 'invalid', slot: 0 }, T), /无需处理/);
    assert.match(f.play({ type: 'water', slot: 0 }, NaN), /时钟/);
    assert.equal(!!f.issue, false);
    assert.equal(port.writes, 1);
    assert.deepEqual(port.saved.data, f.data);
    f.play({ type: 'water', slot: 0 }, T);
    assert.equal(port.writes, 2);
});

test('at most one NPC picks from a ripe plot; revisit and clock rollback do not repeat the action', () => {
    const port = memory(), f = new FarmBook(port, T);
    f.play(sow, T);
    const now = T + 120000;
    f.refresh(now - 1);
    assert.equal(port.writes, 1);
    f.refresh(now);
    const who = Math.floor(now / 120000) % LOCALS.length;
    assert.deepEqual(f.data.self.plots[0].taken, [LOCALS[who]]);
    assert.equal(f.data.homes[who].stock[0], 1);
    f.refresh(now);
    f.refresh(T);
    assert.equal(port.writes, 2);
    const again = new FarmBook(port, now + 120000);
    again.refresh(now + 120000);
    assert.deepEqual(again.data.self.plots[0].taken, [LOCALS[who]]);
    again.play(harvest, now + 120000);
    assert.equal(again.data.self.stock[0], 3);
});

test('guard dog prevents passive picking while allowing neighbor watering', () => {
    const port = memory(), f = new FarmBook(port, T);
    f.play({ type: 'dog' }, T);
    f.play(sow, T);
    f.play({ ...sow, slot: 1, crop: 1 }, T + 110000);
    f.refresh(T + 120000);
    assert.deepEqual(f.data.self.plots[0].taken, []);
    assert.equal(f.data.self.plots[1].wet, true);
    assert.equal(f.data.self.plots[1].end, T + 110000 + CROPS[1].time * 850);
    assert.equal(f.data.self.xp, 0);
    assert.match(f.data.self.log[0], /帮忙浇水/);
});

test('local neighbor rotation resets their crops only, without a backlog of visits after a long absence', () => {
    const port = memory(), f = new FarmBook(port, T);
    f.play(steal, T, 0);
    f.play({ type: 'dog' }, T);
    f.play(sow, T);
    const before = structuredClone(f.data.self);
    f.refresh(T + 599999);
    assert.deepEqual(f.data.homes[0].plots[0].taken, ['我']);
    f.refresh(T + 600000);
    assert.deepEqual(f.data.homes[0].plots[0].taken, []);
    assert.deepEqual(f.data.self, before);
    f.play(steal, T + 600000, 0);
    assert.equal(f.data.self.stock[0], 2);
    f.play({ ...sow, slot: 1 }, T + 600000);
    const after = new FarmBook(port, T + 86400000), writes = port.writes;
    after.refresh(T + 86400000);
    assert.equal(port.writes, writes + 1);
    assert.equal(after.data.self.plots.reduce((n, p) => n + (p?.taken.length || 0), 0), 1);
    assert.equal(after.data.self.plots[0].end, before.plots[0].end);
});

for (const fault of ['reject', 'uncertain']) {
    test('retry after ' + fault + ' persists exactly one pick and one host deduction', () => {
        const port = memory(), f = new FarmBook(port, T);
        port.fault = fault;
        f.play(steal, T, 0);
        assert.equal(f.issue, 'save-failed');
        assert.match(f.play(steal, T, 0), /恢复存档/);
        f.refresh(T + 600000);
        assert.equal(port.writes, 1);
        port.fault = '';
        f.retry();
        assert.equal(!!f.issue, false);
        assert.equal(port.writes, fault === 'uncertain' ? 1 : 2);
        assert.equal(port.saved.revision, 1);
        const latest = new FarmBook(port, T);
        assert.deepEqual(latest.data.homes[0].plots[0].taken, ['我']);
        assert.equal(latest.data.self.stock[0], 1);
        assert.match(latest.play(steal, T, 0), /摘过/);
    });
}

test('two open books cannot overwrite newer saves; explicit reload resolves the conflict', () => {
    const port = memory(), a = new FarmBook(port, T), b = new FarmBook(port, T);
    a.play(sow, T);
    b.play({ type: 'daily' }, T);
    assert.equal(b.issue, 'conflict');
    assert.deepEqual(port.saved.data, a.data);
    b.retry();
    assert.equal(!!b.issue, false);
    assert.deepEqual(b.data, a.data);
    b.play({ type: 'daily' }, T);
    assert.equal(port.saved.revision, 2);
    assert.deepEqual([b.data.self.coins, b.data.self.seeds[0]], [48, 8]);
});

test('read failures and malformed player or neighbor records never overwrite the original data', () => {
    const port = memory(), f = new FarmBook(port, T);
    f.play(sow, T);
    const original = port.raw;
    port.fault = 'read';
    const blocked = new FarmBook(port, T);
    assert.equal(blocked.issue, 'read-failed');
    assert.match(blocked.play(sow, T), /恢复存档/);
    port.fault = '';
    blocked.retry();
    assert.deepEqual(blocked.data, f.data);
    for (const corrupt of [
        v => { v.self.coins = -1; }, v => { v.self.seeds.pop(); }, v => { v.self.stock[0] = 1.5; },
        v => { v.self.plots[0].end = T - 1; }, v => { v.homes.pop(); }, v => { v.homes[0].plots[0].crop = 99; },
        v => { v.visit = null; }, v => { v.season = '0'; }, v => { v.self.log = Array(21).fill('x'); },
    ]) {
        const raw = JSON.parse(original);
        corrupt(raw.data);
        const corrupted = port.raw = JSON.stringify(raw);
        const bad = new FarmBook(port, T);
        assert.equal(bad.issue, 'invalid-save');
        assert.match(bad.play(sow, T), /恢复存档/);
        bad.refresh(T + 86400000);
        bad.retry();
        assert.equal(port.raw, corrupted);
    }
    assert.equal(port.writes, 1);
});
