'use strict';
// Node 24. Exercise current game sources with the actual store and an in-memory port.
// Only the downgrade tests instantiate a historical reader.
const test = require('node:test');
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const src = resolve(__dirname, '../assets/scripts/physics-v2');
const store = resolve(src, '../../vendor/wechat-minigame-kit/src/store.js');
const legacy = resolve(__dirname, '../development/naiwa-1.1.8/FarmBook.ts');
registerHooks({resolve(id, context, next) {
    if (/^\.\/Farm\w+$/.test(id))
        return { shortCircuit: true, url: new URL(id + '.ts', context.parentURL).href };
    if (id === '../../vendor/wechat-minigame-kit/src/store.js')
        return { shortCircuit: true, url: pathToFileURL(store).href };
    return next(id, context);
}});
function current(name) {
    const file = require.resolve(resolve(src, name + '.ts'));
    const loaded = require(file);
    console.log('Current farm source:', file);
    return loaded;
}
const { act, makeFarm, CROPS, MAX_FIELDS, INITIAL_FIELDS, MAX_SEED_BUY, DOG_COST, DOG_DURATION, BAG_COST,
    LIVESTOCK, upgradeAction, penOf, spareFeed, ranchQuote, husbandry, reservedProduct, sellableProduct, farmTasks, diamonds,
    areaLevel, areaCost, feedAdvance, order, deliveryImpact, reservedStock, extraValue, saleQuote, dailyMenu, dayOf, yieldOf } = current('FarmCore');
const { FarmBook, validFarm, teaOf } = current('FarmBook');
const { FARM_ORIGIN } = current('FarmOnline');
console.log('Save store:', store);

const T = Date.UTC(2026, 0, 1, 12), midnight = Date.UTC(2026, 0, 1, 16);
const seed = (slot, crop = 0) => ({ type: 'plant', slot, crop });
const buy = (qty, crop = 0) => ({ type: 'buy', qty, crop, cost: CROPS[crop].cost * qty });
const buyPlant = { type: 'buyPlant', slot: 0, crop: 0, cost: 3 };
const expand = slot => ({ type: 'expand', slot, cost: areaCost(slot) });
// These regression cases start with 1.1.15 tasks. Fresh-board sampling is exercised separately.
function oldBoard(f, gate = false) {
    if (gate) { f.level = Math.max(f.level,3); f.picked = Math.max(f.picked,12); }
    f.yard ??= { day:dayOf(T), pick:-1, rank:0, done:false, made:0, owned:[0,0,0], styles:[0,0,0] };
    f.tasks = {version:1,id:gate?8:1,count:gate?3:0,day:dayOf(T),done:1,claimed:0,gems:0};
    return f;
}
const claim = (slot, now = T) => ({ type:'claimDaily', slot, crop:dayOf(now),
    quote:'daily:'+dayOf(now)+':'+slot+':'+['login','harvest','water'][slot]+':1' });
const growth = (slot, now = T) => ({type:'claimGrowth',slot,crop:dayOf(now),
    quote:'grow:'+Math.floor((slot-1)/12)+':'+(slot%2?'plant':'harvest')+':'+CROPS[Math.floor(((slot-1)%12)/2)].id});
const bag = { type: 'bag', cost: BAG_COST };
const sale = (f, type, crop) => ({ type, crop, slot: dayOf(T), quote: saleQuote(f, T) });
function denied(f, a, reason, now = T, target) {
    const before = structuredClone([f, target]);
    assert.throws(() => act(f, a, now, target), reason);
    assert.deepEqual([f, target], before);
}
function port(raw) {
    return {
        raw, fault: '', writes: 0,
        // Auxiliary snapshots are separate keys. Faults and write counts below target the primary only.
        read(key) {
            if (/^naiwa\.garden\.local:(before|damaged)-(?:11[89]|120)$/.test(key)) return this[key];
            assert.equal(key, 'naiwa.garden.local:save'); return this.raw;
        },
        write(key, text) {
            if (/^naiwa\.garden\.local:(before|damaged)-(?:11[89]|120)$/.test(key)) { this[key] = text; return true; }
            assert.equal(key, 'naiwa.garden.local:save');
            this.writes++;
            if (this.fault === 'reject') return false;
            this.raw = text;
            if (this.fault === 'uncertain') throw Error('acknowledgment lost');
            return true;
        },
    };
}
function fixture(edit) {
    const data = new FarmBook(port(), T).data;
    edit(data.self);
    for(const f of [data.self,...data.homes])delete f.houses;
    return port(JSON.stringify({ formatVersion: 1, namespace: 'naiwa.garden.local', schemaVersion: 1,
        revision: 7, appliedKeys: [], data }));
}

test('previews, retries and a new day cannot overwrite an unreadable, malformed or future save', () => {
    const healthy = fixture(f => { f.coins = 217; }).raw;
    const envelope = JSON.parse(healthy);
    for (const [raw, issue] of [
        [healthy, 'read-failed'],
        ['{"formatVersion":', 'invalid-save'],
        [JSON.stringify({ ...envelope, namespace: 'other.game' }), 'namespace-mismatch'],
        [JSON.stringify({ ...envelope, schemaVersion: 4 }), 'future-schema'],
    ]) {
        const p = port(raw), read = p.read;
        if (issue === 'read-failed') p.read = () => { throw Error('storage unavailable'); };
        const b = new FarmBook(p, T);
        assert.equal(b.issue, issue);
        b.refresh(midnight);
        assert.match(b.play({ type: 'daily' }, midnight), /恢复存档/);
        b.retry();
        assert.equal(b.issue, issue);
        assert.deepEqual([p.raw, p.writes], [raw, 0]);
        // An external recovery restores a known valid copy. Retry itself only re-reads it.
        p.read = read;
        p.raw = healthy;
        b.retry();
        assert.equal(b.issue, undefined);
        assert.equal(b.data.self.coins, 217);
        assert.deepEqual([p.raw, p.writes], [healthy, 0]);
    }
});

function ranch(f, type, slot = 0, now = T) {
    const animal = LIVESTOCK[slot], qty = sellableProduct(f, slot, now);
    const terms = type === 'adopt' ? { cost: animal.cost } : type === 'feedAnimal' ? { qty: 1 } :
        type === 'sellProduct' ? { qty, cost: animal.sell * qty } : {};
    return { type, slot, quote: ranchQuote(f, slot, now), ...terms };
}

test('a legacy visit and rejected purchases do not initialize the ranch or charge anything', () => {
    const p = fixture(f => { delete f.ticket; delete f.picnic; oldBoard(f,true); });
    const before = p.raw, book = new FarmBook(p, T), f = book.data.self, hen = ranch(f, 'adopt');
    assert.deepEqual(penOf(f, 0), { owned: false, readyAt: 0, stock: 0 });
    assert.equal(spareFeed(f, 0, T), 0);
    assert.equal(f.ranch, undefined);
    for (const slot of [-1, 0.5, LIVESTOCK.length, '0', undefined]) denied(f, { ...hen, slot }, /牧场动物/);
    for (const slot of [4,5]) denied(f, ranch(f, 'adopt', slot), /种植/);
    denied(f, { ...hen, quote: undefined }, /更新/);
    denied(f, { ...hen, slot: 1 }, /更新/);
    denied(f, ranch(f, 'adopt', 1), /金币不足/);
    denied(f, ranch(f, 'feedAnimal'), /购买/);
    denied(f, { ...hen, qty: 2 }, /价格/);
    assert.match(book.play({ ...hen, cost: 1 }, T), /价格/);
    assert.deepEqual([p.raw, p.writes], [before, 0]);
    book.play(hen, T);
    assert.equal(book.issue, undefined);
    assert.match(book.play(hen, T), /更新/);
    assert.match(book.play(ranch(book.data.self, 'adopt'), T), /已有/);
    const fresh = new FarmBook(p, T).data.self;
    assert.deepEqual([p.writes, fresh.coins, fresh.stock, fresh.seeds, fresh.plots],
        [1, 22, f.stock, f.seeds, f.plots]);
    assert.equal(penOf(fresh, 0).owned, true);
    assert.equal(penOf(fresh, 1).owned, false);
    fresh.level = 3;
    denied(fresh, ranch(fresh, 'adopt', 1), /金币不足/);
});

test('feed never takes reserved carrots or corn, even if the confirmation predates an order', () => {
    // A level-two farm with a pre-existing hen may still start a corn recipe and adopt a cow.
    const f = cornOrder();
    f.picnic = 2;
    f.coins = 65;
    f.stock[0] = 4;
    f.stock[2] = 12;
    f.ranch = { version:1, revision:1, at:T, pens:[true,false].map(owned=>({owned,readyAt:0,stock:0})) };
    assert.ok(validFarm(f));
    act(f, ranch(f, 'adopt', 1), T);
    const early = ranch(f, 'feedAnimal', 1);
    assert.equal(spareFeed(f, 1, T), 4);
    act(f, { type: 'takeMeal', slot: dayOf(T), crop: 2 }, T);
    denied(f, early, /更新/);
    assert.deepEqual([spareFeed(f, 0, T), spareFeed(f, 1, T)], [1, 1]);
    for (const i of [0, 1]) {
        const intent = ranch(f, 'feedAnimal', i);
        denied(f, { ...intent, qty: 2 }, /投喂/);
        denied(f, intent, /更新/, midnight);
        act(f, intent, T);
        denied(f, intent, /更新/);
        denied(f, ranch(f, 'feedAnimal', i), /吃饱/);
    }
    assert.deepEqual([f.coins, f.stock[0], f.stock[2]], [0, 3, 11]);
    assert.deepEqual([penOf(f, 0).readyAt, penOf(f, 1).readyAt], [T+60000, T+180000]);
    for (const i of [0, 1]) {
        act(f, ranch(f, 'collectAnimal', i), T+180000);
        assert.equal(spareFeed(f, i, T+180000), 0);
        denied(f, ranch(f, 'feedAnimal', i), /没有多余/, T+180000);
    }
    assert.equal(spareFeed(f, 1, midnight), 3, 'only yesterday’s daily reservation expired');
    assert.ok(validFarm(f));
});

