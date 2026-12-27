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
    if (id === './FarmCore' || id === './FarmBook')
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
    LIVESTOCK, penOf, spareFeed, ranchQuote,
    areaLevel, areaCost, feedAdvance, order, reservedStock, extraValue, saleQuote, dailyMenu, dayOf, yieldOf } = current('FarmCore');
const { FarmBook, validFarm, teaOf } = current('FarmBook');
const { FARM_ORIGIN } = current('FarmOnline');
console.log('Save store:', store);

const T = Date.UTC(2026, 0, 1, 12), midnight = Date.UTC(2026, 0, 1, 16);
const seed = (slot, crop = 0) => ({ type: 'plant', slot, crop });
const buy = (qty, crop = 0) => ({ type: 'buy', qty, crop, cost: CROPS[crop].cost * qty });
const buyPlant = { type: 'buyPlant', slot: 0, crop: 0, cost: 3 };
const expand = slot => ({ type: 'expand', slot, cost: areaCost(slot) });
const sale = (f, type, crop) => ({ type, crop, slot: dayOf(T), quote: saleQuote(f, T) });
function denied(f, a, reason, now = T, target) {
    const before = structuredClone([f, target]);
    assert.throws(() => act(f, a, now, target), reason);
    assert.deepEqual([f, target], before);
}
function port(raw) {
    return {
        raw, fault: '', writes: 0,
        read(key) { assert.equal(key, 'naiwa.garden.local:save'); return this.raw; },
        write(key, text) {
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
    return port(JSON.stringify({ formatVersion: 1, namespace: 'naiwa.garden.local', schemaVersion: 1,
        revision: 7, appliedKeys: [], data }));
}

function ranch(f, type, slot = 0, now = T) {
    const animal = LIVESTOCK[slot], qty = penOf(f, slot).stock;
    const terms = type === 'adopt' ? { cost: animal.cost } : type === 'feedAnimal' ? { qty: 1 } :
        type === 'sellProduct' ? { qty, cost: animal.sell * qty } : {};
    return { type, slot, quote: ranchQuote(f, slot, now), ...terms };
}

test('a legacy visit and rejected purchases do not initialize the ranch or charge anything', () => {
    const p = fixture(f => { delete f.ticket; delete f.picnic; });
    const before = p.raw, book = new FarmBook(p, T), f = book.data.self, hen = ranch(f, 'adopt');
    assert.deepEqual(penOf(f, 0), { owned: false, readyAt: 0, stock: 0 });
    assert.equal(spareFeed(f, 0, T), 0);
    assert.equal(f.ranch, undefined);
    for (const slot of [-1, 0.5, 2, '0', undefined]) denied(f, { ...hen, slot }, /牧场动物/);
    denied(f, { ...hen, quote: undefined }, /更新/);
    denied(f, { ...hen, slot: 1 }, /更新/);
    denied(f, ranch(f, 'adopt', 1), /解锁/);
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
    fresh.level = 2;
    denied(fresh, ranch(fresh, 'adopt', 1), /金币不足/);
});

test('feed never takes reserved carrots or corn, even if the confirmation predates an order', () => {
    const f = cornOrder();
    f.picnic = 2;
    f.coins = 83;
    f.stock[0] = 4;
    f.stock[2] = 12;
    act(f, ranch(f, 'adopt', 0), T);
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
    const p = fixture(f => { f.level = 2; f.coins = 83; f.stock[0] = 5; f.stock[2] = 1; });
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
    f.level = 2; f.coins = 83;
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
    const f = makeFarm(T), other = makeFarm(T);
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
    const p = fixture(f => { act(f, ranch(f, 'adopt'), T); });
    const saved = p.raw;
    for (const corrupt of [
        f => f.ranch = null, f => f.ranch.version++, f => f.ranch.at = -1, f => f.ranch.revision = 0,
        f => f.ranch.pens.pop(), f => f.ranch.pens[1].stock++, f => f.ranch.pens[0].owned = false,
        f => f.ranch.pens[0].stock = 0.5, f => f.ranch.pens[0].readyAt = T+60001,
        f => { f.ranch.revision = 2; f.ranch.pens[1].owned = true; },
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

for (const fault of ['reject', 'uncertain']) {
    test('ranch recovery after ' + fault + ' persists the original feeding and credits a sale once', () => {
        const p = fixture(f => { f.stock[0] = 4; });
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
    for (const crop of [-1, 1.5, 6, '0', null]) denied(f, { ...buyPlant, crop }, /种子/);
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

test('fertilizer preview is pure and capped at remaining time, one bag per planting', () => {
    const f = makeFarm(T), feed = { type: 'feed', slot: 0 };
    act(f, seed(0), T);
    const p = f.plots[0], before = structuredClone(f);
    assert.equal(feedAdvance(p, T), 15000);
    assert.equal(feedAdvance(p, T + 29000), 1000);
    assert.equal(feedAdvance(p, p.end), 0);
    assert.deepEqual(f, before);
    f.bags = 0;
    denied(f, feed, /补充肥料/);
    act(f, { type: 'bag', cost: BAG_COST }, T);
    assert.deepEqual([f.coins, f.bags], [35, 1]);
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
    assert.deepEqual(reservedStock(f, T), [0, 0, 5, 0, 0, 0]);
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
    assert.deepEqual(reservedStock(f, T), [3, 2, 11, 0, 0, 0]);
    const before = f.coins, value = extraValue(f, T);
    act(f, sale(f, 'sellExtra'), T);
    assert.deepEqual(f.stock, [3, 2, 10, 0, 0, 0]);
    assert.equal(f.coins, before + value);
    act(f, sale(f, 'sell', 2), T);
    assert.deepEqual(f.stock, [3, 2, 0, 0, 0, 0]);
    assert.equal(f.coins, before + value + 70);
    act(f, sale(f, 'sellAll'), T);
    assert.equal(f.coins, before + value + 84);
    assert.ok(f.stock.every(n => n === 0));
});

test('six starter plots expand to sixteen with the original level and cost curves, never a seventeenth', () => {
    const f = makeFarm(T);
    assert.deepEqual([f.plots.length, INITIAL_FIELDS, MAX_FIELDS], [6, 6, 16]);
    assert.equal(validFarm({ ...f, plots: Array(5).fill(null) }), false);
    for (const [idx, cost] of [55, 110, 165, 220, 275, 330, 385, 440, 495, 550].entries()) {
        const n = f.plots.length, action = expand(n);
        assert.deepEqual([areaLevel(n), areaCost(n)], [idx + 2, cost]);
        denied(f, action, /升到/);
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
    denied(f, expand(16), /全部开垦/);
    assert.equal(validFarm({ ...f, plots: Array(17).fill(null) }), false);
    f.seeds[0] = 16;
    act(f, { type: 'sow', crop: 0 }, T);
    act(f, { type: 'irrigate' }, T);
    for (const [slot, p] of f.plots.entries()) {
        assert.ok(p.wet);
        if (p.trouble) act(f, { type: p.trouble, slot }, T);
    }
    act(f, { type: 'reap' }, T + 25500);
    // Six naturally clear plots yield 5 each and ten treated plots yield 6.
    assert.deepEqual([f.picked, f.stock[0]], [16, 90]);
    assert.ok(f.plots.every(p => p === null));
});

function previousSave(n) {
    const { FarmBook: Previous } = require(legacy);
    const p = fixture(f => { f.level = 11; f.coins = 5000; });
    const b = new Previous(p, T);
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

for (const [initial, limit] of [[6, 10], [9, 16]]) {
    test('read ' + initial + ' legacy slots in place, reopen and harvest slot ' + limit + ', block downgrade writes', () => {
        console.log('Downgrade check only:', legacy);
        const { p, old, Previous } = previousSave(initial), raw = p.raw;
        const b = new FarmBook(p, T);
        assert.equal(b.issue, undefined);
        assert.deepEqual(b.data, old.data);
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
        assert.equal(downgraded.issue, 'invalid-save');
        assert.match(downgraded.play({ type: 'daily' }, now), /恢复存档/);
        downgraded.retry();
        downgraded.refresh(T + 86400000);
        old.play({ type: 'daily' }, now);
        assert.equal(old.issue, 'conflict');
        old.retry();
        assert.equal(old.issue, 'invalid-save');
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
    for (const [version, n, code] of [[1, 17, 'invalid-save'], [1, 5, 'invalid-save'], [2, 16, 'future-schema']]) {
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
    assert.deepEqual(rows, [[0], [1,2], [3,4,5], [15,6,7,9], [14,8,10], [13,11], [12]]);
    const tip = { x: -27, y: 44 };
    assert.equal(lens.at(tip), 0);
    assert.equal(lens.at(tip, i => i === 1), 1);
});

function drag(lens, x, y) {
    lens.start({ x: 0, y: 0 });
    lens.move({ x, y });
    lens.clear();
}
function checkBeds(lens) {
    const { cells, half, rise, large } = lens.grid;
    const count = large ? MAX_FIELDS : 10;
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
            const { cells, large, rise } = lens.grid;
            assert.ok(lens.y + (cells[large ? 12 : 8].y - rise - 6) * zoom >= -189.01);
            checkBeds(lens);
            lens.reset();
            assert.deepEqual([lens.count, lens.x, lens.y, lens.zoom], [count, 0, 0, 1]);
            checkBeds(lens);
        }
    });
}

test('each diamond accepts a 44-unit circle even at the front or sides', () => {
    for (const count of [6, 9, 16]) for (const zoom of [1, 1.2]) for (let i = 0; i < count; i++) {
        const lens = new FarmLens();
        lens.setCount(count);
        if (zoom > 1) lens.toggle();
        drag(lens, -48 * Math.sign(lens.center(i).x), 56 - lens.y);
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
        assert.equal(at(x, y + 60 * scale), 'picnic', 'first guest');
        assert.equal(at(x + 118 * scale, y - 40 * scale), 'picnic', 'corner by the first guest');
        lens.picnicStage = 2;
        assert.equal(at(x - 52 * scale, y + 40 * scale), 'picnic');
        assert.equal(at(x + 43 * scale, y + 20 * scale), 'picnic');
        assert.equal(at(x - 110 * scale, y + 40 * scale), null);
        lens.picnicStage = 3;
        assert.equal(at(x, y), 'picnic');
        assert.equal(at(-54, -263), null, 'the fish and the old table are not a button');
        assert.equal(at(x + 145 * scale, y), null);
        if (zoom > 1) assert.equal(at(x, y - 88 * scale), null, 'behind the bottom bar');
        drag(lens, 57, 190);
        assert.equal(at(x - 86 * scale, y + 48 * scale), 'picnic', 'rabbit');
        assert.equal(at(x + 118 * scale, y - 78 * scale), 'picnic', 'tablecloth');
        assert.equal(at(x, y - 98 * scale), null);
        lens.picnicStage = null;
        checkBeds(lens);
    }
});

test('river furniture follows each lens and never covers the blanket or fields', () => {
    const l = new FarmLens();
    l.setCount(16);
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
        assert.equal(at(-75, -426), 'picnic');
        assert.equal(at(130, -321), null);
        for (let i = 0; i < 16; i++) assert.equal(l.at(l.center(i)), i);
    }
    l.reset();
    assert.equal(at(-116, -378), null, 'hidden under navigation');
    assert.equal(at(104, -378), null);
});

const { ingredient, ingredientButton, kitchenPlan } = current('FarmIngredients');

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
    f.level = 11;
    f.plots = Array(16).fill(null);
    f.plots[15] = sproutForKitchen(3);
    const meal = { needs: [{ i: 3, qty: 3 }, { i: 0, qty: 2 }] };
    assert.equal(kitchenPlan(f, meal, T).next.step, 'sow');
    assert.equal(kitchenPlan(f, meal, T).next.i, 0);
    f.plots[7] = { ...sproutForKitchen(0), end: T };
    const mixed = kitchenPlan(f, meal, T);
    assert.equal(mixed.next.slot, 7);
    assert.equal(mixed.waiting.slot, 15);
    assert.equal(mixed.unsown, 0);
    assert.equal(kitchenPlan(f, meal, T + 5000).waiting, undefined);
    f.stock[0] = 2;
    assert.equal(kitchenPlan(f, meal, T).next.slot, 15);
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
