'use strict';
// Run under Node 24. Import the active Cocos rules and the real storage adapter,
// with isolated memory backing. No development snapshot or production storage.
const test = require('node:test');
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
registerHooks({ resolve(id, context, next) {
    if (/^\.\/Farm\w+$/.test(id))
        return { shortCircuit: true, url: new URL(id + '.ts', context.parentURL).href };
    return next(id, context);
} });
const {
    act, CROPS, LIVESTOCK, makeFarm, dayOf, farmTasks, husbandry, ranchOpen, ranchQuote,
    penOf, reservedStock, reservedProduct, spareFeed, availableUnlocks, dailyMenu,
} = require('../assets/scripts/physics-v2/FarmCore.ts');
const { FarmBook, validFarm } = require('../assets/scripts/physics-v2/FarmBook.ts');

const T = Date.UTC(2026, 0, 1, 1); // 09:00 Beijing.
const nextDay = Date.UTC(2026, 0, 1, 16);
const minute = 60000;
const copy = structuredClone;
const enter = { type: 'enterTasks' };
const claim = (type, t, at) => ({ type, slot: t.id, crop: dayOf(at), quote: t.key });
const herd = (f, at, animal, kind) => farmTasks(f, at).herd.find(t => t.kind === kind && t.animal === animal);
const mainClaim = (f, at) => claim('claimGrowth', farmTasks(f, at).main, at);
function ranch(f, at, type, slot = 0) {
    const terms = type === 'adopt' ? { cost: LIVESTOCK[slot].cost } : type === 'feedAnimal' ? { qty: 1 } : {};
    return { type, slot, quote: ranchQuote(f, slot, at), ...terms };
}
function play(f, at, action) {
    const msg = act(f, action, at);
    assert.ok(validFarm(f), 'save remains valid after ' + action.type);
    return msg;
}
function deny(f, at, action, message, other) {
    const before = copy([f, other]);
    assert.throws(() => act(f, action, at, other), message);
    assert.deepEqual([f, other], before);
}
function memory(raw) {
    return {
        raw, fault: '', writes: 0,
        read(key) { assert.equal(key, 'naiwa.garden.local:save'); return this.raw; },
        write(key, text) {
            assert.equal(key, 'naiwa.garden.local:save');
            this.writes++;
            if (this.fault === 'reject') return false;
            this.raw = text;
            if (this.fault === 'uncertain') throw Error('interrupted acknowledgement');
            return true;
        },
    };
}
function store(self) {
    const data = new FarmBook(memory(), T).data;
    data.self = self;
    return memory(JSON.stringify({ formatVersion: 1, namespace: 'naiwa.garden.local', schemaVersion: 1,
        revision: 7, appliedKeys: [], data }));
}
function oldTasks(id = 8, count = 3, gathered = 0) {
    const f = makeFarm(T);
    delete f.seedId;
    f.picked = 45;
    f.level = 6;
    f.coins = 420;
    f.yard = { day: dayOf(T), pick: -1, rank: 0, done: false, made: 0, owned: [0, 0, 0], styles: [0, 0, 0] };
    f.tasks = { version: 1, id, count, gathered, day: dayOf(T), done: 1, claimed: 0, gems: 0 };
    return f;
}
function oldRanch(owners, collected, ready = [], stock = []) {
    const f = makeFarm(T);
    delete f.seedId;
    f.level = 5;
    f.coins = 900;
    f.stock.fill(40);
    const starter = owners.every(i => i < 2);
    const pens = LIVESTOCK.slice(0, starter ? 2 : 4).map((a, i) =>
        ({ owned: owners.includes(i), readyAt: ready[i] || 0, stock: stock[i] || 0 }));
    f.ranch = { version: starter ? 1 : 2, pens, at: T,
        revision: owners.length + 2 * Math.max(collected || 0, stock.reduce((s, n) => s + n, 0)) + ready.filter(Boolean).length };
    if (collected !== undefined) f.ranch.collected = collected;
    assert.ok(validFarm(f));
    return f;
}