test('one feeding survives reload, matures offline only once, and can be collected independently', () => {
    const p = fixture(f => { oldBoard(f,true); f.coins = 83; f.stock[0] = 5; f.stock[2] = 1; });
    const book = new FarmBook(p, T);
    for (const i of [0, 1]) {
        book.play(ranch(book.data.self, 'adopt', i), T);
        book.play(ranch(book.data.self, 'feedAnimal', i), T);
    }
    const first = new FarmBook(p, T+59999);
    assert.equal(first.issue, undefined);
    const egg = ranch(first.data.self, 'collectAnimal');
    assert.match(first.play(egg, T+59999), /还没有/);
    assert.match(first.play(egg, T+60000), /鸡蛋/);
    assert.match(first.play(egg, T+60000), /更新/);
    assert.match(first.play(ranch(first.data.self, 'feedAnimal'), T+1), /校准/);
    assert.match(first.play(ranch(first.data.self, 'collectAnimal', 1), T+179999), /还没有/);
    const away = T + 7*86400000;
    const back = new FarmBook(p, away);
    assert.equal(p.writes, 5);
    assert.equal(penOf(back.data.self, 1).readyAt, T+180000);
    assert.match(back.play(ranch(back.data.self, 'feedAnimal', 1, away), away), /先收取/);
    const milk = ranch(back.data.self, 'collectAnimal', 1, away);
    back.play(milk, away);
    assert.match(back.play(ranch(back.data.self, 'collectAnimal', 1, away), away), /还没有/);
    assert.equal(p.writes, 6);
    const saved = new FarmBook(p, away).data.self;
    assert.deepEqual(saved.ranch.pens, [0, 1].map(() => ({ owned: true, stock: 1, readyAt: 0 })));
    assert.deepEqual([saved.stock[0], saved.stock[2], saved.coins], [4, 0, 0]);
});

test('product sales quote the entire batch, cannot replay, and never consume current production', () => {
    const f = makeFarm(T);
    oldBoard(f,true); f.coins = 83;
    f.stock[0] = 6; f.stock[2] = 3;
    for (const i of [0, 1]) act(f, ranch(f, 'adopt', i), T);
    const firstFeed = ranch(f, 'feedAnimal');
    for (const now of [T, T+180000, T+360000]) {
        for (const i of [0, 1]) {
            if (now !== T) act(f, ranch(f, 'collectAnimal', i), now);
            act(f, ranch(f, 'feedAnimal', i), now);
        }
    }
    const at = T+360000;
    for (const [i, expected] of [[0, 14], [1, 36]]) {
        const sell = ranch(f, 'sellProduct', i);
        assert.deepEqual([sell.qty, sell.cost], [2, expected]);
        denied(f, { ...sell, qty: 1 }, /更新/, at);
        denied(f, { ...sell, cost: 0 }, /更新/, at);
        act(f, sell, at);
        denied(f, sell, /更新/, at);
        denied(f, ranch(f, 'sellProduct', i), /更新/, at);
        assert.equal(penOf(f, i).readyAt, at + [60000, 180000][i]);
    }
    assert.equal(f.coins, 50);
    for (const i of [0, 1]) {
        act(f, ranch(f, 'collectAnimal', i), at+180000);
        act(f, ranch(f, 'sellProduct', i), at+180000);
    }
    assert.equal(f.coins, 75);
    f.stock[0] = 6; f.stock[2] = 3; f.coins = 0;
    denied(f, firstFeed, /更新/, at+180000);
    assert.ok(validFarm(f));
});

test('ranch actions reject visitors, changed inventory, rollback and unsafe totals without mutation', () => {
    const f = oldBoard(makeFarm(T),true), other = makeFarm(T);
    for (const type of ['adopt', 'feedAnimal', 'collectAnimal', 'sellProduct'])
        denied(f, ranch(other, type), /只能帮忙/, T, other);
    act(f, ranch(f, 'adopt'), T);
    const stale = ranch(f, 'feedAnimal');
    f.stock[0] = 4;
    denied(f, stale, /更新/);
    denied(f, ranch(f, 'feedAnimal'), /校准/, T-1);
    const max = Number.MAX_SAFE_INTEGER;
    denied(f, ranch(f, 'feedAnimal', 0, max), /校准/, max);
    act(f, ranch(f, 'feedAnimal'), T);
    act(f, ranch(f, 'collectAnimal'), T+60000);
    f.coins = max;
    denied(f, ranch(f, 'sellProduct'), /超出/, T+60000);
});

test('malformed and unknown ranch records cannot be cleared or overwritten', () => {
    const p = fixture(f => { oldBoard(f,true);act(f, ranch(f, 'adopt'), T); });
    const saved = p.raw;
    for (const corrupt of [
        f => f.ranch = null, f => f.ranch.version++, f => f.ranch.at = -1, f => f.ranch.revision = 0,
        f => f.ranch.pens.pop(), f => f.ranch.pens[1].stock++, f => f.ranch.pens[0].owned = false,
        f => f.ranch.pens[0].stock = 0.5, f => f.ranch.pens[0].readyAt = T+60001,
        f => f.ranch.collected = -1, f => f.ranch.collected = 1.5, f => f.ranch.collected = 3,
        f => f.ranch.pens.push({ owned: false, readyAt: 0, stock: 0 }),
        f => { f.ranch.revision = 1; f.ranch.pens[1].owned = true; },
    ]) {
        const payload = JSON.parse(saved);
        corrupt(payload.data.self);
        const raw = p.raw = JSON.stringify(payload);
        const broken = new FarmBook(p, T);
        assert.equal(broken.issue, 'invalid-save');
        broken.retry();
        broken.play({ type: 'daily' }, T);
        broken.refresh(midnight);
        assert.deepEqual([p.writes, p.raw], [0, raw]);
    }
});

function raise(f, i, n, now = T) {
    for (let j = 0; j < n; j++) {
        const before = husbandry(f);
        act(f, ranch(f, 'feedAnimal', i, now), now);
        assert.deepEqual(husbandry(f), before);
        now += LIVESTOCK[i].time * 1000;
        const collect = ranch(f, 'collectAnimal', i, now);
        denied(f, collect, /还没有/, now - 1);
        act(f, collect, now);
        denied(f, collect, /更新/, now);
        assert.ok(validFarm(f));
    }
    return now;
}

test('husbandry advances only on collection; each new animal requires both tracks', () => {
    const f = oldBoard(makeFarm(T),true);
    f.coins = 500; f.stock.fill(20);
    act(f, ranch(f, 'adopt'), T);
    assert.deepEqual(husbandry(f), { level: 1, xp: 0, need: 6 });
    let now = raise(f, 0, 2);
    assert.deepEqual(husbandry(f), { level: 1, xp: 4, need: 6 });
    act(f, ranch(f, 'sellProduct'), now);
    assert.deepEqual(husbandry(f), { level: 1, xp: 4, need: 6 });
    assert.deepEqual([f.level, f.xp], [3, 0]);
    const younger=structuredClone(f);
    delete younger.tasks; younger.level=1;
    denied(younger, ranch(younger, 'adopt', 2), /种植/, now);
    denied(f, ranch(f, 'adopt', 2), /畜牧/, now);
    now = raise(f, 0, 1, now);
    assert.deepEqual(husbandry(f), { level: 2, xp: 0, need: 10 });
    act(f, upgradeAction(f,'small'), now);
    const adopt = ranch(f, 'adopt', 2, now);
    denied(f, { ...adopt, cost: 94 }, /价格/, now);
    denied(f, ranch(f, 'feedAnimal', 2), /购买/, now);
    assert.equal(f.ranch.version, 1);
    act(f, adopt, now);
    assert.deepEqual([f.coins, f.ranch.version, f.ranch.pens.length], [401-40, 2, 4]);
    now = raise(f, 2, 4, now);
    assert.deepEqual(husbandry(f), { level: 2, xp: 8, need: 10 });
    const young=structuredClone(f);
    delete young.tasks; young.level=2;
    denied(young, ranch(young, 'adopt', 3), /种植/, now);
    denied(f, ranch(f, 'adopt', 3), /畜牧/, now);
    now = raise(f, 2, 1, now);
    assert.deepEqual(husbandry(f), { level: 3, xp: 0, need: 14 });
    assert.equal(now, T + 3*60000 + 5*120000);
    assert.deepEqual([f.stock[1], penOf(f, 2).stock], [15, 5]);
    assert.match(act(f, ranch(f, 'sellProduct', 2), now), /鸭蛋/);
    act(f, upgradeAction(f,'large'), now);
    act(f, ranch(f, 'adopt', 3), now);
    const woolAt = raise(f, 3, 1, now);
    assert.equal(woolAt, now + 300000);
    assert.match(act(f, ranch(f, 'sellProduct', 3), woolAt), /羊毛/);
    assert.deepEqual([f.stock[3], f.coins, f.level, f.xp], [19, 401-40+60-65-160+32, 3, 0]);
    assert.deepEqual(husbandry(f), { level: 3, xp: 2, need: 14 });
    assert.ok(validFarm(f));
});

