// Actual client, validator, HTTP handler, SQLite and shared rules. Only wx and identity are test adapters.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { createFarmServer } from './index.mjs';

const origin = 'https://farm.invalid';
const staged = process.env.FARM_COMPILED === '1';
const assets = new URL(staged ? '../../../temp/naiwa-1.1.3/assets/' : '../../naiwa-map2-animals/assets/', import.meta.url);
const src = staged ? new URL('scripts/physics-v2/', assets) : new URL('../', import.meta.url);
const online = new URL('FarmOnline.ts', src);
const store = new URL('vendor/wechat-minigame-kit/src/store.js', assets);
const hooks = registerHooks({
    resolve(id, context, next) {
        if (id === './FarmBook' || id === './FarmCore')
            return { shortCircuit: true, url: new URL(id + '.ts', src).href };
        if (id === '../../vendor/wechat-minigame-kit/src/store.js')
            return { shortCircuit: true, url: store.href };
        return next(id, context);
    },
    load(url, context, next) {
        if (!url.startsWith(online.href + '?')) return next(url, context);
        const source = readFileSync(online, 'utf8');
        const useTestOrigin = new URL(url).searchParams.has('online');
        // No file changes. Each device has its own module scope, session and wx adapter.
        const configured = useTestOrigin ? source.replace(/(FARM_ORIGIN\s*:\s*string\s*=\s*)''/, "$1'" + origin + "'") : source;
        return { shortCircuit: true, format: 'module',
            source: 'let wx; export function useWx(value){wx=value;}\n' + stripTypeScriptTypes(configured) };
    },
});
test.after(() => hooks.deregister());

async function device(name, local) {
    const client = await import(online.href + '?' + (local ? 'online&' : '') + 'device=' + name);
    assert.equal(client.FARM_ORIGIN, local ? origin : '');
    const seen = { login: 0, request: 0 };
    client.useWx({
        login({ success }) {
            ++seen.login;
            success({ code: name });
        },
        request({ url, method, data, header, success, fail }) {
            ++seen.request;
            assert.equal(method, 'POST');
            const path = new URL(url).pathname;
            assert.equal(url, origin + path);
            assert.ok(local && ['/farm/login', '/farm/play'].includes(path));
            if (path === '/farm/play') assert.match(header.Authorization, /^Bearer \S+$/);
            // Only the loopback HTTP endpoint is contacted. No HTTPS or platform verification.
            fetch(local + path, { method, headers: header, body: JSON.stringify(data) })
                .then(async r => success({ statusCode: r.status, data: await r.json() }))
                .catch(fail);
        },
    });
    return { farm: new client.FarmOnline(), seen };
}

test('未配置联机地址时直接调用客户端也不会发起微信登录和网络请求', async () => {
    const { farm, seen } = await device('offline');
    await assert.rejects(farm.send('view'), /未开启/);
    await assert.rejects(farm.send('add', '123456'), /未开启/);
    assert.equal(farm.state, null);
    assert.deepEqual(seen, { login: 0, request: 0 });
});

test('双客户端申请、撤回、接受与旧版本冲突，验证访客照料、摘菜、回家和解绑', async t => {
    let now = Date.UTC(2026, 4, 10, 5);
    const server = createFarmServer({ dbPath: ':memory:', appId: 'client-test', clock: () => now,
        verify: async code => ['host', 'guest'].includes(code) ? 'local-' + code : null });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const local = 'http://127.0.0.1:' + server.address().port;
    const { farm: host, seen: hostCalls } = await device('host', local);
    const { farm: guest, seen: guestCalls } = await device('guest', local);
    await Promise.all([host.send('view'), guest.send('view')]);
    const a = host.state.code, b = guest.state.code;
    assert.notEqual(a, b);
    await host.send('add', b);
    assert.deepEqual(host.state.sent, [b]);
    await guest.send('view');
    assert.deepEqual(guest.state.requests, [a]);
    assert.deepEqual(guest.state.sent, []);
    await assert.rejects(guest.send('view', a), /仅能访问/);
    await host.send('remove', b);
    assert.deepEqual(host.state.sent, []);
    await guest.send('view');
    assert.deepEqual(guest.state.requests, []);
    await host.send('add', b);
    await guest.send('view');
    await guest.send('accept', a);
    assert.deepEqual(guest.state.requests, []);
    assert.deepEqual(guest.state.friends, [a]);
    // A stale cancellation must not accidentally remove an accepted friendship.
    await assert.rejects(host.send('remove', b), /刷新/);
    await host.send('view');
    assert.deepEqual(host.state.sent, []);
    assert.deepEqual(host.state.friends, [b]);
    await host.send('action', undefined, { type: 'plant', crop: 0, slot: 0 });
    await guest.send('view', a);
    assert.equal(guest.state.target, a);
    assert.equal(guest.state.otherRev, host.state.rev);
    assert.equal(guest.state.other.plots[0].end, now + 30_000);
    await guest.send('action', a, { type: 'water', slot: 0 });
    assert.equal(guest.state.other.plots[0].wet, true);
    await assert.rejects(guest.send('action', a, { type: 'steal', slot: 0 }), /没成熟/);
    now += 25_500;
    await guest.send('action', a, { type: 'steal', slot: 0 });
    assert.deepEqual(guest.state.other.plots[0].taken, [b]);
    assert.deepEqual(guest.state.other.log, []);
    await guest.send('view');
    assert.equal(guest.state.target, undefined);
    assert.equal(guest.state.other, undefined);
    assert.equal(guest.state.otherRev, undefined);
    assert.equal(guest.state.self.stock[0], 1);
    assert.equal(guest.state.self.plots[0], null);
    await host.send('view');
    assert.ok(host.state.self.log[0].includes(b));
    await host.send('action', undefined, { type: 'harvest', slot: 0 });
    assert.equal(host.state.self.stock[0], 4);
    await host.send('remove', b);
    await assert.rejects(guest.send('view', a), /仅能访问/);
    await guest.send('view');
    assert.deepEqual(guest.state.friends, []);
    assert.equal(hostCalls.login, 1);
    assert.equal(guestCalls.login, 1);
    now += 86_400_000;
    await assert.rejects(guest.send('view'), /重新登录/);
    await guest.send('view');
    assert.equal(guestCalls.login, 2);
    assert.equal(guest.state.code, b);
    assert.equal(guest.state.self.stock[0], 1);
});