// Earn all seeds and levels through player actions. Wait actual crop durations;
// do not shorten timers with water or fertilizer, skip a reward or edit a save.
function tour(f, end, carry = false) {
    let now = T;
    play(f, now, enter);
    for (let id = 1; id <= end; id += 2) {
        const t = farmTasks(f, now).main;
        assert.equal(t.id, id);
        assert.equal(t.kind, 'plant');
        const qty = t.goal - f.seeds[t.crop];
        if (qty > 0) play(f, now, { type: 'buy', crop: t.crop, qty, cost: qty * CROPS[t.crop].cost });
        for (let slot = 0; slot < t.goal; slot++) play(f, now, { type: 'plant', slot, crop: t.crop });
        if (!carry || id !== 7) play(f, now, mainClaim(f, now));
        now += CROPS[t.crop].time * 1000;
        for (let slot = 0; slot < t.goal; slot++) {
            if (id === 7 && slot === t.goal - 1) {
                assert.equal(ranchOpen(f), false);
                assert.equal(availableUnlocks(f).some(u => u.kind === 'animal' || u.id === 'pasture'), false);
                for (const a of LIVESTOCK) deny(f, now, ranch(f, now, 'adopt', a.slot), /草莓/);
            }
            play(f, now, { type: 'harvest', slot });
        }
        if (carry && id === 7) {
            assert.equal(f.tasks.gathered, 3);
            assert.equal(ranchOpen(f), false);
            const p = store(f), recovered = new FarmBook(p, now);
            recovered.play(mainClaim(f, now), now);
            const loaded = new FarmBook(p, now);
            assert.equal(loaded.issue, undefined);
            Object.assign(f, loaded.data.self);
        }
        const harvest = farmTasks(f, now).main;
        assert.deepEqual([harvest.id, harvest.count, harvest.goal], [id + 1, t.goal, t.goal]);
        assert.equal(ranchOpen(f), id >= 7);
        if (id + 1 < end) play(f, now, mainClaim(f, now));
    }
    return now;
}

for (const carry of [false, true]) {
    test('the strawberry milestone opens before claim 8, carried harvests = ' + carry, () => {
        const f = makeFarm(T), at = tour(f, 8, carry);
        assert.equal(at, T + 22 * minute);
        assert.equal(f.ranch, undefined);
        const board = farmTasks(f, at);
        assert.equal(board.herd.length, 0);
        assert.equal(board.recommended, null);
        assert.equal(availableUnlocks(f).some(u => u.id === 'pasture'), true);
        assert.equal(availableUnlocks(f).some(u => u.id === 'hen'), true);
        const gold = f.coins, eighth = mainClaim(f, at);
        play(f, at, ranch(f, at, 'adopt'));
        assert.equal(f.coins, gold - 18);
        assert.deepEqual(farmTasks(f, at).daily, board.daily);
        assert.equal(penOf(f, 0).readyAt, 0);
        play(f, at, eighth);
        deny(f, at, eighth, /更新/);
        assert.equal(f.tasks.id, 9);
        assert.ok(ranchOpen(f));
        assert.equal(farmTasks(f, at).herd.length, 2);
    });
}
test('level-three legacy player can bank strawberry reward before pumpkin unlock', () => {
    const f = oldTasks(8, 3);
    f.level = 3;
    f.xp = 0;
    f.picked = 12;
    assert.ok(validFarm(f));
    const quote = mainClaim(f, T);
    play(f, T, quote);
    assert.equal(f.level, 3);
    assert.equal(f.tasks.id, 9);
    assert.equal(farmTasks(f, T).main.level, 4);
    const b = new FarmBook(store(f), T);
    assert.ok(ranchOpen(b.data.self));
    assert.deepEqual(b.data.self.tasks, f.tasks);
    deny(f, T, quote, /更新/);
});
test('sixty plant goals advance without any animal purchases', () => {
    const f = makeFarm(T), at = tour(f, 60);
    play(f, at, mainClaim(f, at));
    assert.equal(f.tasks.id, 61);
    assert.equal(f.ranch, undefined);
    assert.ok(ranchOpen(f));
    assert.ok(farmTasks(f, at).daily.every(d => d.animal < 0));
});

for (const [id, count, unlocked] of [[8, 2, false], [8, 3, true], [9, 0, true], [13, 1, true]]) {
    test('old growth save ' + id + ' at ' + count + ' keeps its milestone and current objective', () => {
        const f = oldTasks(id, count), p = store(f), raw = p.raw, b = new FarmBook(p, T);
        const before = farmTasks(f, T).main;
        assert.equal(p.raw, raw);
        assert.equal(ranchOpen(b.data.self), unlocked);
        b.refresh(T);
        assert.equal(b.issue, undefined);
        const saved = new FarmBook(p, T).data.self;
        assert.deepEqual(farmTasks(saved, T).main, before);
        assert.equal(saved.tasks.version, 2);
        assert.equal(ranchOpen(saved), unlocked);
        assert.equal(saved.ranch, undefined);
        play(saved, nextDay, enter);
        assert.equal(ranchOpen(saved), unlocked);
    });
}