test('a two-pen save keeps legacy stock, active timers and revision until a successful fourth-slot adoption', () => {
    const p = fixture(f => {
        f.level = 3; f.xp = 19; f.coins = 160; f.stock[0] = 12;
        f.ranch = { version: 1, revision: 35, at: T, pens: [
            { owned: true, readyAt: 0, stock: 4 }, { owned: true, readyAt: T+180000, stock: 3 },
        ] };
    });
    const raw = p.raw, book = new FarmBook(p, T);
    assert.equal(book.issue, undefined);
    assert.deepEqual(husbandry(book.data.self), { level: 1, xp: 0, need: 6 });
    assert.match(book.play(ranch(book.data.self, 'adopt', 2), T), /畜牧/);
    assert.deepEqual([p.writes, p.raw], [0, raw]);
    let now = T;
    for (let i = 0; i < 8; i++) {
        book.play(ranch(book.data.self, 'feedAnimal', 0, now), now);
        now += 60000;
        book.play(ranch(book.data.self, 'collectAnimal', 0, now), now);
    }
    const old = new FarmBook(p, now).data.self;
    assert.deepEqual([old.ranch.version, old.ranch.pens.length, old.ranch.revision, old.ranch.collected], [1, 2, 51, 8]);
    const sheep = ranch(old, 'adopt', 3, now);
    assert.match(book.play({ ...sheep, cost: 1 }, now), /价格/);
    assert.deepEqual(book.data.self, old);
    p.fault = 'reject';
    book.play(sheep, now);
    assert.equal(book.issue, 'save-failed');
    assert.deepEqual(new FarmBook(p, now).data.self, old);
    p.fault = '';
    book.retry();
    assert.match(book.play(sheep, now), /更新/);
    const f = new FarmBook(p, now).data.self;
    assert.deepEqual([f.level, f.xp, f.coins, f.ranch.version, f.ranch.revision], [3, 19, 0, 2, 52]);
    assert.deepEqual(f.ranch.pens.slice(0, 2), old.ranch.pens);
    assert.deepEqual(f.ranch.pens.map(v => v.owned), [true, true, false, true]);
    for (const edit of [
        r => r.version = 1, r => r.pens.pop(), r => r.collected = 7,
        r => r.pens[3].owned = false, r => r.collected = 999, r => delete r.collected,
    ]) {
        const bad = structuredClone(f);
        edit(bad.ranch);
        assert.equal(validFarm(bad), false);
    }
});

function kitchen(slots) {
    const f = makeFarm(T);
    oldBoard(f,true); f.coins = 300; f.stock.fill(10);
    for (const i of slots) act(f, ranch(f, 'adopt', i), T);
    return f;
}
const take = (f, now = T, i = 2) => ({ type: 'takeMeal', slot: dayOf(now), crop: dailyMenu(f, now).choices[i].id });

test('the bonus meal preserves both original options and freezes at acceptance across upgrades', () => {
    const novice = oldBoard(makeFarm(T),true);
    assert.equal(dailyMenu(novice, T).choices.length, 2);
    denied(novice, { type: 'takeMeal', slot: dayOf(T), crop: 8 }, /重新查看/);
    act(novice, take(novice, T, 1), T);
    const accepted = dailyMenu(novice, T);
    act(novice, ranch(novice, 'adopt'), T);
    assert.deepEqual(dailyMenu(novice, T), accepted, 'two-choice legacy order stays unchanged');
    assert.equal(dailyMenu(novice, midnight).choices[2].id, 6);
    const base = kitchen([]), both = kitchen([0, 1]);
    const rotation = [];
    for (let i = 0; i < 4; i++) {
        const now = T + i * 86400000, menu = dailyMenu(both, now);
        assert.deepEqual(menu.choices.slice(0, 2), dailyMenu(base, now).choices);
        rotation.push(menu.choices[2].id);
    }
    assert.deepEqual(rotation, [8, 7, 8, 6]);
    for (const i of [0, 1]) {
        const f = kitchen([i]), a = take(f);
        assert.equal(a.crop, i+6);
        act(f, a, T);
        const frozen = dailyMenu(f, T);
        assert.equal(frozen.pick, 2);
        assert.deepEqual(frozen.choices[2].needs, [{ i: i+1, qty: 2 }]);
        assert.deepEqual(frozen.choices[2].products, [{ i, qty: 1 }]);
        assert.equal(reservedProduct(f, i, T), 1);
        assert.equal(sellableProduct(f, i, T), 0);
        assert.equal(reservedStock(f, T)[i+1], 2);
        f.level = 5;
        act(f, ranch(f, 'adopt', 1-i), T);
        assert.deepEqual(dailyMenu(f, T), frozen);
        assert.ok(validFarm(f));
        const serve = { ...a, type: 'serveMeal' };
        denied(f, serve, /还不够/);
        const now = raise(f, i, 1);
        f.stock[i+1] = 1;
        denied(f, serve, /还不够/, now);
        f.stock[i+1] = 3;
        act(f, serve, now);
        assert.deepEqual([f.stock[i+1], penOf(f, i).stock, f.yard.made], [1, 0, 1]);
        assert.deepEqual(dailyMenu(f, now), { ...frozen, done: true });
        assert.ok(validFarm(f));
    }
});

test('egg and milk reservations protect sale quantities, reject stale quotes and expire at Beijing midnight', () => {
    const f = kitchen([0, 1]);
    const now = raise(f, 1, 2, raise(f, 0, 2));
    const early = ranch(f, 'sellProduct', 0, now), a = take(f, now);
    const serve = { ...a, type: 'serveMeal' };
    denied(f, a, /校准/, now-1);
    denied(f, serve, /先接/, now);
    act(f, a, now);
    denied(f, early, /更新/, now);
    denied(f, serve, /校准/, now-1);
    denied(f, serve, /日期/, midnight);
    const next = structuredClone(f);
    for (const i of [0, 1]) {
        assert.deepEqual([reservedProduct(f, i, T-86400000), reservedProduct(f, i, now), sellableProduct(f, i, now)], [1, 1, 1]);
        const sale = ranch(f, 'sellProduct', i, now);
        denied(f, { ...sale, qty: 2, cost: 2*sale.cost }, /更新/, now);
        denied(f, sale, /更新/, midnight);
        act(f, sale, now);
        assert.deepEqual([penOf(f, i).stock, sellableProduct(f, i, now)], [1, 0]);
        denied(f, ranch(f, 'sellProduct', i, now), /更新/, now);
        assert.deepEqual([reservedProduct(next, i, midnight), sellableProduct(next, i, midnight)], [0, 2]);
        act(next, ranch(next, 'sellProduct', i, midnight), midnight);
    }
    assert.ok(dailyMenu(next, now).blocked);
    denied(next, serve, /校准/, now);
    const before = f.coins;
    act(f, serve, now);
    assert.deepEqual([f.coins-before, f.xp, f.yard.made, f.ranch.collected], [66, 16, 1, 4]);
    assert.deepEqual(f.ranch.pens.map(p => p.stock), [0, 0]);
    denied(f, serve, /已完成/, now);
    assert.ok(validFarm(f));
});

test('malformed bonus orders and missing second ingredients cannot debit the first product', () => {
    const f = kitchen([0, 1]), a = take(f);
    act(f, a, T);
    const now = raise(f, 0, 1);
    denied(f, { ...a, type: 'serveMeal' }, /牛奶/, now);
    for (const edit of [
        y => delete y.sources, y => y.sources = null, y => y.sources = 4, y => y.sources = 1.5,
        y => y.rank = 1, y => y.pick = 3, y => { y.pick = -1; y.rank = 0; },
    ]) {
        const bad = structuredClone(f);
        edit(bad.yard);
        assert.equal(validFarm(bad), false);
    }
    const orphan = structuredClone(f);
    orphan.ranch.pens[1].owned = false;
    assert.equal(validFarm(orphan), false);
});

test('a new duck cannot eat reserved tomatoes; a meal level bonus cannot overflow the wallet', () => {
    const f = kitchen([0]);
    f.stock[1] = 2;
    const now = raise(f, 0, 3), a = take(f, now), serve = { ...a, type: 'serveMeal' };
    act(f, a, now+100);
    denied(f, serve, /校准/, now+99);
    act(f, upgradeAction(f,'small'), now+100);
    act(f, ranch(f, 'adopt', 2, now+100), now+100);
    assert.equal(spareFeed(f, 2, now+100), 0);
    denied(f, ranch(f, 'feedAnimal', 2, now+100), /没有多余/, now+100);
    f.xp = f.level * 18 - 1;
    f.coins = Number.MAX_SAFE_INTEGER - 46;
    denied(f, serve, /超出/, now+100);
    f.coins -= 10;
    act(f, serve, now+100);
    assert.deepEqual([f.coins, f.level, f.xp, f.stock[1], penOf(f, 0).stock], [Number.MAX_SAFE_INTEGER, 4, 11, 0, 2]);
    assert.deepEqual(husbandry(f), { level: 2, xp: 0, need: 10 });
    assert.ok(validFarm(f));
});

