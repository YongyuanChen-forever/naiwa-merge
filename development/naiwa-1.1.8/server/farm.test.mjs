import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFarmServer } from './index.mjs';

async function fixture(t, disk = false) {
    const folder = join(tmpdir(), 'naiwa-test-' + randomUUID());
    if (disk) await mkdir(folder);
    const dbPath = disk ? join(folder, 'farms.db') : ':memory:';
    let server, base, seq = 0, now = Date.UTC(2026, 0, 1);
    const options = {
        dbPath, appId: 'farm-test-only', clock: () => now,
        verify: async code => ['alice', 'bob', 'carol'].includes(code) ? 'private-openid-' + code : null,
    };
    async function close() {
        if (!server?.listening) return;
        await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    }
    async function start() {
        server = createFarmServer(options);
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        base = 'http://127.0.0.1:' + server.address().port;
    }
    t.after(async () => {
        await close();
        if (disk) await rm(folder, { recursive: true, force: true });
    });
    await start();
    async function send(route, body, token, status = 200) {
        const headers = { 'content-type': 'application/json' };
        if (token) headers.authorization = 'Bearer ' + token;
        const response = await fetch(base + '/farm/' + route, {
            method: 'POST', headers, body: JSON.stringify(body),
        });
        const result = await response.json();
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.equal(response.status, status, JSON.stringify(result));
        assert.doesNotMatch(JSON.stringify(result), /private-openid|session_key|secret/);
        if (status >= 400) assert.deepEqual(Object.keys(result), ['error']);
        return result;
    }
    const login = async code => (await send('login', { code })).token;
    const play = (token, body = {}, status) => send('play', { id: 'req-' + (++seq), kind: 'view', ...body }, token, status);
    const link = async (a, b) => {
        const A = await play(a), B = await play(b);
        await play(a, { kind: 'add', target: B.code, rev: A.rev });
        const pending = await play(b);
        assert.ok(pending.requests.includes(A.code));
        await play(b, { kind: 'accept', target: A.code, rev: pending.rev });
        return [A.code, B.code];
    };
    return { start, close, dbPath, options, send, login, play, link, tick: ms => now += ms };
}

test('登录校验、会话过期、重登不重置、落盘无明文身份与会话、跨应用隔离', async t => {
    const f = await fixture(t, true);
    await f.send('login', { code: 'unknown' }, null, 401);
    await f.send('login', { code: 'alice', openid: 'forged' }, null, 400);
    await f.play(null, {}, 401);
    await f.play('x'.repeat(43), {}, 401);
    const token = await f.login('alice');
    const self = await f.play(token);
    assert.match(self.code, /^\d{6}$/);
    const body = { kind: 'action', id: 'purchase', rev: self.rev, action: { type: 'bag' } };
    const bought = await f.play(token, body);
    assert.equal(bought.self.coins, self.self.coins - 5);
    await f.close();
    const db = await readFile(f.dbPath);
    assert.ok(!db.includes('private-openid-') && !db.includes(token));
    assert.throws(() => createFarmServer({ ...f.options, appId: 'another' }), /不一致/);
    await f.start();
    assert.equal((await f.play(token, body)).rev, bought.rev);
    f.tick(86_400_000);
    await f.play(token, {}, 401);
    const next = await f.login('alice');
    assert.notEqual(next, token);
    const restored = await f.play(next, body);
    assert.equal(restored.code, self.code);
    assert.deepEqual(restored.self, bought.self);
});

test('未确认禁止互访、申请双方不能越权、拒绝后可重新申请、解绑后旧申请不复活', async t => {
    const { login, play } = await fixture(t);
    const a = await login('alice'), b = await login('bob');
    const A = await play(a), B = await play(b);
    assert.notEqual(A.code, B.code);
    await play(a, { target: B.code }, 403);
    await play(a, { kind: 'add', target: A.code }, 400);
    const ask = { kind: 'add', target: B.code, id: 'ask' };
    await play(a, ask);
    await play(a, { kind: 'accept', target: B.code }, 409);
    await play(b, { target: A.code }, 403);
    await play(b, { kind: 'action', target: A.code, rev: 1, otherRev: 1, action: { type: 'steal', slot: 0 } }, 403);
    assert.deepEqual((await play(b, { kind: 'remove', target: A.code })).requests, []);
    await play(a, { ...ask, id: 'new-request' });
    const accept = { kind: 'accept', target: A.code, id: 'accept' };
    const friends = await play(b, accept);
    assert.deepEqual(friends.friends, [A.code]);
    assert.deepEqual((await play(a)).friends, [B.code]);
    await play(a, { kind: 'remove', target: B.code });
    await play(a, ask);
    await play(b, accept);
    const latest = await play(b);
    assert.deepEqual(latest.friends, []);
    assert.deepEqual(latest.requests, []);
    await play(b, { target: A.code }, 403);
});