test('day one, single hen: level 2 after 2 cycles, level 3 after 6, crops advance in parallel', () => {
    const f = makeFarm(T), start = tour(f, 8);
    play(f, start, mainClaim(f, start));
    play(f, start, ranch(f, start, 'adopt'));
    assert.ok(spareFeed(f, 0, start) >= 6);
    const next = farmTasks(f, start).main;
    assert.equal(CROPS[next.crop].id, 'pumpkin');
    play(f, start, { type: 'buyPlant', slot: 0, crop: next.crop, cost: CROPS[next.crop].cost });
    const rank = [f.level, f.xp], gems = f.tasks.gems;
    let now = start;
    const reached = [];
    for (let n = 1; n <= 6; n++) {
        const prior = husbandry(f).level;
        for (const kind of ['feedAnimal', 'collectAnimal']) {
            if (kind === 'collectAnimal') now = penOf(f, 0).readyAt;
            play(f, now, ranch(f, now, kind));
            const job = herd(f, now, 0, kind);
            if (job.count === job.goal) play(f, now, claim('claimHerd', job, now));
        }
        if (n === 1) assert.deepEqual(husbandry(f), { level: 1, xp: 4, need: 6 });
        const current = husbandry(f);
        if (current.level !== prior) reached.push([current.level, n, (now - start) / minute]);
        assert.equal(f.tasks.gems, gems);
        assert.equal(f.ranch.collected, n);
        assert.deepEqual([f.level, f.xp], rank);
        assert.equal(f.tasks.count, 1);
    }
    assert.deepEqual(reached, [[2, 2, 2], [3, 6, 6]]);
    assert.equal(f.tasks.bonusXp, 6);
    assert.equal(f.plots[0].crop, next.crop);
});

for (const [collected, level] of [[3, 2], [8, 3]]) {
    test('no tasks: a level ' + level + ' herd keeps stock, clocks and production count', () => {
        const old = oldRanch([0, 1, 2, ...(level === 3 ? [3] : [])], collected,
            [T + minute, T + 3 * minute], [2, 1]);
        const p = store(old), b = new FarmBook(p, T);
        assert.deepEqual(b.data.self, old);
        b.refresh(T);
        const f = new FarmBook(p, T).data.self;
        assert.deepEqual(f.ranch, old.ranch);
        assert.deepEqual(husbandry(f), { level, xp: 0, need: level === 2 ? 10 : 14 });
        assert.deepEqual([f.tasks.bonusXp, f.tasks.herd, ranchOpen(f)], [0, {}, true]);
        assert.ok(farmTasks(f, T).herd.every(t => t.count === 0));
        assert.equal(farmTasks(f, T).main.id, 1);
    });
}
test('a cow-only save can collect first, even without historical feeding or task records', () => {
    const old = oldRanch([1], undefined, [0, T + minute], [0, 6]);
    const p = store(old), b = new FarmBook(p, T);
    b.refresh(T);
    const waiting = copy(b.data.self);
    assert.equal(husbandry(waiting).xp, 0);
    deny(waiting, T, ranch(waiting, T, 'collectAnimal', 1), /收取/);
    const at = T + minute;
    assert.equal(farmTasks(waiting, at).recommended.kind, 'collectAnimal');
    assert.ok(farmTasks(waiting, at).herd.every(t => t.count === 0));
    b.play(ranch(waiting, at, 'collectAnimal', 1), at);
    const f = new FarmBook(p, at).data.self;
    assert.equal(penOf(f, 1).stock, 7);
    assert.equal(f.ranch.collected, 1);
    assert.equal(herd(f, at, 1, 'feedAnimal').count, 0);
    play(f, at, claim('claimHerd', herd(f, at, 1, 'collectAnimal'), at));
    assert.equal(husbandry(f).xp, 3);
    play(f, at, ranch(f, at, 'feedAnimal', 1));
    assert.equal(f.tasks.herd.cow.feedAnimal.count, 1);
    assert.equal(f.tasks.herd.cow.collectAnimal.count, 1);
});

