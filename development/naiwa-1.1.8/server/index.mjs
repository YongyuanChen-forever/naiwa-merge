import { createServer } from 'node:http';
import { isAbsolute } from 'node:path';
import { openFarmStore, Problem } from './store.mjs';

function wechatVerifier(appId, secret) {
    return async code => {
        const url = new URL('https://api.weixin.qq.com/sns/jscode2session');
        url.search = new URLSearchParams({
            appid: appId, secret, js_code: code, grant_type: 'authorization_code',
        }).toString();
        let answer;
        try {
            const response = await fetch(url, { signal: AbortSignal.timeout(6000), redirect: 'error' });
            if (!response.ok) throw Error();
            answer = await response.json();
        } catch {
            throw new Problem(502, '微信登录暂时不可用');
        }
        if (answer?.errcode === 40029 || answer?.errcode === 40163)
            throw new Problem(401, '登录已失效，请重试');
        if (!answer?.openid || answer.errcode) throw new Problem(502, '微信登录暂时不可用');
        return answer.openid;
    };
}

async function readBody(req) {
    const parts = [];
    let bytes = 0;
    for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 4096) throw new Problem(413, '请求过大');
        parts.push(chunk);
    }
    try {
        return JSON.parse(Buffer.concat(parts).toString('utf8'));
    } catch {
        throw new Problem(400, '请求格式不正确');
    }
}

export function createFarmServer({ dbPath, appId, verify, clock = Date.now }) {
    if (!appId || !dbPath || typeof verify !== 'function') throw Error('农场配置不完整');
    const store = openFarmStore(dbPath, appId);
    const counters = new Map();
    let windowEnd = 0;
    function limit(key, maximum) {
        const now = clock();
        if (now >= windowEnd) {
            counters.clear();
            windowEnd = now + 60_000;
        }
        const n = (counters.get(key) ?? 0) + 1;
        if (n > maximum) throw new Problem(429, '操作频繁，稍后再试');
        counters.set(key, n);
    }

    const server = createServer({ requestTimeout: 10_000, headersTimeout: 10_000 }, async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        try {
            if (req.method !== 'POST' || !['/farm/login', '/farm/play'].includes(req.url))
                throw new Problem(404, '地址不正确');
            const body = await readBody(req);
            if (req.url === '/farm/login') {
                limit('login', 300);
                if (typeof body?.code !== 'string' || !/^[!-~]{1,256}$/.test(body.code) || Object.keys(body).length !== 1)
                    throw new Problem(400, '登录凭证不正确');
                const openid = await verify(body.code);
                if (typeof openid !== 'string' || !openid.trim() || openid.length > 128)
                    throw new Problem(401, '微信登录失败');
                res.end(JSON.stringify(store.login(openid, clock())));
            } else {
                const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization ?? '')?.[1];
                if (!token) throw new Problem(401, '请重新登录农场');
                res.end(JSON.stringify(store.play(token, body, clock(), code => limit(code, 6))));
            }
        } catch (e) {
            const known = e instanceof Problem;
            res.statusCode = known ? e.status : 500;
            // No request body, headers, OpenID, or WeChat URL in console output.
            if (!known) console.error('农场请求失败', String(e?.code ?? 'INTERNAL').slice(0, 32));
            res.end(JSON.stringify({ error: known ? e.message : '农场繁忙，请稍后再试' }));
        }
    });
    server.once('close', store.close);
    return server;
}

if (import.meta.main) {
    const { WX_APP_ID: appId, WX_APP_SECRET: secret, FARM_DB: dbPath, PORT = '8787' } = process.env;
    const port = Number(PORT);
    if (!appId || !secret || !dbPath || !isAbsolute(dbPath))
        throw Error('需设置 WX_APP_ID、WX_APP_SECRET 和 FARM_DB 绝对路径');
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('PORT 无效');
    process.umask(0o077);
    const server = createFarmServer({ dbPath, appId, verify: wechatVerifier(appId, secret) });
    server.listen(port, '127.0.0.1', () => console.log('奶家农场正监听本机端口', port));
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close());
}