for (const fault of ['reject', 'uncertain']) {
    test('an egg and milk meal survives ' + fault + ' without replaying consumption or rewards', () => {
        const ready = kitchen([0, 1]), now = raise(ready, 1, 1, raise(ready, 0, 1));
        const a = take(ready, now), serve = { ...a, type: 'serveMeal' };
        act(ready, a, now);
        const p = fixture(f => Object.assign(f, ready)), book = new FarmBook(p, now);
        p.fault = fault;
        book.play(serve, now);
        assert.equal(book.issue, 'save-failed');
        assert.match(book.play(serve, now), /恢复存档/);
        p.fault = '';
        book.retry();
        assert.match(book.play(serve, now), /已完成/);
        const saved = new FarmBook(p, now).data.self;
        assert.deepEqual([saved.coins, saved.xp, saved.yard.made, saved.ranch.revision], [ready.coins+66, 16, 1, 8]);
        assert.deepEqual(saved.ranch.pens.map(p => p.stock), [0, 0]);
        assert.equal(saved.ranch.collected, 2);
        assert.equal(p.writes, fault === 'reject' ? 2 : 1);
    });

    test('ranch recovery after ' + fault + ' persists the original feeding and credits a sale once', () => {
        const p = fixture(f => { oldBoard(f,true);f.stock[0] = 4; });
        const book = new FarmBook(p, T);
        for (const [type, now] of [['adopt', T], ['feedAnimal', T], ['collectAnimal', T+60000], ['sellProduct', T+60000]]) {
            const intent = ranch(book.data.self, type);
            p.fault = fault;
            book.play(intent, now);
            assert.equal(book.issue, 'save-failed');
            assert.match(book.play(intent, now), /恢复存档/);
            p.fault = '';
            book.retry();
            assert.equal(book.issue, undefined);
            assert.match(book.play(intent, now), /更新/);
        }
        const f = new FarmBook(p, T+60000).data.self;
        assert.deepEqual([f.coins, f.ranch.revision, f.stock[0], penOf(f, 0).stock], [29, 4, 3, 0]);
        assert.equal(p.writes, fault === 'reject' ? 8 : 4);
    });
}

test('stock-only planting cannot spend the wallet when two empty plots are tapped', () => {
    const p = fixture(f => { f.seeds[0] = 1; });
    const b = new FarmBook(p, T);
    b.play(seed(0), T);
    const once = b.data;
    assert.match(b.play(seed(1), T), /补货/);
    assert.equal(b.data, once);
    assert.deepEqual([once.self.seeds[0], once.self.coins, once.self.plots[0].crop, once.self.plots[1], p.writes],
        [0, 40, 0, null, 1]);
});

test('zero-stock radish costs exactly 3 only on an explicit confirmed purchase and planting', () => {
    const p = fixture(f => { f.seeds[0] = 0; f.coins = 3; });
    const b = new FarmBook(p, T), before = p.raw;
    assert.match(b.play(seed(0), T), /补货/);
    assert.equal(p.raw, before);
    assert.equal(p.writes, 0);
    b.play(buyPlant, T);
    assert.match(b.play(buyPlant, T), /空地/);
    assert.match(b.play({ ...buyPlant, slot: 1 }, T), /金币不足/);
    const f = new FarmBook(p, T).data.self;
    assert.deepEqual([p.writes, f.seeds[0], f.coins, f.plots[0].crop, f.plots[1]], [1, 0, 0, 0, null]);
});

test('stale, locked, malformed or unaffordable purchase-and-plant intents never spend', () => {
    const f = makeFarm(T);
    denied(f, buyPlant, /已有种子/);
    f.seeds[0] = 0;
    for (const slot of [-1, 0.5, 6, '0', undefined]) denied(f, { ...buyPlant, slot }, /空地/);
    for (const crop of [-1, 1.5, CROPS.length, '0', null]) denied(f, { ...buyPlant, crop }, /种子/);
    for (const crop of [6,7]) denied(f, { ...buyPlant, crop }, /解锁/);
    for (const cost of [-1, 2, 4, '3', undefined]) denied(f, { ...buyPlant, cost }, /价格/);
    denied(f, { ...buyPlant, qty: 2 }, /一颗/);
    denied(f, { ...buyPlant, crop: 2, cost: 11 }, /解锁/);
    denied(f, buy(1, 2), /解锁/);
    f.coins = 2;
    denied(f, buyPlant, /金币不足/);
});

test('seed purchases validate quantity and total once and do not plant', () => {
    const f = makeFarm(T);
    for (const qty of [undefined, null, 0, -1, 1.5, '1', true, NaN, Infinity, MAX_SEED_BUY + 1])
        denied(f, { ...buy(1), qty }, /数量/);
    for (const cost of [undefined, -1, 3, '21', 22]) denied(f, { ...buy(7), cost }, /价格/);
    denied(f, buy(14), /金币不足/);
    f.coins = MAX_SEED_BUY * 3;
    act(f, buy(MAX_SEED_BUY), T);
    assert.deepEqual([f.coins, f.seeds[0]], [0, MAX_SEED_BUY + 6]);
    const p = port(), b = new FarmBook(p, T);
    b.play(buy(5, 1), T);
    assert.deepEqual([p.writes, b.data.self.seeds[1], b.data.self.coins], [1, 8, 10]);
    assert.ok(b.data.self.plots.every(v => v === null));
});

test('all seven plots require full stock, restocking never starts sowing', () => {
    const f = makeFarm(T);
    f.level = 2;
    f.coins = 76;
    act(f, expand(6), T);
    const sow = { type: 'sow', crop: 0 };
    denied(f, sow, /批量播种/);
    denied(f, { ...buy(7), forSow: true }, /已更新/);
    assert.deepEqual([f.seeds[0], f.coins], [6, 21]);
    f.seeds[0] = 0;
    const restock = { ...buy(7), forSow: true };
    act(f, restock, T);
    denied(f, restock, /已更新/);
    assert.deepEqual([f.seeds[0], f.coins], [7, 0]);
    assert.ok(f.plots.every(v => v === null));
    act(f, sow, T);
    assert.ok(f.plots.every(p => p?.crop === 0));
    assert.deepEqual([f.seeds[0], f.coins], [0, 0]);
});

test('insects and weeds can be cleared before or after watering without losing the other option', () => {
    const f = makeFarm(T);
    for (const [slot, trouble, sequence] of [[1, 'bug', ['water', 'bug']], [2, 'weed', ['weed', 'water']]]) {
        act(f, seed(slot), T);
        const p = f.plots[slot];
        assert.deepEqual([p.trouble, p.wet, yieldOf(p)], [trouble, false, 3]);
        act(f, { type: sequence[0], slot }, T);
        assert.equal(p.trouble, slot === 1 ? 'bug' : '');
        assert.equal(p.wet, slot === 1);
        act(f, { type: sequence[1], slot }, T);
        assert.deepEqual([p.trouble, p.wet, p.cared, p.end, yieldOf(p)], ['', true, true, T + 25500, 6]);
        denied(f, { type: 'water', slot }, /浇过/);
        denied(f, { type: trouble, slot }, /无需/);
    }
});

test('legacy farm task previews are pure, with fresh objectives and a separate gift', () => {
    const p = fixture(f => {
        oldBoard(f);f.picked = 20; f.stock[0] = 40; f.log = ['收获萝卜 ×4', '每日任务，钻石 +1'];
        delete f.ticket; delete f.picnic;
    });
    const book = new FarmBook(p, T), f = book.data.self, saved = structuredClone(f);
    const { main, daily, day, blocked } = farmTasks(f, T);
    assert.deepEqual([day, blocked, diamonds(f)], [dayOf(T), false, 0]);
    assert.deepEqual(main, { key:'grow:0:plant:radish', animal:-1, id: 1, kind: 'plant', crop: 0, count: 0, goal: 3,
        level: 1, coins: 12, xp: 6, gems: 0, claimed: false });
    assert.deepEqual(daily.map(d => [d.id, d.kind, d.count, d.goal, d.gems, d.claimed]), [
        [0, 'login', 1, 1, 1, false], [1, 'harvest', 0, 1, 2, false], [2, 'water', 0, 1, 2, false],
    ]);
    main.count = 3; daily[1].count = 1;
    assert.match(book.play(growth(1), T), /尚未完成/);
    assert.match(book.play(claim(1), T), /尚未完成/);
    assert.match(book.play(bag, T), /钻石不足/);
    assert.deepEqual(book.data.self, saved);
    assert.equal(p.writes, 0);
    book.play({ type: 'daily' }, T);
    book.play(claim(0), T);
    const opened = new FarmBook(p, T), next = opened.data.self;
    assert.deepEqual([next.coins, next.bags, next.seeds[0], next.stock[0], next.picked, diamonds(next)],
        [48, 3, 9, 40, 20, 1]);
    assert.match(opened.play({ type: 'daily' }, T), /领过/);
    assert.match(opened.play(claim(0), T), /已领取/);
    assert.equal(p.writes, 2);
});

test('only successful plantings count, including stock, single refills and full-field sowing', () => {
    const f = makeFarm(T), main = () => farmTasks(f, T).main;
    oldBoard(f);f.seeds[0] = 1;
    act(f, seed(1, 1), T);
    assert.equal(main().count, 0);
    act(f, seed(2), T);
    denied(f, seed(3), /补货/);
    assert.equal(main().count, 1);
    act(f, buyPlant, T);
    assert.equal(main().count, 2);
    denied(f, { type: 'sow', crop: 0 }, /种子/);
    act(f, { ...buy(3), forSow: true }, T);
    assert.equal(main().count, 2);
    act(f, { type: 'sow', crop: 0 }, T);
    assert.equal(main().count, 3);
    assert.equal(f.coins, 28);
    act(f, growth(1), T);
    denied(f, growth(1), /更新/);
    assert.deepEqual([f.coins, f.xp, main().id, main().count], [40, 6, 2, 0]);
    act(f, { type: 'irrigate' }, T);
    assert.deepEqual(farmTasks(f, T).daily.map(d => d.count), [1, 0, 1]);
    denied(f, { type: 'irrigate' }, /浇水/);
    act(f, { type: 'harvest', slot: 1 }, T+90000);
    assert.equal(main().count, 0, 'harvesting a tomato does not count as a radish');
    act(f, { type: 'reap' }, T+90000);
    assert.equal(main().count, 3, 'five beds cap at three, the yield is not the count');
    for (const id of [1, 0, 2]) {
        act(f, claim(id), T+90000);
        denied(f, claim(id), /已领取/, T+90000);
    }
    assert.equal(diamonds(f), 5);
    assert.equal(farmTasks(f, T).daily.every(d => d.claimed), true);
});