test('buying the cow first supports independent 3-minute milk and uninterrupted planting', () => {
    const f = oldTasks(9, 0);
    f.stock[2] = 1;
    play(f, T, ranch(f, T, 'adopt', 1));
    assert.equal(penOf(f, 0).owned, false);
    assert.equal(farmTasks(f, T).recommended.animal, 1);
    play(f, T, ranch(f, T, 'feedAnimal', 1));
    deny(f, T + 3 * minute - 1, ranch(f, T, 'collectAnimal', 1), /收取/);
    play(f, T + 3 * minute, ranch(f, T, 'collectAnimal', 1));
    assert.equal(penOf(f, 1).stock, 1);
    assert.ok(farmTasks(f, T).herd.every(t => t.count === 1));
    assert.equal(f.tasks.id, 9);
});

for (const a of LIVESTOCK) {
    test(a.id + ': retain all unclaimed milestones, then pay each feed and collection only once', () => {
        const slot = a.slot, f = oldRanch([0, 1, 2, 3], 8);
        const other = makeFarm(T);
        let at = T;
        deny(f, at, ranch(f, at, 'feedAnimal', slot), /帮忙/, other);
        const startStock = f.stock[a.feed], gold = f.coins;
        for (let n = 1; n <= 15; n++) {
            const food = ranch(f, at, 'feedAnimal', slot);
            play(f, at, food);
            deny(f, at, food, /更新/);
            assert.equal(f.stock[a.feed], startStock - n);
            at += a.time * 1000;
            assert.equal(penOf(f, slot).readyAt, at);
            assert.equal(penOf(f, slot).stock, n - 1);
            const take = ranch(f, at, 'collectAnimal', slot);
            play(f, at, take);
            deny(f, at, take, /更新/);
            assert.equal(penOf(f, slot).stock, n);
        }
        assert.equal(f.tasks.bonusXp, 0);
        assert.deepEqual(Object.keys(f.tasks.herd), [a.id]);
        const ledger = copy(f.ranch), p = store(f);
        const b = new FarmBook(p, at);
        assert.equal(b.issue, undefined);
        const seen = new Set();
        for (const goal of [1, 3, 6, 10, 15]) {
            for (const kind of ['collectAnimal', 'feedAnimal']) {
                const t = herd(b.data.self, at, slot, kind);
                assert.deepEqual([t.goal, t.count, t.coins, t.xp, t.gems], [goal, goal, 5, 1, 0]);
                const req = claim('claimHerd', t, at);
                assert.ok(!seen.has(t.key));
                seen.add(t.key);
                b.play(req, at);
                const once = p.raw;
                assert.match(b.play(req, at), /更新/);
                assert.equal(p.raw, once);
                const next = b.data.self;
                assert.deepEqual(next.ranch, ledger);
                assert.deepEqual([next.coins, next.tasks.gems, next.tasks.bonusXp, next.xp, next.level],
                    [gold + 5 * seen.size, 0, seen.size, f.xp, f.level]);
                assert.equal(next.tasks.herd[a.id][kind].count, 15);
            }
        }
        const restored = new FarmBook(p, at).data.self;
        assert.deepEqual(restored.ranch, ledger);
        const next = herd(restored, at, slot, 'feedAnimal');
        assert.deepEqual([next.goal, next.count], [20, 15]);
        deny(restored, at, claim('claimHerd', next, at), /尚未/);
        assert.equal(herd(restored, at, slot, 'collectAnimal').goal, 20);
    });
}

