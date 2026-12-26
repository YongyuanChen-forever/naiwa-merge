'use strict';
// Run with Node 24: node --test farm-tests.cjs
// Explicit, deterministic server time. No WeChat, network or player storage.
const test = require('node:test');
const assert = require('node:assert/strict');
const { CROPS, makeFarm, act, areaCost, nextXp, dayOf, yieldOf, order } = require('./FarmCore.ts');
const T = Date.UTC(2026, 0, 1, 12);
const fresh = () => makeFarm(T);
const plant = (farm, slot = 0, crop = 0, now = T) => {
    act(farm, { type: 'plant', slot, crop }, now);
    return farm.plots[slot];
};
// A rejected action must leave both farms unchanged, even before persistence.
function denied(self, action, reason, at = T, target, code = '邻居甲') {
    const before = structuredClone([self, target]);
    assert.throws(() => act(self, action, at, target, code), reason);
    assert.deepEqual([self, target], before);
}

test('new farms own their initial plots, seed stacks and storage independently', () => {
    const a = fresh(), b = fresh();
    assert.deepEqual([a.level, a.xp, a.coins, a.bags, a.picked, a.visits, a.orders], [1, 0, 40, 2, 0, 0, 0]);
    assert.deepEqual(a.seeds, [6, 3, 0, 0, 0, 0]);
    assert.deepEqual(a.stock, Array(CROPS.length).fill(0));
    assert.deepEqual(a.plots, Array(6).fill(null));
    plant(a);
    act(a, { type: 'daily' }, T);
    assert.deepEqual(b, fresh());
});

test('daily gift refreshes at midnight UTC+8, once per date, without credit on clock rollback', () => {
    const f = fresh(), midnight = Date.UTC(2026, 0, 1, 16);
    assert.equal(dayOf(midnight - 1) + 1, dayOf(midnight));
    act(f, { type: 'daily' }, midnight - 1);
    assert.deepEqual([f.seeds[0], f.bags, f.coins], [9, 3, 48]);
    denied(f, { type: 'daily' }, /已领过/, midnight - 1);
    act(f, { type: 'daily' }, midnight);
    assert.deepEqual([f.seeds[0], f.bags, f.coins], [12, 4, 56]);
    denied(f, { type: 'daily' }, /已领过/, midnight - 86400000);
    denied(f, { type: 'daily' }, /已领过/, midnight + 86399999);
});

test('seed gate, stock-first planting, exact auto-purchase price and nonnegative wallet', () => {
    const f = fresh();
    denied(f, { type: 'buy', crop: 2 }, /解锁/);
    f.seeds[2] = 1;
    denied(f, { type: 'plant', slot: 0, crop: 2 }, /解锁/);
    act(f, { type: 'buy', crop: 1 }, T);
    assert.deepEqual([f.coins, f.seeds[1]], [34, 4]);
    plant(f, 0, 1);
    assert.deepEqual([f.coins, f.seeds[1]], [34, 3]);
    denied(f, { type: 'plant', slot: 0, crop: 0 }, /空地/);
    f.seeds[1] = 0;
    f.coins = CROPS[1].cost;
    plant(f, 1, 1);
    assert.deepEqual([f.coins, f.seeds[1]], [0, 0]);
    for (const a of [{ type: 'buy', crop: 1 }, { type: 'plant', slot: 2, crop: 1 }, { type: 'bag' }, { type: 'dog' }])
        denied(f, a, /金币不足/);
});