test('early harvests carry to the paired task after reload and midnight, once only', () => {
    const p = port(), book = new FarmBook(p, T);
    book.play({type:'sow', crop:0}, T);
    book.play({type:'reap'}, T+31000);
    const fresh = new FarmBook(p, midnight);
    assert.equal(fresh.data.self.picked, 6);
    fresh.play(growth(1, midnight), midnight);
    assert.equal(farmTasks(fresh.data.self, midnight).main.count, 3);
    fresh.play(growth(2, midnight), midnight);
    const next = new FarmBook(p, midnight).data.self;
    assert.deepEqual([next.tasks.id, next.tasks.count, next.tasks.gathered, next.stock[1]],[3,0,0,0]);
    denied(next, growth(2, midnight), /更新/, midnight);
});

test('five tours of growth goals unlock from a fresh farm with six beds and no gifted coins', () => {
    const f = makeFarm(T);
    let now = T;
    // Round one stays at six species. It earns enough XP for both crops in round two.
    let next = 1;
    const lengths = [];
    for (let round = 0; round < 5; round++) {
        const route = CROPS.filter(c => c.slot < 6 || c.level <= f.level);
        lengths.push(route.length);
        const first = next;
        for (; next < first + 2 * route.length; next++) {
            const id = next, task = farmTasks(f, now).main, { crop, goal, kind } = task;
            assert.equal(crop, route[Math.floor((id - first) / 2)].slot);
            assert.deepEqual([task.id, goal, task.count, task.level], [
                id, Math.min(6, 3 + round), 0, CROPS[crop].level,
            ]);
            assert.ok(f.level >= task.level);
            if (kind === 'plant') {
                if (goal > f.seeds[crop]) act(f, buy(goal - f.seeds[crop], crop), now);
                for (let slot = 0; slot < goal; slot++) act(f, seed(slot, crop), now);
            } else {
                assert.equal(kind, 'harvest');
                now += CROPS[crop].time * 1000;
                act(f, { type: 'reap' }, now);
            }
            assert.equal(farmTasks(f, now).main.count, goal);
            const { level, xp, coins, bags } = f, up = Number(xp + task.xp >= level * 18);
            const action = {type:'claimGrowth',slot:id,crop:dayOf(now),
                quote:'grow:'+round+':'+(id%2?'plant':'harvest')+':'+CROPS[crop].id};
            act(f, action, now);
            assert.deepEqual([f.level, f.xp, f.coins, f.bags, diamonds(f)],
                [level + up, xp + task.xp - up * level * 18, coins + task.coins + up * 10, bags + up, 0]);
            assert.ok(validFarm(f));
            denied(f, action, /更新/, now);
        }
        console.log('tour',round + 1,route.length,'tasks',next - 1,'minutes',(now - T)/60000,
            'level',f.level,'xp',f.xp,'coins',f.coins);
    }
    assert.deepEqual(lengths.slice(0, 2), [6, 8]);
    assert.equal(lengths.at(-1), CROPS.length);
    assert.ok(next > 76);
});

test('the active helper gets credit for watering, an automatic visit or theft does not count', () => {
    const p = fixture(f => { oldBoard(f);f.level = 2; f.seeds[2] = 1; });
    const book = new FarmBook(p, T);
    book.play(seed(0, 2), T);
    book.refresh(T+120000);
    assert.equal(book.data.self.plots[0].wet, true);
    const counts = () => farmTasks(book.data.self, T+120000).daily.map(d => d.count);
    assert.deepEqual(counts(), [1, 0, 0]);
    book.play({ type: 'steal', slot: 0 }, T+120000, 1);
    assert.equal(book.data.self.visits, 1);
    assert.deepEqual(counts(), [1, 0, 0]);
    book.play({ type: 'water', slot: 2 }, T+120000, 1);
    assert.deepEqual(counts(), [1, 0, 1]);
    assert.equal(teaOf(book.data).mask, 2);
    book.play(claim(2), T+120000);
    assert.equal(diamonds(new FarmBook(p, T+120000).data.self), 2);
});

test('midnight in Beijing expires unclaimed daily rewards but preserves growth, diamonds and receipts', () => {
    const f = oldBoard(makeFarm(T));
    act(f, { type: 'sow', crop: 0 }, T);
    act(f, { type: 'water', slot: 0 }, T);
    act(f, claim(0), midnight-1);
    assert.equal(farmTasks(f, midnight-1).daily[2].count, 1);
    const next = farmTasks(f,midnight);
    assert.ok(next.daily.every(d => !d.claimed && d.count === Number(d.kind==='login')));
    denied(f, claim(0), /日期已更新/, midnight);
    denied(f, growth(1), /日期已更新/, midnight);
    act(f, growth(1, midnight), midnight);
    assert.equal(farmTasks(f, T).blocked, true);
    for (const action of [claim(0), growth(2), { type: 'daily' }]) denied(f, action, /校准/, T);
    const stored = structuredClone(f.tasks.daily);
    act(f, { type: 'water', slot: 1 }, T);
    assert.deepEqual(f.tasks.daily, stored);
    act(f, { type: 'reap' }, midnight);
    const daily = farmTasks(f,midnight).daily.find(d=>d.count===d.goal);
    assert.ok(daily);
    const a={type:'claimDaily',slot:daily.id,quote:daily.key,crop:next.day};
    act(f, a, midnight);
    denied(f, a, /已领取/, midnight);
    assert.deepEqual([diamonds(f), farmTasks(f, midnight).main.count], [1+daily.gems, 3]);
    const p = fixture(x => Object.assign(x, f)), book = new FarmBook(p, midnight);
    book.refresh(midnight+86400000);
    assert.equal(farmTasks(book.data.self, midnight).blocked, true);
    assert.match(book.play(growth(2, midnight), midnight), /校准/);
    assert.equal(diamonds(new FarmBook(p, midnight).data.self), 1+daily.gems);
});

test('wrong task, forged terms, visitors and growth wallet overflow cannot issue rewards', () => {
    const f = makeFarm(T), guest = makeFarm(T);
    act(f, { type: 'sow', crop: 0 }, T);
    for (const a of [claim(0), growth(1)]) {
        for (const slot of [undefined, String(a.slot), 1.5, -1, 8]) denied(f, { ...a, slot }, /更新/);
        for (const crop of [undefined, String(a.crop), a.crop+1]) denied(f, { ...a, crop }, /更新/);
        denied(f, { ...a, gems: 100 }, /更新/);
        denied(f, { ...a, qty: 2 }, /更新/);
        denied(f, a, /只能帮忙/, T, guest);
    }
    f.xp = 12;
    f.coins = Number.MAX_SAFE_INTEGER - 12;
    denied(f, growth(1), /金币数量/);
    f.coins = 40;
    f.bags = Number.MAX_SAFE_INTEGER;
    denied(f, growth(1), /肥料数量/);
    f.bags = 0;
    act(f, growth(1), T);
    assert.deepEqual([f.level, f.xp, f.coins, f.bags], [2, 0, 62, 1]);
});

test('invalid progress, impossible claims and unknown task versions never replace player data', () => {
    for (const update of [null, { version: 2 }, { id: 0 }, { id: 3 }, { count: 4 }, { count: 0.5 },
        { gathered: -1 }, { gathered: 3 }, { day: -1 }, { day: dayOf(T)+1 }, { done: 0 }, { done: 3 }, { claimed: 2 }, { claimed: 8 },
        { gems: -1 }, { gems: 0.5 }, { gems: Number.MAX_SAFE_INTEGER }]) {
        const p = fixture(f => {
            oldBoard(f);f.tasks.claimed=1;f.tasks.gems=1;
            f.tasks = update && { ...f.tasks, ...update };
            assert.equal(validFarm(f), false);
        });
        const raw = p.raw, book = new FarmBook(p, T);
        assert.equal(book.issue, 'invalid-save');
        assert.match(book.play(claim(0), T), /恢复存档/);
        book.refresh(midnight);
        book.retry();
        assert.deepEqual([p.raw, p.writes], [raw, 0]);
    }
});

for (const fault of ['reject', 'uncertain']) {
    test('retry after ' + fault + ' preserves one growth reward, daily diamond and fertilizer transaction', () => {
        const p = fixture(f=>oldBoard(f)), book = new FarmBook(p, T);
        book.play({ type: 'sow', crop: 0 }, T);
        for (const a of [growth(1), claim(0), bag]) {
            p.fault = fault;
            book.play(a, T);
            assert.equal(book.issue, 'save-failed');
            assert.match(book.play(a, T), /恢复存档/);
            p.fault = '';
            book.retry();
            assert.equal(book.issue, undefined);
            assert.match(book.play(a, T), /更新|已领取|钻石不足/);
        }
        const f = new FarmBook(p, T).data.self;
        assert.deepEqual([f.coins, f.xp, f.bags, diamonds(f), farmTasks(f, T).main.id], [52, 6, 3, 0, 2]);
        assert.equal(JSON.parse(p.raw).revision, 11);
        assert.equal(p.writes, fault === 'uncertain' ? 4 : 7);
    });
}

test('a stale book cannot claim the same daily reward twice after reloading', () => {
    const p = fixture(f=>oldBoard(f)), first = new FarmBook(p, T), stale = new FarmBook(p, T);
    first.play(claim(0), T);
    stale.play(claim(0), T);
    assert.equal(stale.issue, 'conflict');
    stale.retry();
    assert.match(stale.play(claim(0), T), /已领取/);
    assert.deepEqual([p.writes, diamonds(stale.data.self)], [1, 1]);
});