function findDaily(kind, f = oldRanch([0], 0), slot = 0) {
    // Choose an actual deterministic draw, without injecting a fabricated objective.
    for (let seed = 0; seed < 128; seed++) {
        f.seedId = seed;
        if (farmTasks(f, T).daily.some(t => t.kind === kind && t.animal === slot)) return f;
    }
    assert.fail('Daily must be reachable: ' + kind);
}
for (const kind of ['feedAnimal', 'collectAnimal']) {
    test(kind + ': one event earns independent daily and growth credit without minting crops or product', () => {
        const f = findDaily(kind), before = farmTasks(f, T).daily;
        const day = before.find(t => t.kind === kind);
        const backup = copy(f);
        deny(f, T, ranch(f, T, 'collectAnimal'), /收取/);
        assert.deepEqual(backup, f);
        play(f, T, ranch(f, T, 'feedAnimal'));
        assert.deepEqual(farmTasks(f, T).daily.map(t => t.key), before.map(t => t.key));
        const now = T + minute;
        play(f, now, ranch(f, now, 'collectAnimal'));
        const snapshot = copy(f.ranch), start = f.coins;
        const growth = claim('claimHerd', herd(f, now, 0, kind), now), daily = claim('claimDaily', day, now);
        deny(f, now, { ...growth, slot: 1 }, /更新/);
        deny(f, now, { ...growth, quote: growth.quote + '0' }, /更新/);
        deny(f, now, { ...daily, quote: growth.quote }, /更新/);
        deny(f, now, { ...growth, type: 'claimGrowth' }, /更新/);
        deny(f, now, { ...daily, xp: 10 }, /更新/);
        deny(f, now, { ...growth, cost: 100 }, /更新/);
        play(f, now, daily);
        assert.deepEqual([f.tasks.gems, f.tasks.bonusXp, f.tasks.dailyXp, f.coins], [day.gems, 1, 1, start]);
        deny(f, now, daily, /领取/);
        play(f, now, growth);
        deny(f, now, growth, /更新/);
        assert.deepEqual([f.tasks.gems, f.tasks.bonusXp, f.xp, f.coins], [day.gems, 2, 0, start + 5]);
        assert.deepEqual(f.ranch, snapshot);
        assert.equal(f.tasks.count, 0);
        const copyOfGems = f.tasks.gems;
        play(f, now, { type: 'bag', qty: 1, cost: 1 });
        assert.equal(f.tasks.gems, copyOfGems - 1);
        assert.equal(f.tasks.bonusXp, 2);
    });
}

test('old completed masks are preserved, then expire without reclaiming yesterday or replaying a stale button', () => {
    const old = oldTasks(7, 3, 2);
    Object.assign(old.tasks, { done: 7, claimed: 3, gems: 3 });
    old.day = dayOf(T);
    const p = store(old), b = new FarmBook(p, T);
    b.refresh(T);
    const f = b.data.self;
    assert.equal(b.issue, undefined);
    const daily = farmTasks(f, T).daily;
    assert.deepEqual(daily.map(d => [d.kind, d.count, d.claimed]), [
        ['login', 1, true], ['harvest', 1, true], ['water', 1, false],
    ]);
    const before = p.raw;
    b.refresh(T + 1);
    assert.equal(p.raw, before);
    const water = claim('claimDaily', daily[2], T);
    assert.match(b.play(claim('claimDaily', daily[0], T), T), /已领取/);
    assert.match(b.play(claim('claimDaily', daily[1], T), T), /已领取/);
    assert.match(b.play(water, nextDay), /日期/);
    assert.equal(p.raw, before);
    b.play(water, T);
    assert.equal(b.data.self.tasks.gems, 5);
    b.refresh(nextDay);
    const refreshed = p.raw;
    assert.equal(b.data.self.tasks.day, dayOf(nextDay));
    assert.equal(b.data.self.tasks.daily.length, 3);
    assert.ok(b.data.self.tasks.daily.every(d => !d.claimed));
    assert.equal(b.data.self.tasks.gathered, 2);
    assert.match(b.play(water, nextDay), /日期/);
    assert.match(b.play(water, T), /校准/);
    assert.match(b.play({ ...water, crop: dayOf(nextDay) }, nextDay), /更新/);
    assert.equal(p.raw, refreshed);
    const backup = new FarmBook(p, T);
    backup.refresh(T);
    assert.equal(p.raw, refreshed);
    assert.ok(farmTasks(backup.data.self, T).blocked);
});

test('rollback during old save migration preserves a real eighth harvest without crediting the wrong daily', () => {
    const f = oldTasks(8, 2), prior = T - 86400000;
    f.plots[0] = { start: prior - 900000, end: prior, crop: 3, wet: false, fed: false,
        cared: false, trouble: '', taken: [] };
    assert.ok(validFarm(f));
    play(f, prior, { type: 'harvest', slot: 0 });
    assert.ok(ranchOpen(f));
    assert.equal(f.tasks.count, 3);
    assert.equal(f.tasks.day, dayOf(T));
    assert.equal(farmTasks(f, T).daily[1].count, 0);
    deny(f, prior, mainClaim(f, prior), /校准/);
});

