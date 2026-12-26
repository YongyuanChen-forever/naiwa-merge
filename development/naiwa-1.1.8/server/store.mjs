import { createHash, randomBytes, randomInt } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { act, makeFarm } from '../FarmCore.ts';

const DAY = 86_400_000;
const digest = text => createHash('sha256').update(text).digest('hex');
export class Problem extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

const keys = (o, names) => !!o && typeof o === 'object' && !Array.isArray(o) &&
    Object.keys(o).every(key => names.includes(key));
const numeric = n => Number.isSafeInteger(n) && n >= 0;

function check(body) {
    if (!keys(body, ['id', 'kind', 'target', 'rev', 'otherRev', 'action']) ||
        typeof body.id !== 'string' || !/^[\w.:-]{1,96}$/.test(body.id) ||
        !['view', 'add', 'accept', 'remove', 'action'].includes(body.kind) ||
        (body.target !== undefined && (typeof body.target !== 'string' || !/^\d{6}$/.test(body.target))) ||
        [body.rev, body.otherRev].some(n => n !== undefined && !numeric(n))) {
        throw new Problem(400, '请求格式不正确');
    }
    const a = body.action;
    if (body.kind === 'action') {
        if (!keys(a, ['type', 'slot', 'crop']) || typeof a.type !== 'string' ||
            !/^[a-zA-Z]{1,16}$/.test(a.type) ||
            [a.slot, a.crop].some(n => n !== undefined && !numeric(n))) {
            throw new Problem(400, '操作格式不正确');
        }
    } else if (a !== undefined) throw new Problem(400, '请选择有效操作');
}

function publicFarm(f, viewer, now) {
    const plots = f.plots.map(p => p && ({
        crop: p.crop, start: p.start, end: p.end, wet: p.wet, fed: p.fed,
        trouble: p.trouble, cared: p.cared, taken: p.taken.map(c => c === viewer ? viewer : '*'),
    }));
    return { ...makeFarm(now), level: f.level, dogUntil: f.dogUntil, plots };
}