test('fertilizer preview is pure and capped at remaining time, one bag per planting', () => {
    const f = oldBoard(makeFarm(T)), feed = { type: 'feed', slot: 0 };
    act(f, seed(0), T);
    const p = f.plots[0], before = structuredClone(f);
    assert.equal(feedAdvance(p, T), 15000);
    assert.equal(feedAdvance(p, T + 29000), 1000);
    assert.equal(feedAdvance(p, p.end), 0);
    assert.deepEqual(f, before);
    f.bags = 0;
    denied(f, feed, /补充肥料/);
    assert.equal(BAG_COST, 1);
    denied(f, bag, /钻石不足/);
    act(f, claim(0), T);
    for (const cost of [undefined, 0, 5, '1']) denied(f, { ...bag, cost }, /价格/);
    denied(f, { ...bag, qty: 2 }, /价格/);
    f.bags = Number.MAX_SAFE_INTEGER;
    denied(f, bag, /肥料数量/);
    f.bags = 0;
    act(f, bag, T);
    denied(f, bag, /钻石不足/);
    assert.deepEqual([f.coins, f.bags, diamonds(f)], [40, 1, 0]);
    act(f, feed, T);
    assert.deepEqual([f.bags, p.end, p.fed, feedAdvance(p, T)], [0, T + 15000, true, 0]);
    f.bags = 1;
    denied(f, feed, /施过/);
    act(f, seed(1), T);
    act(f, { ...feed, slot: 1 }, T + 29999);
    assert.deepEqual([f.bags, f.plots[1].end], [0, T + 29999]);
    denied(f, { ...feed, slot: 1 }, /成熟/, T + 29999);
});

test('local visitors may care for crops but cannot spend host resources or bypass guarding', () => {
    assert.equal(FARM_ORIGIN, '');
    const guest = makeFarm(T), f = makeFarm(T), dog = { type: 'dog', cost: DOG_COST };
    act(f, seed(1), T);
    for (const action of [buyPlant, buy(3), expand(6), dog, { type: 'bag', cost: BAG_COST }, { type: 'feed', slot: 1 },
        sale(f, 'sellAll'), sale(f, 'sellExtra'), { type: 'sow', crop: 0 }, { type: 'reap' }, { type: 'irrigate' }])
        denied(guest, action, /只能帮忙/, T, f);
    denied(f, { ...dog, cost: 5 }, /价格/);
    act(f, dog, T);
    assert.deepEqual([DOG_DURATION, f.dogUntil, f.coins], [3600000, T + 3600000, 10]);
    denied(f, dog, /正在看家/);
    act(guest, { type: 'water', slot: 1 }, T, f);
    act(guest, { type: 'bug', slot: 1 }, T, f);
    denied(guest, { type: 'steal', slot: 1 }, /守护/, T + DOG_DURATION - 1, f);
    act(guest, { type: 'steal', slot: 1 }, T + DOG_DURATION, f);
    assert.deepEqual([guest.stock[0], f.plots[1].taken.length], [1, 1]);
});

function cornOrder() {
    const f = makeFarm(T);
    f.level = 2;
    f.orders = 2;
    f.picnic = 3;
    f.ticket = order(f);
    f.stock[2] = 29;
    assert.ok(validFarm(f));
    return f;
}
test('29 corn with 5 reserved sell 24 at 7 coins, preserving the order and other crop groups', () => {
    const f = cornOrder();
    assert.deepEqual(reservedStock(f, T), [0, 0, 5, ...Array(CROPS.length - 3).fill(0)]);
    assert.equal(extraValue(f, T), 168);
    f.stock[1] = 4;
    const corn = sale(f, 'sellExtra', 2);
    act(f, corn, T);
    assert.deepEqual([f.stock[2], f.stock[1], f.coins], [5, 4, 208]);
    denied(f, corn, /核价/);
    denied(f, sale(f, 'sellExtra', 2), /多余/);
    act(f, sale(f, 'sellExtra'), T);
    assert.deepEqual([f.stock[2], f.stock[1], f.coins], [5, 0, 224]);
    act(f, { type: 'order', slot: 2 }, T);
    assert.equal(f.stock[2], 0);
});

test('sale confirmation is invalidated on changed quantity, reservations, order, or local date', () => {
    for (const [type, crop] of [['sell', 2], ['sellExtra', 2], ['sellExtra'], ['sellAll']]) {
        const f = cornOrder(), initial = sale(f, type, crop);
        denied(f, { ...initial, quote: undefined }, /核价/);
        denied(f, initial, /换日/, midnight);
        denied(f, { ...initial, slot: undefined }, /核价/, midnight);
        f.stock[2]++;
        denied(f, initial, /核价/);
        f.stock[2]--;
        f.orders++;
        f.ticket = order(f);
        denied(f, initial, /核价/);
        const second = sale(f, type, crop);
        act(f, { type: 'takeMeal', slot: dayOf(T), crop: dailyMenu(f, T).choices[1].id }, T);
        denied(f, second, /核价/);
        const third = sale(f, type, crop);
        f.picnic = 2;
        denied(f, third, /核价/);
    }
});

test('different confirmed sales respect the scope shown, even with reserved picnic and meal ingredients', () => {
    const f = cornOrder();
    f.picnic = 2;
    f.stock.fill(10);
    act(f, { type: 'takeMeal', slot: dayOf(T), crop: dailyMenu(f, T).choices[1].id }, T);
    assert.deepEqual(reservedStock(f, T), [3, 2, 11, ...Array(CROPS.length - 3).fill(0)]);
    const before = f.coins, value = extraValue(f, T);
    act(f, sale(f, 'sellExtra'), T);
    assert.deepEqual(f.stock, [3, 2, 10, ...Array(CROPS.length - 3).fill(0)]);
    assert.equal(f.coins, before + value);
    // The old “sell even held stock” controls cannot bypass another commitment.
    denied(f, sale(f,'sell',2), /预留/);
    denied(f, sale(f,'sellAll'), /预留/);
    assert.deepEqual(f.stock,[3,2,10,...Array(CROPS.length - 3).fill(0)]);
    assert.equal(f.coins,before+value);
});

test('six starter plots expand to twenty-five along the original level and cost curves, never a twenty-sixth', () => {
    const f = makeFarm(T);
    assert.deepEqual([f.plots.length, INITIAL_FIELDS, MAX_FIELDS], [6, 6, 25]);
    assert.equal(validFarm({ ...f, plots: Array(5).fill(null) }), false);
    for (const [idx, cost] of [55, 110, 165, 220, 275, 330, 385, 440, 495, 550,
        605, 660, 715, 770, 825, 880, 935, 990, 1045].entries()) {
        const n = f.plots.length, action = expand(n);
        assert.deepEqual([areaLevel(n), areaCost(n)], [idx + 2, cost]);
        denied(f, action, /升到/);
        if (n >= 16) assert.equal(validFarm({ ...f, plots: [...f.plots, null] }), false);
        f.level++;
        f.coins = cost - 1;
        denied(f, action, /金币不足/);
        f.coins++;
        denied(f, { ...action, slot: n - 1 }, /更新/);
        denied(f, { ...action, cost: cost - 1 }, /价格/);
        act(f, action, T);
        assert.deepEqual([f.plots.length, f.coins, f.plots[n]], [n + 1, 0, null]);
        assert.ok(validFarm(f));
    }
    f.level = 50;
    f.coins = 9999;
    denied(f, expand(25), /全部开垦/);
    assert.equal(validFarm({ ...f, plots: Array(26).fill(null) }), false);
    f.seeds[0] = 25;
    act(f, { type: 'sow', crop: 0 }, T);
    act(f, { type: 'irrigate' }, T);
    for (const [slot, p] of f.plots.entries()) {
        assert.ok(p.wet);
        if (p.trouble) act(f, { type: p.trouble, slot }, T);
    }
    act(f, { type: 'reap' }, T + 25500);
    // Nine naturally clear plots yield 5 each and sixteen treated plots yield 6.
    assert.deepEqual([f.picked, f.stock[0]], [25, 141]);
    assert.ok(f.plots.every(p => p === null));
});

function previousSave(n) {
    const { FarmBook: Previous } = require(legacy);
    const data = new Previous(port(), T).data;
    data.self.level = 20; data.self.coins = 11000;
    const p = port(JSON.stringify({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion:1,
        revision:7,appliedKeys:[],data}));
    const b = new Previous(p, T);
    assert.equal(b.issue, undefined);
    while (b.data.self.plots.length < n) {
        const before = b.data.self.plots.length;
        b.play({ type: 'expand' }, T);
        assert.equal(b.data.self.plots.length, before + 1);
    }
    for (let i = 0; i < n; i++) b.play(seed(i, i >= 6 ? 1 : 0), T + i);
    b.play({ type: 'water', slot: 0 }, T + n);
    b.play({ type: 'feed', slot: 1 }, T + n);
    b.play({ type: 'weed', slot: 2 }, T + n);
    assert.ok(b.data.self.plots.every(Boolean));
    return { p, old: b, Previous };
}