test('today’s herd is fixed before adoption, tomorrow’s first successful action uses the new board', () => {
    const f = oldTasks();
    f.stock[2] = 1;
    play(f, T, enter);
    const dayOne = copy(f.tasks.daily);
    play(f, T, ranch(f, T, 'adopt', 1));
    assert.deepEqual(f.tasks.daily, dayOne);
    assert.equal(herd(f, T, 1, 'feedAnimal').count, 0);
    play(f, nextDay - minute, ranch(f, nextDay - minute, 'feedAnimal', 1));
    const first = farmTasks(f, nextDay).daily;
    assert.ok(first.some(d => d.kind === 'collectAnimal' && d.animal === 1));
    const at = penOf(f, 1).readyAt;
    deny(f, nextDay, ranch(f, nextDay, 'collectAnimal', 1), /收取/);
    assert.equal(f.tasks.day, dayOf(T));
    play(f, at, ranch(f, at, 'collectAnimal', 1));
    assert.equal(f.tasks.day, dayOf(at));
    assert.equal(herd(f, at, 1, 'feedAnimal').count, 1);
    assert.equal(herd(f, at, 1, 'collectAnimal').count, 1);
    const second = farmTasks(f, at).daily;
    assert.deepEqual(second.map(t => t.key), first.map(t => t.key));
    assert.equal(second.find(t => t.animal === 1).count, 1);
});

test('ranch experience can cross a rank on claim, with the order, meal and production revision unchanged', () => {
    const f = oldRanch([0], 2, [0], [1]);
    f.stock[0] = reservedStock(f, T)[0] + 1;
    findDaily('feedAnimal', f);
    const meal = dailyMenu(f, T).choices.find(d => d.products);
    play(f, T, { type: 'takeMeal', slot: dayOf(T), crop: meal.id });
    assert.equal(reservedProduct(f, 0, T), 1);
    assert.equal(spareFeed(f, 0, T), 1);
    play(f, T, ranch(f, T, 'feedAnimal'));
    play(f, T, claim('claimHerd', herd(f, T, 0, 'feedAnimal'), T));
    assert.equal(husbandry(f).xp, 5);
    const before = copy([f.stock, f.ranch, f.yard, f.ticket, f.level, f.xp, f.coins]);
    const d = farmTasks(f, T).daily.find(d => d.kind === 'feedAnimal');
    assert.ok(d);
    const daily = claim('claimDaily', d, T);
    play(f, T, daily);
    assert.deepEqual(husbandry(f), { level: 2, xp: 0, need: 10 });
    assert.ok(availableUnlocks(f).some(item => item.id === 'duck'));
    deny(f, T, daily, /领取/);
    assert.deepEqual([f.stock, f.ranch, f.yard, f.ticket, f.level, f.xp, f.coins], before);
    assert.equal(reservedProduct(f, 0, T), 1);
    assert.equal(f.ranch.collected, 2);
    play(f, T + minute, ranch(f, T + minute, 'collectAnimal'));
    assert.equal(spareFeed(f, 0, T + minute), 0);
    deny(f, T + minute, ranch(f, T + minute, 'feedAnimal'), /多余/);
    const resume = copy(f.tasks);
    const sale = ranch(f, T + minute, 'sellProduct');
    play(f, T + minute, { ...sale, qty: 1, cost: LIVESTOCK[0].sell });
    assert.deepEqual(f.tasks, resume);
    assert.equal(f.ranch.pens[0].stock, 1);
});