test('真实共享规则、浇水与双向日志、摘菜只结算一次、公开田地脱敏、主人收获余量', async t => {
    const { login, play, link, tick } = await fixture(t);
    const owner = await login('alice'), guest = await login('bob'), third = await login('carol');
    const [hostCode, guestCode] = await link(owner, guest);
    await link(owner, third);
    let host = await play(owner);
    host = await play(owner, { kind: 'action', rev: host.rev, action: { type: 'plant', slot: 0, crop: 0 } });
    assert.equal(host.self.plots[0].end, host.now + 30_000);
    let visitor = await play(guest, { target: hostCode });
    const action = type => ({ kind: 'action', target: hostCode, action: { type, slot: 0 },
        rev: visitor.rev, otherRev: visitor.otherRev });
    await play(guest, action('steal'), 422);
    await play(guest, action('harvest'), 422);
    await play(guest, { ...action('water'), otherRev: host.rev - 1 }, 409);
    visitor = await play(guest, action('water'));
    assert.equal(visitor.other.plots[0].end, host.now + 25_500);
    assert.deepEqual(visitor.other.log, []);
    assert.notDeepEqual(visitor.other.seeds, host.self.seeds);
    assert.equal(visitor.self.xp, 1);
    assert.match((await play(owner)).self.log[0], new RegExp(guestCode + '.*浇水'));
    tick(25_500);
    const pick = { ...action('steal'), id: 'one-pick' };
    const [one, two] = await Promise.all([play(guest, pick), play(guest, pick)]);
    assert.deepEqual(one, two);
    assert.equal(one.self.stock[0], 1);
    assert.deepEqual(one.other.plots[0].taken, [guestCode]);
    visitor = one;
    await play(guest, action('steal'), 422);
    const seen = await play(third, { target: hostCode });
    assert.deepEqual(seen.other.plots[0].taken, ['*']);
    assert.deepEqual(seen.other.log, []);
    host = await play(owner);
    assert.match(host.self.log[0], new RegExp(guestCode + '.*摘走'));
    host = await play(owner, { kind: 'action', rev: host.rev, action: { type: 'harvest', slot: 0 } });
    assert.equal(host.self.stock[0], 4);
    assert.equal(host.self.plots[0], null);
    await play(owner, { kind: 'remove', target: guestCode });
    const old = await play(guest, pick);
    assert.equal(old.other, undefined);
    assert.equal(old.self.stock[0], 1);
});

test('无客户端时间或余额注入、冲突回滚、同编号异操作拒绝、邀请频率限制', async t => {
    const { login, play, tick } = await fixture(t);
    const a = await login('alice');
    await play(a, { now: 1 }, 400);
    await play(a, { self: { coins: 100 } }, 400);
    await play(a, { kind: 'action', rev: 0, action: { type: 'plant', slot: '0', crop: 0 } }, 400);
    await play(a, { kind: 'action', action: { type: 'daily' } }, 409);
    const daily = { id: 'daily', kind: 'action', rev: 0, action: { type: 'daily' } };
    const first = await play(a, daily);
    await play(a, { ...daily, action: { type: 'dog' } }, 409);
    await play(a, { ...daily, id: 'next' }, 409);
    await play(a, { ...daily, id: 'other', rev: first.rev }, 422);
    assert.deepEqual((await play(a)).self, first.self);
    for (let i = 0; i < 6; i++) await play(a, { kind: 'add', target: '000000' }, 404);
    await play(a, { kind: 'add', target: '000000' }, 429);
    tick(60_000);
    await play(a, { kind: 'add', target: '000000' }, 404);
});

test('奶狗守护到期与两个访客争摘同一地块，过期版本刷新后才能结算', async t => {
    const { login, play, link, tick } = await fixture(t);
    const a = await login('alice'), b = await login('bob'), c = await login('carol');
    const [target] = await link(a, b);
    await link(a, c);
    const planted = await play(a, { kind: 'action', rev: (await play(a)).rev,
        action: { type: 'plant', crop: 0, slot: 0 } });
    await play(a, { kind: 'action', rev: planted.rev, action: { type: 'dog' } });
    const pick = async token => {
        const view = await play(token, { target });
        return { kind: 'action', target, rev: view.rev, otherRev: view.otherRev,
            action: { type: 'steal', slot: 0 } };
    };
    const requestB = await pick(b), requestC = await pick(c);
    tick(3_599_999);
    assert.match((await play(b, requestB, 422)).error, /奶狗/);
    tick(1);
    assert.equal((await play(b, requestB)).self.stock[0], 1);
    await play(c, requestC, 409);
    assert.equal((await play(c)).self.stock[0], 0);
    const second = await play(c, await pick(c));
    assert.deepEqual(second.other.plots[0].taken, ['*', second.code]);
    assert.equal(second.self.stock[0], 1);
    const owner = await play(a);
    const harvested = await play(a, { kind: 'action', rev: owner.rev, action: { type: 'harvest', slot: 0 } });
    assert.equal(harvested.self.stock[0], 2);
});