for (const [crop, c] of CROPS.entries()) {
    test(c.name + ' persists through absence, matures at the exact deadline and pays once', () => {
        const f = fresh();
        f.level = c.level;
        f.seeds[crop] = 1;
        const p = plant(f, 0, crop);
        const when = T + c.time * 1000;
        assert.deepEqual([p.start, p.end, p.crop], [T, when, crop]);
        const restored = JSON.parse(JSON.stringify(f));
        denied(restored, { type: 'harvest', slot: 0 }, /没成熟/, when - 1);
        for (const type of ['water', 'feed', 'weed', 'bug'])
            denied(restored, { type, slot: 0 }, /已经成熟/, when);
        act(restored, { type: 'harvest', slot: 0 }, when);
        const n = p.trouble ? 3 : 4;
        assert.deepEqual([restored.stock[crop], restored.picked, restored.xp, restored.plots[0]], [n, 1, c.xp, null]);
        denied(restored, { type: 'harvest', slot: 0 }, /没有作物/, when + 1);
        act(restored, { type: 'sell', crop }, when + 1);
        assert.deepEqual([restored.coins, restored.stock[crop]], [40 + n * c.sell, 0]);
        denied(restored, { type: 'sell', crop }, /仓库里没有/, when + 1);
    });
}

test('watering and fertilizer shorten original growth once each, respect the present, and consume one bag', () => {
    const f = fresh(), p = plant(f);
    f.bags = 0;
    denied(f, { type: 'feed', slot: 0 }, /补充肥料/);
    act(f, { type: 'bag' }, T);
    assert.deepEqual([f.bags, f.coins], [1, 35]);
    act(f, { type: 'water', slot: 0 }, T + 1);
    assert.equal(p.end, T + 25500);
    denied(f, { type: 'water', slot: 0 }, /浇过/, T + 2);
    act(f, { type: 'feed', slot: 0 }, T + 3);
    assert.deepEqual([p.end, f.bags, f.xp, yieldOf(p)], [T + 10500, 0, 2, 5]);
    denied(f, { type: 'feed', slot: 0 }, /施过/, T + 4);
    const q = plant(f, 1, 0, T + 5), near = q.end - 1;
    act(f, { type: 'water', slot: 1 }, near);
    assert.equal(q.end, near);
    act(f, { type: 'harvest', slot: 1 }, near);
    assert.equal(f.stock[0], 4);
});

test('a neighbor may water, remove bugs and weeds once, including under dog protection', () => {
    const owner = fresh(), guest = fresh();
    const bugs = plant(owner, 1), weeds = plant(owner, 2);
    assert.deepEqual([bugs.trouble, weeds.trouble, yieldOf(bugs)], ['bug', 'weed', 3]);
    act(owner, { type: 'dog' }, T);
    denied(guest, { type: 'weed', slot: 1 }, /无需处理/, T, owner);
    for (const [type, slot] of [['bug', 1], ['weed', 2], ['water', 1]]) {
        act(guest, { type, slot }, T, owner, '邻居甲');
        denied(guest, { type, slot }, /无需处理|浇过/, T, owner, '邻居乙');
    }
    assert.deepEqual([yieldOf(bugs), yieldOf(weeds), owner.xp, guest.xp], [6, 5, 0, 3]);
    assert.equal(owner.log.filter(s => s.includes('邻居甲')).length, 3);
    assert.equal(guest.log.length, 3);
    act(owner, { type: 'harvest', slot: 1 }, bugs.end);
    assert.equal(owner.stock[0], 6);
});

test('a guest cannot spend, sell, harvest, fertilize, expand or claim the host’s daily reward', () => {
    const owner = fresh(), guest = fresh();
    plant(owner);
    owner.stock[0] = 9;
    owner.level = 5;
    owner.coins = 500;
    for (const type of ['daily', 'dog', 'bag', 'expand', 'order', 'sellAll', 'sell', 'buy', 'plant', 'harvest', 'feed', 'unknown'])
        denied(guest, { type, slot: 0, crop: 0 }, /只能帮忙或摘菜/, T + 30000, owner);
    denied(owner, { type: 'steal', slot: 0 }, /邻居家/, T + 30000);
});