export function openFarmStore(dbPath, appId) {
    const db = new DatabaseSync(dbPath);
    try {
        db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=2000; PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS app (id INTEGER PRIMARY KEY CHECK (id=1), appid TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS users (
                code TEXT PRIMARY KEY, subject TEXT NOT NULL UNIQUE, rev INTEGER NOT NULL, farm TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS sessions (
                digest TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES users(code) ON DELETE CASCADE, expires INTEGER NOT NULL);
            CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
            CREATE INDEX IF NOT EXISTS session_player ON sessions(actor);
            CREATE TABLE IF NOT EXISTS edges (
                lo TEXT NOT NULL REFERENCES users(code) ON DELETE CASCADE,
                hi TEXT NOT NULL REFERENCES users(code) ON DELETE CASCADE,
                requester TEXT, PRIMARY KEY (lo,hi), CHECK (lo<hi), CHECK (requester IN (lo,hi)));
            CREATE INDEX IF NOT EXISTS edge_hi ON edges(hi);
            CREATE TABLE IF NOT EXISTS receipts (
                actor TEXT NOT NULL REFERENCES users(code) ON DELETE CASCADE,
                id TEXT NOT NULL, payload TEXT NOT NULL, msg TEXT NOT NULL, expires INTEGER NOT NULL,
                PRIMARY KEY (actor,id));
            CREATE INDEX IF NOT EXISTS receipt_expiry ON receipts(expires);`);
        db.prepare('INSERT OR IGNORE INTO app VALUES (1,?)').run(appId);
        if (db.prepare('SELECT appid FROM app').get().appid !== appId) throw Error('数据库所属小程序不一致');
    } catch (e) { db.close(); throw e; }

    const statements = new Map();
    function sql(text) {
        if (!statements.has(text)) statements.set(text, db.prepare(text));
        return statements.get(text);
    }
    function transaction(fn) {
        db.exec('BEGIN IMMEDIATE');
        try {
            const result = fn();
            db.exec('COMMIT');
            return result;
        } catch (e) {
            db.exec('ROLLBACK');
            throw e;
        }
    }
    function login(openid, now) {
        const subject = digest(appId + '\0' + openid);
        return transaction(() => {
            sql('DELETE FROM sessions WHERE expires<=?').run(now);
            sql('DELETE FROM receipts WHERE expires<=?').run(now);
            let code = sql('SELECT code FROM users WHERE subject=?').get(subject)?.code;
            if (!code) {
                for (let i = 0; i < 64; ++i) {
                    const candidate = String(randomInt(100000, 1000000));
                    if (sql('INSERT OR IGNORE INTO users VALUES (?,?,0,?)')
                        .run(candidate, subject, JSON.stringify(makeFarm(now))).changes === 1) {
                        code = candidate;
                        break;
                    }
                }
                if (!code) throw new Problem(503, '暂时无法开通农场');
            }
            // Keep the latest two sessions plus this one, e.g. device switching.
            sql('DELETE FROM sessions WHERE rowid IN (SELECT rowid FROM sessions WHERE actor=? ORDER BY rowid DESC LIMIT -1 OFFSET 2)').run(code);
            const token = randomBytes(32).toString('base64url');
            sql('INSERT INTO sessions VALUES (?,?,?)').run(digest(token), code, now + DAY);
            return { token };
        });
    }
    function read(code) {
        const row = sql('SELECT code, rev, farm FROM users WHERE code=?').get(code);
        if (!row) throw new Problem(404, '没有找到这位邻居');
        return { ...row, farm: JSON.parse(row.farm) };
    }
    function save(player) {
        sql('UPDATE users SET rev=rev+1, farm=? WHERE code=?').run(JSON.stringify(player.farm), player.code);
        ++player.rev;
    }
    function snapshot(me, visiting, now, msg) {
        const code = me.code, friends = [], requests = [], sent = [];
        const relations = sql('SELECT lo, hi, requester FROM edges WHERE lo=? OR hi=? ORDER BY rowid DESC').all(code, code);
        for (const { lo, hi, requester } of relations) {
            const neighbor = lo === code ? hi : lo;
            if (!requester) friends.push(neighbor);
            else if (requester === code) sent.push(neighbor);
            else requests.push(neighbor);
        }
        const result = { code, rev: me.rev, self: me.farm, friends, requests, sent, now, msg };
        // Even an old receipt may never disclose a former friend's current state.
        if (visiting && friends.includes(visiting)) {
            const other = read(visiting);
            Object.assign(result, { target: visiting, otherRev: other.rev, other: publicFarm(other.farm, code, now) });
        }
        return result;
    }
    function connect(me, target, kind) {
        if (!target || target === me.code) throw new Problem(400, '请输入其他农场的编号');
        const [lo, hi] = [me.code, target].sort();
        const rel = sql('SELECT requester FROM edges WHERE lo=? AND hi=?').get(lo, hi);
        if (kind === 'add') {
            if (rel) throw new Problem(409, !rel.requester ? '已经是好友了' :
                rel.requester === me.code ? '已发送申请' : '对方已申请，请直接接受');
            read(target);
            for (const code of [me.code, target]) {
                const count = sql('SELECT count(*) AS n FROM edges WHERE lo=? OR hi=?').get(code, code).n;
                if (count >= 60) throw new Problem(409, '好友或申请数已满');
            }
            sql('INSERT INTO edges VALUES (?,?,?)').run(lo, hi, me.code);
        } else if (kind === 'accept') {
            if (rel?.requester !== target) throw new Problem(409, '申请已失效');
            sql('UPDATE edges SET requester=NULL WHERE lo=? AND hi=?').run(lo, hi);
        } else {
            if (!rel) throw new Problem(409, '已无好友关系');
            sql('DELETE FROM edges WHERE lo=? AND hi=?').run(lo, hi);
        }
        sql('UPDATE users SET rev=rev+1 WHERE code IN (?,?)').run(lo, hi);
        ++me.rev;
        return kind === 'add' ? '已发送申请' : kind === 'accept' ? '已成为好友' : rel.requester ? '已取消申请' : '已移除好友';
    }
    function play(token, body, now, limitInvite) {
        const auth = sql('SELECT actor FROM sessions WHERE digest=? AND expires>?').get(digest(token), now);
        if (!auth) throw new Problem(401, '请重新登录农场');
        check(body);
        const { id, kind, target, rev, otherRev, action } = body;
        const code = auth.actor;
        const visiting = (kind === 'view' || kind === 'action') && target !== code ? target : undefined;
        if (kind === 'add') limitInvite(code);
        return transaction(() => {
            const me = read(code);
            const payload = digest(JSON.stringify([kind, target, rev, otherRev, action?.type, action?.crop, action?.slot]));
            const last = sql('SELECT payload,msg FROM receipts WHERE actor=? AND id=?').get(code, id);
            if (last) {
                if (last.payload !== payload) throw new Problem(409, '请求编号重复，请刷新');
                return snapshot(me, visiting, now, last.msg);
            }
            if (visiting) {
                const [lo, hi] = [code, visiting].sort();
                if (!sql('SELECT 1 FROM edges WHERE lo=? AND hi=? AND requester IS NULL').get(lo, hi))
                    throw new Problem(403, '仅能访问已添加的好友');
            }
            if (kind === 'view') return snapshot(me, visiting, now);
            if ((kind === 'action' || rev !== undefined) && rev !== me.rev)
                throw new Problem(409, '农场已更新，请刷新');
            let msg;
            if (kind === 'action') {
                const other = visiting ? read(visiting) : undefined;
                if (other && other.rev !== otherRev) throw new Problem(409, '好友农场已更新，请刷新');
                try {
                    msg = act(me.farm, action, now, other?.farm, code);
                } catch (e) {
                    if (e?.constructor !== Error) throw e;
                    throw new Problem(422, e.message);
                }
                save(me);
                if (other) save(other);
            } else {
                msg = connect(me, target, kind);
            }
            sql('INSERT INTO receipts VALUES (?,?,?,?,?)').run(code, id, payload, msg, now + 30 * DAY);
            return snapshot(me, visiting, now, msg);
        });
    }
    return { login, play, close: () => db.close() };
}