for (const fault of ['reject', 'uncertain']) {
    test('recover ' + fault + ' without replaying feeding, collection, herd coins or diamonds', () => {
        const f = findDaily('feedAnimal'), p = store(f), b = new FarmBook(p, T);
        const before = copy(f);
        function interrupted(a, at) {
            const pending = copy(b.data.self);
            play(pending, at, a);
            const raw = p.raw;
            p.fault = fault;
            b.play(a, at);
            assert.equal(b.issue, 'save-failed');
            // The adapter holds the whole unacknowledged snapshot in memory and blocks play.
            assert.deepEqual(b.data.self, pending);
            if (fault === 'reject') assert.equal(p.raw, raw);
            else assert.deepEqual(JSON.parse(p.raw).data.self, pending);
            assert.match(b.play(a, at), /恢复存档/);
            p.fault = '';
            b.retry();
            assert.equal(b.issue, undefined);
            const once = p.raw;
            assert.match(b.play(a, at), /更新|已领取/);
            assert.equal(p.raw, once);
            assert.deepEqual(new FarmBook(p, at).data.self, b.data.self);
        }
        const at = T + minute;
        interrupted(ranch(f, T, 'feedAnimal'), T);
        interrupted(ranch(b.data.self, at, 'collectAnimal'), at);
        const daily = farmTasks(b.data.self, at).daily.find(t => t.kind === 'feedAnimal');
        interrupted(claim('claimDaily', daily, at), at);
        for (const kind of ['collectAnimal', 'feedAnimal'])
            interrupted(claim('claimHerd', herd(b.data.self, at, 0, kind), at), at);
        const saved = b.data.self;
        assert.equal(p.writes, fault === 'reject' ? 10 : 5);
        assert.equal(saved.stock[0], before.stock[0] - 1);
        assert.deepEqual([saved.ranch.revision, saved.ranch.collected, saved.ranch.pens[0].stock], [3, 1, 1]);
        assert.deepEqual([saved.tasks.bonusXp, saved.tasks.gems, saved.coins], [3, daily.gems, before.coins + 10]);
    });
}

test('two readers cannot both claim a collection milestone', () => {
    const f = oldRanch([0], 0, [T]);
    play(f, T, ranch(f, T, 'collectAnimal'));
    const p = store(f), current = new FarmBook(p, T), stale = new FarmBook(p, T);
    const a = claim('claimHerd', herd(f, T, 0, 'collectAnimal'), T);
    current.play(a, T);
    const once = p.raw;
    stale.play(a, T);
    assert.equal(stale.issue, 'conflict');
    stale.retry();
    assert.match(stale.play(a, T), /更新/);
    assert.equal(p.raw, once);
    assert.equal(stale.data.self.coins, f.coins + 5);
    assert.equal(stale.data.self.tasks.bonusXp, 1);
});

test('unknown or damaged task records block writes, including automatic refresh and retry', () => {
    const good = findDaily('feedAnimal');
    play(good, T, ranch(good, T, 'feedAnimal'));
    for (const breakIt of [
        t => t.version++, t => t.daily.pop(), t => t.daily[0].gems++,
        t => t.daily[1].kind = 'future', t => t.daily[2].goal = 0, t => t.daily[1].key += '-other',
        t => t.daily[0].count = 100, t => t.bonusXp++, t => t.herd.hen.feedAnimal.paid = 20,
        t => t.herd.hen.collectAnimal.count = 20, t => t.herd.unknown = t.herd.hen,
    ]) {
        const f = copy(good);
        breakIt(f.tasks);
        const p = store(f), raw = p.raw, b = new FarmBook(p, T);
        assert.equal(b.issue, 'invalid-save');
        b.refresh(nextDay);
        b.play(enter, nextDay);
        b.retry();
        assert.equal(p.writes, 0);
        assert.equal(p.raw, raw);
    }
});

for (const spec of LIVESTOCK) {
    test(spec.id + ': draw and complete both daily actions using only available feed or a pending product', () => {
        const slot = spec.slot, owners = slot > 1 ? [0, slot] : [slot];
        for (const kind of ['feedAnimal', 'collectAnimal']) {
            const pending = [];
            if (kind === 'collectAnimal') pending[slot] = T + 1000;
            const f = oldRanch(owners, 8, pending);
            f.stock.fill(0);
            const food = spec.feed;
            const stock = reservedStock(f, T)[food] + Number(kind === 'feedAnimal');
            f.stock[food] = stock;
            findDaily(kind, f, slot);
            const before = farmTasks(f, T);
            const objective = before.daily.find(t => t.animal === slot && t.kind === kind);
            assert.ok(objective);
            assert.equal(objective.goal, 1);
            assert.equal(objective.xp, 1);
            play(f, T, enter);
            const at = T + 1000;
            play(f, at, ranch(f, at, kind, slot));
            assert.equal(f.stock[food], reservedStock(f, at)[food]);
            assert.equal(herd(f, at, slot, kind).count, 1);
            const req = claim('claimDaily', objective, at);
            play(f, at, req);
            deny(f, at, req, /领取/);
            assert.equal(f.tasks.bonusXp, 1);
            assert.equal(f.tasks.gems, objective.gems);
            assert.equal(f.ranch.collected, 8 + Number(kind === 'collectAnimal'));
        }
    });
}