test('dog protection expires exactly at one hour and never takes a double payment', () => {
    const owner = fresh(), guest = fresh(), p = plant(owner), steal = { type: 'steal', slot: 0 };
    denied(guest, steal, /没成熟/, p.end - 1, owner);
    act(owner, { type: 'dog' }, T);
    assert.deepEqual([owner.coins, owner.dogUntil], [10, T + 3600000]);
    denied(owner, { type: 'dog' }, /正在看家/, owner.dogUntil - 1);
    denied(guest, steal, /守护/, owner.dogUntil - 1, owner);
    act(guest, steal, owner.dogUntil, owner, '邻居甲');
    assert.deepEqual([guest.stock[0], guest.xp, guest.visits], [1, 1, 1]);
    assert.match(owner.log[0], /邻居甲/);
});

test('one pick per guest per planting, at most two guests and two produce reserved for the owner', () => {
    const owner = fresh(), a = fresh(), b = fresh(), c = fresh();
    const p = plant(owner), q = plant(owner, 1), now = p.end;
    const steal = { type: 'steal', slot: 0 };
    act(a, steal, now, owner, '甲');
    denied(a, steal, /摘过/, now, owner, '甲');
    act(b, steal, now, owner, '乙');
    denied(c, steal, /留给主人/, now, owner, '丙');
    assert.deepEqual(p.taken, ['甲', '乙']);
    act(owner, { type: 'harvest', slot: 0 }, now);
    assert.deepEqual([owner.stock[0], a.stock[0], b.stock[0], c.stock[0]], [2, 1, 1, 0]);
    act(a, { type: 'steal', slot: 1 }, now, owner, '甲');
    assert.equal(yieldOf(q), 2);
    denied(b, { type: 'steal', slot: 1 }, /留给主人/, now, owner, '乙');
    const next = plant(owner, 0, 0, now);
    act(a, steal, next.end, owner, '甲');
    assert.deepEqual([a.visits, a.stock[0], a.xp], [3, 3, 3]);
});

test('orders take only the requested quantity, award bonus and XP, rotate eligible crops, and never double-sell', () => {
    const f = fresh();
    assert.deepEqual(order(f), { id: 0, i: 0, qty: 3, price: 17 });
    f.stock = [2, 4, 0, 0, 0, 0];
    denied(f, { type: 'order' }, /还不够/);
    f.stock[0] = 6;
    act(f, { type: 'order' }, T);
    assert.deepEqual([f.orders, f.xp, f.coins, f.stock[0]], [1, 6, 57, 3]);
    assert.deepEqual(order(f), { id: 1, i: 1, qty: 4, price: 37 });
    act(f, { type: 'order' }, T);
    assert.deepEqual([f.orders, f.xp, f.coins, f.stock[1]], [2, 12, 94, 0]);
    f.stock[1] = 1;
    act(f, { type: 'sellAll' }, T);
    assert.equal(f.coins, 104);
    assert.deepEqual(f.stock, Array(6).fill(0));
    denied(f, { type: 'sellAll' }, /没有收成/);
});

test('normal play carries XP over, unlocks land and new seeds, and charges each expansion exactly once', () => {
    const f = fresh();
    assert.equal(nextXp(1), 18);
    denied(f, { type: 'expand' }, /升到/);
    for (let i = 0; i < 5; i++) plant(f, i);
    const at = T + 30000;
    for (let slot = 0; slot < 5; slot++) act(f, { type: 'harvest', slot }, at);
    assert.deepEqual([f.level, f.xp, f.coins, f.bags, f.picked], [2, 2, 50, 3, 5]);
    denied(f, { type: 'expand' }, /金币不足/, at);
    act(f, { type: 'sellAll' }, at);
    act(f, { type: 'buy', crop: 2 }, at);
    assert.deepEqual([f.seeds[2], f.coins], [1, 73]);
    assert.equal(areaCost(6), 55);
    act(f, { type: 'expand' }, at);
    assert.deepEqual([f.plots.length, f.coins, f.plots[6]], [7, 18, null]);
    denied(f, { type: 'expand' }, /升到/, at);
    f.level = 4;
    f.coins = 275;
    act(f, { type: 'expand' }, at);
    assert.equal(f.coins, 165);
    act(f, { type: 'expand' }, at);
    assert.deepEqual([f.plots.length, f.coins], [9, 0]);
    denied(f, { type: 'expand' }, /全部开垦/, at);
});