for (const [initial, limit] of [[6, 10], [9, 16], [9, 25]]) {
    test('read ' + initial + ' legacy slots in place, reopen and harvest slot ' + limit + ', block downgrade writes', () => {
        console.log('Downgrade check only:', legacy);
        const { p, old, Previous } = previousSave(initial), raw = p.raw;
        const b = new FarmBook(p, T);
        assert.equal(b.issue, undefined);
        const padded = structuredClone(old.data); padded.marketVersion=1;
        for (const farm of [padded.self,...padded.homes]) {
            assert.equal(farm.stock.length,6);
            farm.houses=makeFarm(T).houses;
            while(farm.stock.length<CROPS.length){farm.stock.push(0); farm.seeds.push(0);}
        }
        assert.deepEqual(b.data, padded);
        assert.equal(p.raw, raw);
        for (let i = initial; i < limit; i++) {
            b.play(expand(i), T + 20);
            assert.equal(b.data.self.plots.length, i + 1);
        }
        assert.deepEqual(b.data.self.plots.slice(0, initial), old.data.self.plots);
        b.play(buy(1), T + 21);
        b.play(seed(limit - 1), T + 22);
        const now = T + 30022, saved = p.raw;
        const downgraded = new Previous(p, now);
        assert.equal(downgraded.issue, 'future-schema');
        assert.match(downgraded.play({ type: 'daily' }, now), /恢复存档/);
        downgraded.retry();
        downgraded.refresh(T + 86400000);
        old.play({ type: 'daily' }, now);
        assert.equal(old.issue, 'conflict');
        old.retry();
        assert.equal(old.issue, 'future-schema');
        assert.equal(p.raw, saved);
        const reopened = new FarmBook(p, now);
        assert.deepEqual(reopened.data, b.data);
        reopened.play({ type: 'harvest', slot: limit - 1 }, now);
        const f = new FarmBook(p, now).data.self;
        assert.deepEqual([f.plots.length, f.plots[limit - 1], f.picked], [limit, null, 1]);
        assert.equal(f.stock[0], yieldOf(b.data.self.plots[limit - 1]));
    });
}

test('invalid expanded saves and later schemas remain untouched, no reset or replacement', () => {
    for (const [version, n, code] of [[1, 17, 'invalid-save'], [1, 26, 'invalid-save'],
        [1, 5, 'invalid-save'], [4, 16, 'future-schema']]) {
        const p = fixture(f => { f.plots = Array(n).fill(null); });
        const raw = p.raw = JSON.stringify({ ...JSON.parse(p.raw), schemaVersion: version });
        const b = new FarmBook(p, T);
        assert.equal(b.issue, code);
        b.play({ type: 'daily' }, T);
        b.refresh(T + 86400000);
        b.retry();
        assert.deepEqual([p.raw, p.writes], [raw, 0]);
    }
});

for (const fault of ['reject', 'uncertain']) {
    test('retry after ' + fault + ' commits exactly one purchase without double debiting', () => {
        const p = port(), b = new FarmBook(p, T);
        p.fault = fault;
        b.play(buy(7), T);
        assert.equal(b.issue, 'save-failed');
        assert.match(b.play(buy(7), T), /恢复存档/);
        p.fault = '';
        b.retry();
        assert.equal(b.issue, undefined);
        const f = new FarmBook(p, T).data.self;
        assert.deepEqual([f.seeds[0], f.coins, JSON.parse(p.raw).revision], [13, 19, 1]);
        assert.equal(p.writes, fault === 'uncertain' ? 1 : 2);
    });
}

test('concurrent purchase conflicts require explicit reload, no overwrite or duplicate visitor awards', () => {
    const p = port(), a = new FarmBook(p, T), b = new FarmBook(p, T);
    a.play(buy(4), T);
    b.play(buy(5), T);
    assert.equal(b.issue, 'conflict');
    assert.deepEqual(JSON.parse(p.raw).data, a.data);
    b.retry();
    assert.deepEqual(b.data, a.data);
    b.play({ type: 'water', slot: 2 }, T, 1);
    const saved = p.raw;
    assert.equal(teaOf(b.data).mask, 2);
    assert.match(b.play({ type: 'water', slot: 2 }, T, 1), /浇过/);
    assert.equal(p.raw, saved);
    assert.equal(new FarmBook(p, T).data.self.xp, 1);
});

const { FarmLens, PICNIC_SITE, picnicVisible, PAINT_ORDER, signsVisible, hostVisible } = current('FarmLens');

test('nine beds restore the diagonal 62 × 38 projection and the old plot IDs', () => {
    const lens = new FarmLens();
    lens.setCount(9);
    const ids = [[0, 2, 5], [1, 4, 7], [3, 6, 8]];
    ids.forEach((row, i) => row.forEach((id, j) => {
        assert.deepEqual(lens.center(id), { x: (j - i) * 62, y: 48 - (i + j) * 38 });
    }));
    assert.equal(lens.at(lens.center(9)), 9);
    lens.toggle();
    drag(lens, -20, 104);
    const deed = lens.center(9);
    lens.setCount(10);
    assert.equal(lens.zoom, 1.2);
    assert.ok(Math.hypot(lens.center(9).x-deed.x, lens.center(9).y-deed.y) < 1e-8);
    assert.equal(lens.at(deed), 9);
    assert.equal(lens.at(lens.center(10)), 10);
    assert.equal(lens.at(lens.center(11)), null);
});

test('expanded land paints once per bed, back to front, with the original 3 × 3 neighbors', () => {
    const lens = new FarmLens();
    lens.setCount(MAX_FIELDS);
    assert.equal(lens.grid.cells.length, MAX_FIELDS);
    assert.deepEqual(PAINT_ORDER.slice().sort((a, b) => a - b), Array.from(lens.grid.cells.keys()));
    const rows = [...new Set(PAINT_ORDER.map(i => lens.center(i).y))].map(y =>
        PAINT_ORDER.filter(i => lens.center(i).y === y));
    assert.deepEqual(rows, [[0], [1,2], [3,4,5], [15,6,7,9], [24,14,8,10,16], [23,13,11,17],
        [22,12,18], [21,19], [20]]);
    const edge = { x: -20, y: 50 };
    assert.equal(lens.at(edge), 0);
    assert.equal(lens.at(edge, i => i === 1), 1);
    lens.setCount(16);
    const tip = { x: -27, y: 44 };
    assert.equal(lens.at(tip), 0);
    assert.equal(lens.at(tip, i => i === 1), 1);
    lens.toggle();
    drag(lens, -30, 70);
    const deed = lens.center(16);
    assert.equal(lens.at(deed), 16);
    lens.setCount(17);
    assert.equal(lens.zoom, 1.2);
    assert.ok(Math.hypot(lens.center(16).x-deed.x, lens.center(16).y-deed.y) < 1e-8);
    assert.equal(lens.at(deed), 16);
    assert.equal(lens.at(lens.center(17)), 17);
    assert.equal(lens.at(lens.center(18)), null);
});

function drag(lens, x, y) {
    lens.start({ x: 0, y: 0 });
    lens.move({ x, y });
    lens.clear();
}
function checkBeds(lens) {
    const { cells, half, rise } = lens.grid;
    const count = cells.length;
    for (let i = 0; i < count; i++) {
        const a = lens.center(i);
        const actual = i <= lens.count ? i : null;
        const at = (x, y) => lens.at({ x: a.x + x * lens.zoom, y: a.y + y * lens.zoom });
        assert.equal(at(0, 0), actual, 'slot ' + i);
        for (const d of [-1, 1]) {
            assert.equal(at(d * (half - 1), 0), actual);
            assert.equal(at(0, d * (rise - 1)), actual);
            assert.equal(at(d * (half + 1), 0), null);
            assert.equal(at(0, d * (rise + 1)), null);
            assert.equal(at(d * half * .7, rise * .35), null);
        }
        for (let j = 0; j < i; j++) {
            const dx = cells[j].x - cells[i].x, dy = cells[j].y - cells[i].y;
            if (Math.abs(dx) === half+4 && Math.abs(dy) === rise+3)
                assert.equal(at(dx/2, dy/2), null, 'gap ' + i + '/' + j);
        }
    }
}

for (let count = INITIAL_FIELDS; count <= MAX_FIELDS; count++) {
    test(count + ' beds keep corners and gaps aligned after zoom, pan and recentering', () => {
        const lens = new FarmLens();
        lens.setCount(count);
        for (const zoom of [1, 1.2]) {
            if (zoom !== lens.zoom) lens.toggle();
            assert.equal(lens.zoom, zoom);
            checkBeds(lens);
            const anchor = lens.y;
            drag(lens, -35, 67);
            assert.deepEqual([lens.x, lens.y], [-35, anchor+67]);
            checkBeds(lens);
            drag(lens, 66, -800);
            const { cells, front, rise } = lens.grid;
            assert.ok(lens.y + (cells[front].y - rise - 6) * zoom >= -189.01);
            checkBeds(lens);
            lens.reset();
            assert.deepEqual([lens.count, lens.x, lens.y, lens.zoom], [count, 0, 0, 1]);
            checkBeds(lens);
        }
    });
}

test('each diamond accepts a 44-unit circle even at the front or sides', () => {
    for (const count of [6, 9, 16, 17, 25]) for (const zoom of [1, 1.2]) for (let i = 0; i < count; i++) {
        const lens = new FarmLens();
        lens.setCount(count);
        if (zoom > 1) lens.toggle();
        drag(lens, -48 * Math.sign(lens.center(i).x), (count > 16 ? 57 : 56) - lens.y);
        const { x, y } = lens.center(i);
        assert.ok(Math.abs(x) + 22 <= 160 && Math.abs(y) + 22 <= 150);
        for (let angle = 0; angle < Math.PI * 2; angle += .04)
            assert.equal(lens.at({ x: x + 22*Math.cos(angle), y: y + 22*Math.sin(angle) }), i);
    }
});

test('village signs stay out of the HUD', () => {
    assert.equal(signsVisible(111, 1.2), false);
    assert.equal(hostVisible(111, 1.2), false);
    assert.equal(hostVisible(0, 1.2), true);
});