test('invalid slot, crop and action values cannot modify a valid snapshot', () => {
    const f = fresh(), guest = fresh();
    plant(f);
    for (const bad of [-1, 6, 0.5, '0', null, undefined, NaN, Infinity, {}, [0]]) {
        for (const type of ['buy', 'sell', 'plant'])
            denied(f, { type, slot: 1, crop: bad }, /请选择种子/);
        denied(f, { type: 'plant', slot: bad, crop: 0 }, /空地/);
        denied(f, { type: 'harvest', slot: bad }, /没有作物/, T + 30000);
        denied(guest, { type: 'steal', slot: bad }, /没有作物/, T + 30000, f);
    }
    for (const type of ['invalid', null, 0, {}, undefined]) denied(f, { type, slot: 0 }, /无需处理/);
});

test('an owner cannot masquerade as a visitor to the same farm for picking or care', () => {
    const f = fresh(), p = plant(f);
    denied(f, { type: 'water', slot: 0 }, /自己的农场/, T, f);
    denied(f, { type: 'steal', slot: 0 }, /自己的农场/, p.end, f);
});

test('reject invalid clock values before touching timers or inventory', () => {
    const f = fresh();
    plant(f);
    for (const time of [NaN, -1, Infinity, -Infinity, null, '120000', 0.2, Number.MAX_SAFE_INTEGER + 1]) {
        denied(f, { type: 'water', slot: 0 }, /时钟/, time);
        denied(f, { type: 'dog' }, /时钟/, time);
    }
});

test('prices, growth, yields and XP come from the rules regardless of extra client fields', () => {
    const f = fresh();
    act(f, { type: 'buy', crop: 0, cost: -999, qty: 999 }, T);
    assert.deepEqual([f.coins, f.seeds[0]], [37, 7]);
    act(f, { type: 'plant', slot: 0, crop: 0, end: 0, wet: true, cared: true }, T);
    assert.equal(f.plots[0].end, T + 30000);
    denied(f, { type: 'harvest', slot: 0, now: T + 30000 }, /没成熟/, T);
    act(f, { type: 'harvest', slot: 0, qty: 999, xp: 999 }, T + 30000);
    assert.deepEqual([f.stock[0], f.xp], [4, 4]);
    act(f, { type: 'sell', crop: 0, price: 999 }, T + 30000);
    assert.equal(f.coins, 45);
});

test('event history retains only the latest 20 messages, newest first', () => {
    const f = fresh();
    for (let i = 0; i < 21; i++) act(f, { type: 'daily' }, T + i * 86400000);
    const msg = act(f, { type: 'dog' }, T + 21 * 86400000);
    assert.equal(f.log.length, 20);
    assert.equal(f.log[0], msg);
});

test('batch sowing uses only on-hand seeds, irrigates once and reaps only mature produce',()=>{
    const f=fresh(),neighbor=fresh();
    denied(f,{type:'sow',crop:1},/种子/);
    for(const type of ['sow','irrigate','reap'])denied(f,{type,crop:0},/只能/,T,neighbor);
    plant(f,0,1);act(f,{type:'sow',crop:0},T);
    assert.equal(f.coins,40);assert.equal(f.seeds[0],1);
    act(f,{type:'irrigate'},T);denied(f,{type:'irrigate'},/浇水/);
    denied(f,{type:'reap'},/成熟/);
    act(f,{type:'reap'},T+30000);
    assert.equal(f.picked,5);assert.equal(f.plots[0].crop,1);
    assert.equal(f.plots.filter(Boolean).length,1);assert.equal(f.stock[1],0);
    act(f,{type:'reap'},T+90000);assert.equal(f.picked,6);assert(f.stock[1]>0);
});