test('seven units are tap slop, returning after a longer drag stays disqualified, reset cancels the anchor', () => {
    const lens = new FarmLens();
    lens.count = MAX_FIELDS;
    for (const zoom of [1, 1.2]) {
        if (zoom > 1) lens.toggle();
        const start = lens.center(8), base = lens.y;
        lens.start(start);
        lens.move({ x: start.x + 7, y: start.y });
        assert.deepEqual([lens.moved, lens.x, lens.y], [false, 0, base]);
        lens.move({ x: start.x + 5, y: start.y + 5 });
        assert.deepEqual([lens.moved, lens.x, lens.y], [true, 5, base+5]);
        lens.move(start);
        assert.deepEqual([lens.moved, lens.x, lens.y], [true, 0, base]);
        lens.move({ x: 10000, y: -10000 });
        assert.ok(lens.x > 0 && lens.x < 160 && lens.y < 40 && lens.y > -100);
        lens.reset();
        lens.move({ x: -100, y: 200 });
        assert.deepEqual([lens.moved, lens.x, lens.y, lens.zoom], [false, 0, 0, 1]);
    }
});

test('buildings and picnic table follow the world camera independently of plot count', () => {
    const lens = new FarmLens();
    lens.count = INITIAL_FIELDS;
    for (const zoom of [1, 1.2]) {
        lens.reset();
        if (zoom > 1) lens.toggle();
        drag(lens, 18, 27);
        const at = (x, y) => lens.at({ x: lens.x + x * zoom, y: lens.y + y * zoom });
        assert.equal(at(-106, 115), 'stock');
        assert.equal(at(118, 115), 'shop');
        assert.equal(at(0, 120), 'host');
        assert.equal(at(-45, 120), 'picnic');
        assert.equal(picnicVisible(lens.y, zoom), false);
        const { x, y, scale } = PICNIC_SITE;
        assert.ok(y + 101 * scale < -310, 'star lights must stay below the stream');
        drag(lens, -12, 183);
        assert.equal(picnicVisible(lens.y, zoom), true);
        assert.equal(at(x, y), null);
        assert.equal(at(118, 115), null);
        lens.picnicStage = 1;
        assert.equal(at(x - 110 * scale, y + 60 * scale), null, 'empty seat on grass');
        assert.equal(at(x + 110 * scale, y + 10 * scale), null);
        assert.equal(at(x, y + 60 * scale), null, 'no invisible fixed seat over the moving guest');
        assert.equal(at(x + 118 * scale, y - 40 * scale), 'cloth', 'blanket opens its own samples');
        lens.picnicStage = 2;
        assert.equal(at(x - 52 * scale, y + 40 * scale), null);
        assert.equal(at(x + 43 * scale, y + 20 * scale), null);
        assert.equal(at(x - 110 * scale, y + 40 * scale), null);
        lens.picnicStage = 3;
        assert.equal(at(x, y), null);
        assert.equal(at(x + 65 * scale, y - 53 * scale), 'picnic', 'basket');
        assert.equal(at(-54, -263), null, 'the fish and the old table are not a button');
        assert.equal(at(x + 145 * scale, y), null);
        if (zoom > 1) assert.equal(at(x, y - 88 * scale), null, 'behind the bottom bar');
        drag(lens, 57, 190);
        assert.equal(at(x - 86 * scale, y + 48 * scale), null, 'no fixed rabbit seat');
        assert.equal(at(x + 118 * scale, y - 78 * scale), 'cloth', 'tablecloth');
        assert.equal(at(x, y - 98 * scale), null);
        lens.picnicStage = null;
        checkBeds(lens);
    }
});

test('river furniture follows each lens and never covers the blanket or fields', () => {
    const l = new FarmLens();
    l.setCount(MAX_FIELDS);
    l.picnicStage = 3;
    l.showYard(false);
    const at = (x, y) => l.at({ x: l.x + x * l.zoom, y: l.y + y * l.zoom });
    assert.equal(at(-116, -378), null);
    assert.equal(at(104, -378), null);
    l.decorMask = 6;
    for (const zoom of [1, 1.2, 1.3]) {
        if (zoom === 1.2) l.toggle();
        if (zoom === 1.3) l.showYard(true);
        assert.equal(l.zoom, zoom);
        assert.equal(at(-116, -378), 'trellis');
        assert.equal(at(104, -378), 'lantern');
        assert.equal(at(-75, -426), 'cloth');
        assert.equal(at(130, -321), null);
        for (let i = 0; i < MAX_FIELDS; i++) assert.equal(l.at(l.center(i)), i);
    }
    l.reset();
    assert.equal(at(-116, -378), null, 'hidden under navigation');
    assert.equal(at(104, -378), null);
});

const { ingredient, ingredientButton, kitchenPlan } = current('FarmIngredients');

test('the kitchen waits for actual milk and eggs despite abundant carrots and tomatoes', () => {
    const f = kitchen([0, 1]), meal = dailyMenu(f, T).choices[2];
    act(f, take(f), T);
    const plan = now => kitchenPlan(f, meal, now);
    assert.deepEqual(plan(T).rows, []);
    assert.equal(plan(T).ready, false);
    assert.equal(plan(T).nextProduct.step, 'feed');
    for (const i of [0, 1]) act(f, ranch(f, 'feedAnimal', i), T);
    assert.deepEqual(plan(T).products.map(p => p.step), ['making', 'making']);
    assert.equal(plan(T+60000).nextProduct.step, 'collect');
    act(f, ranch(f, 'collectAnimal'), T+60000);
    assert.equal(plan(T+60000).nextProduct.i, 1);
    assert.equal(plan(T+180000).ready, false);
    act(f, ranch(f, 'collectAnimal', 1), T+180000);
    const before = structuredClone(f);
    assert.equal(plan(T+180000).ready, true);
    assert.equal(plan(T+180000).nextProduct, undefined);
    assert.deepEqual(f, before);
});

test('the earliest matching planting wins without sowing, charging, or mutating the farm', () => {
    const f = makeFarm(T);
    const need = { i: 0, qty: 3 };
    f.seeds[0] = 0;
    f.plots[1] = { ...sproutForKitchen(0), end: T + 1234 };
    f.plots[5] = { ...sproutForKitchen(0), end: T + 550 };
    const snapshot = structuredClone(f);
    assert.equal(ingredient(f, need, T).step, 'growing');
    assert.equal(ingredient(f, need, T).slot, 5);
    const ripe = ingredient(f, need, T + 550);
    assert.equal(ripe.step, 'gather');
    assert.equal(ripe.slot, 5);
    assert.equal(ingredientButton(ripe, T + 550), '去收萝卜');
    assert.deepEqual(f, snapshot);
});

function sproutForKitchen(crop) {
    return { crop, start: T - 1000, end: T + 5000, wet: false, fed: false, trouble: '', taken: [], cared: false };
}

test('a missing ingredient still growing on the last plot never suggests buying more', () => {
    const f = makeFarm(T);
    f.level = 20;
    f.plots = Array(25).fill(null);
    f.plots[24] = sproutForKitchen(3);
    const meal = { needs: [{ i: 3, qty: 3 }, { i: 0, qty: 2 }] };
    assert.equal(kitchenPlan(f, meal, T).next.step, 'sow');
    assert.equal(kitchenPlan(f, meal, T).next.i, 0);
    f.plots[7] = { ...sproutForKitchen(0), end: T };
    const mixed = kitchenPlan(f, meal, T);
    assert.equal(mixed.next.slot, 7);
    assert.equal(mixed.waiting.slot, 24);
    assert.equal(mixed.unsown, 0);
    assert.equal(kitchenPlan(f, meal, T + 5000).waiting, undefined);
    f.stock[0] = 2;
    assert.equal(kitchenPlan(f,meal,T).next.slot,7,'the first picnic already holds three carrots');
    f.stock[0] = 5;
    assert.equal(kitchenPlan(f, meal, T).next.slot, 24);
    f.stock[3] = 3;
    assert.equal(kitchenPlan(f, meal, T).next, undefined);
});

test('locked crops and full plots offer a real next step without spending anything', () => {
    const f = makeFarm(T);
    const corn = { i: 2, qty: 3 };
    assert.equal(ingredient(f, corn, T).step, 'locked');
    f.level = 2;
    f.plots = Array.from({ length: 6 }, () => sproutForKitchen(1));
    f.plots[4].end = T + 400;
    const wait = ingredient(f, corn, T);
    assert.equal(wait.step, 'space');
    assert.equal(wait.slot, 4);
    assert.equal(ingredientButton(wait, T), '看最早成熟的田');
    assert.equal(ingredientButton(wait, T + 400), '先去收获腾地');
    f.plots[1] = null;
    assert.equal(ingredient(f, corn, T).step, 'sow');
});

test('shared picnic and omelette compete only below six tomatoes, without double counting the first ticket', () => {
    const f = kitchen([0]);
    act(f, { type: 'order', slot: 0 }, T);
    act(f, take(f), T);
    for (const count of [4, 5, 6]) {
        f.stock[1] = count;
        assert.equal(reservedStock(f, T)[1], 6);
        for (const kind of ['order', 'picnic', 'serveMeal']) {
            const preview = deliveryImpact(f, kind, T);
            assert.deepEqual(preview, count === 6 ? null : {
                name: kind === 'serveMeal' ? '番茄炒蛋' : '野餐单',
                names: [kind === 'serveMeal' ? '野餐单' : '番茄炒蛋'],
                deficits: [{ i: 1, qty: 6 - count }],
            });
        }
        assert.equal(deliveryImpact(f, 'order', midnight), null);
    }
});
