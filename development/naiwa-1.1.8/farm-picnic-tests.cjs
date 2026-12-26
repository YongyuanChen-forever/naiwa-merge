'use strict';
// Exercise the same reducer, persistence adapter and save schema as the packaged farm.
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
const { FarmBook, validFarm } = require(resolve(src, 'FarmBook.ts'));
const { makeFarm, act, order, sharedPicnic, extraValue, reservedStock } = require(resolve(src, 'FarmCore.ts'));
const T = Date.UTC(2026, 0, 1, 12), minute = 60000;
const party = slot => ({ type: 'picnic', slot });
const deliver = slot => ({ type: 'order', slot });

function port(raw) {
    return {
        raw, mode: '', writes: 0,
        read(k) { assert.equal(k, 'naiwa.garden.local:save'); return this.raw; },
        write(k, v) {
            assert.equal(k, 'naiwa.garden.local:save');
            this.writes++;
            if (this.mode === 'reject') return false;
            this.raw = v;
            if (this.mode === 'unknown') throw Error('ack missing');
            return true;
        }
    };
}
function oldSave(orders = 3) {
    const p = port();
    const b = new FarmBook(p, T);
    b.play({type:'plant', slot:0, crop:0}, T);
    const record = JSON.parse(p.raw);
    for (const f of [record.data.self, ...record.data.homes]) {
        delete f.ticket;
        delete f.picnic;
        for (const plant of f.plots) if (plant) delete plant.visibleAt;
    }
    Object.assign(record.data.self, {orders, level:2, xp:35, stock:[9,8,7,0,0,0]});
    return JSON.stringify(record);
}
function denied(f, a, reason, other) {
    const before=structuredClone([f,other]);
    assert.throws(()=>act(f,a,T,other),reason);
    assert.deepEqual([f,other],before);
}

test('rejected neighbor pick keeps the last committed object, so cannot play success audio twice',()=>{
    const p=port(),b=new FarmBook(p,T);
    const before=b.data.self;
    b.play({type:'steal',slot:0},T,0);
    const once=b.data.self;
    assert.notEqual(once,before);
    assert.equal(once.stock[0],1);
    b.play({type:'steal',slot:0},T,0);
    assert.equal(b.data.self,once);
    assert.equal(p.writes,1);
});

test('1.1.4: no write on first read; locked ticket survives watering level-up, midnight, and reload',()=>{
    const raw = oldSave(), p = port(raw), b = new FarmBook(p,T);
    b.refresh(T);
    const old = structuredClone(b.data.self), o = order(old);
    assert.deepEqual(o,{id:3,i:0,qty:3,price:17});
    assert.equal(p.writes,0);
    assert.equal(p.raw,raw);
    assert.match(b.play(party(1),T),/已经交付/);
    assert.equal(p.raw,raw);
    b.play({type:'water',slot:0},T);
    assert.equal(b.data.self.level,3);
    assert.equal(b.data.self.picnic,0);
    assert.deepEqual(b.data.self.ticket,o);
    assert.deepEqual(b.data.self.stock,old.stock);
    assert.equal(p.writes,1);
    const restored = new FarmBook(p,T+86400000);
    restored.play({type:'daily'},T+86400000);
    assert.deepEqual(order(restored.data.self),o);
    restored.play(deliver(3),T+86400000);
    assert.equal(restored.data.self.picnic,0);
    assert.equal(order(restored.data.self).id,4);
    assert.equal(restored.data.self.stock[0],6);
    assert.deepEqual(restored.data.self.plots,b.data.self.plots);
});

test('fresh ordinary and picnic deliveries share first two receipts in either direction',()=>{
    for(const first of [party,deliver])for(const second of [party,deliver]){
        const f=makeFarm(T);
        f.stock=[6,4,3,0,0,0];
        assert(sharedPicnic(f));
        act(f,first(0),T);
        assert.deepEqual([f.orders,f.picnic,f.stock[0],f.coins,f.xp],[1,1,3,57,6]);
        denied(f,deliver(0),/已更新/);
        denied(f,party(0),/已经交付/);
        assert(sharedPicnic(f));
        act(f,second(1),T);
        assert.deepEqual([f.orders,f.picnic,f.stock[1],f.coins,f.xp],[2,2,0,94,12]);
        denied(f,deliver(1),/已更新/);
        denied(f,party(1),/已经交付/);
        assert(!sharedPicnic(f));
        const o=order(f);
        act(f,{...party(2),xp:999,price:999},T);
        assert.deepEqual([f.orders,f.picnic,f.level,f.coins,f.xp],[2,3,2,163,6]);
        assert.deepEqual(f.stock,[0,0,0,0,0,0]);
        assert.deepEqual(order(f),o);
        assert(validFarm(f));
        denied(f,party(2),/已经交付/);
        denied(f,party(3),/已经交付/);
    }
});

test('veteran picnic uses existing stock without advancing their regular ticket or spending partial ingredients',()=>{
    const p=port(oldSave(5)),b=new FarmBook(p,T);
    const o=order(b.data.self);
    for(const slot of [0,1])b.play(party(slot),T);
    const f=b.data.self;
    assert.deepEqual([f.orders,f.picnic],[5,2]);
    assert.deepEqual(order(f),o);
    const noCorn=structuredClone(f);noCorn.stock[2]=2;
    denied(noCorn,party(2),/玉米/);
    const noRadish=structuredClone(f);noRadish.stock[0]=2;
    denied(noRadish,party(2),/萝卜/);
    for(const bad of [-1,1,3,2.1,'2',null,undefined])denied(f,party(bad),/已经交付/);
    b.play(party(2),T);
    const after=new FarmBook(p,T+1);
    assert.deepEqual([after.data.self.orders,after.data.self.picnic],[5,3]);
    assert.deepEqual(order(after.data.self),o);
    assert.deepEqual(after.data.self.stock,[3,4,4,0,0,0]);
    assert.match(after.play(party(2),T+1),/已经交付/);
    assert.equal(p.writes,3);
});

test('extra sales reserve a shared ticket once, independent tickets additively, and never invent missing stock',()=>{
    const f=makeFarm(T);f.stock=[6,4,0,0,0,0];
    assert.deepEqual(reservedStock(f),[3,0,0,0,0,0]);
    assert.equal(extraValue(f),22);
    act(f,{type:'sellExtra'},T);
    assert.deepEqual(f.stock,[3,0,0,0,0,0]);
    assert.equal(f.coins,62);
    denied(f,{type:'sellExtra'},/暂无多余/);
    const v=JSON.parse(oldSave()).data.self;
    assert.deepEqual(reservedStock(v),[6,0,0,0,0,0]);
    const value=3*2+8*4+7*7;
    assert.equal(extraValue(v),value);
    act(v,{type:'sellExtra'},T);
    assert.deepEqual(v.stock,[6,0,0,0,0,0]);
    assert.equal(v.coins,40+value);
    act(v,party(0),T);
    assert.deepEqual(v.stock,[3,0,0,0,0,0]);
    v.stock[4]=1;
    act(v,{type:'sellExtra'},T);
    assert.deepEqual(v.stock,[3,0,0,0,0,0]);
    act(v,{type:'sellAll'},T);
    assert.deepEqual(v.stock,[0,0,0,0,0,0]);
    for(const a of [party(0),deliver(0),{type:'sellExtra'}])denied(f,a,/只能帮忙/,v);
});

test('neighbor long crops keep start, care and maturity across rotations; first ripe viewing starts the picking window',()=>{
    const p=port(),b=new FarmBook(p,T);
    b.play({type:'water',slot:5},T,0);
    b.play({type:'bug',slot:5},T,0);
    const watermelon=structuredClone(b.data.homes[0].plots[5]);
    assert(watermelon.wet&&watermelon.cared);
    assert.equal(watermelon.end,T+204*minute);
    b.refresh(T+10*minute,0);
    b.refresh(watermelon.end-1,0);
    assert.deepEqual(b.data.homes[0].plots[5],watermelon);
    const longAfter=watermelon.end+86400000;
    b.refresh(longAfter);b.refresh(longAfter,1);
    assert.deepEqual(b.data.homes[0].plots[5],watermelon);
    b.refresh(longAfter,0);
    assert.equal(b.data.homes[0].plots[5].visibleAt,longAfter);
    b.play({type:'steal',slot:5},longAfter,0);
    const c=new FarmBook(p,longAfter+1),w=p.writes;
    c.refresh(T,0);c.refresh(longAfter+1,0);
    assert.equal(p.writes,w);
    assert.match(c.play({type:'steal',slot:5},longAfter+1,0),/已经摘过/);
    c.refresh(longAfter+10*minute-1,0);
    assert.deepEqual(c.data.homes[0].plots[5].taken,['我']);
    c.refresh(longAfter+10*minute,0);
    const newPlant=c.data.homes[0].plots[5];
    assert.deepEqual(newPlant.taken,[]);assert(!newPlant.wet);
    assert.equal(newPlant.start,longAfter+10*minute);
    assert.equal(c.data.self.stock[5],1);
});

for(const fault of ['reject','unknown']){
    test('shared delivery and picnic progression are a single write after '+fault+' and retry',()=>{
        const p=port(oldSave(0)),a=new FarmBook(p,T);
        p.mode=fault;
        a.play(party(0),T);
        assert.equal(a.issue,'save-failed');
        assert.match(a.play(party(0),T),/恢复存档/);
        p.mode='';a.retry();assert(!a.issue);
        const b=new FarmBook(p,T+1),f=b.data.self;
        assert.deepEqual([f.stock[0],f.coins,f.orders,f.picnic,f.level,f.xp],[6,67,1,1,3,5]);
        assert.equal(p.writes,fault==='unknown'?1:2);
        assert.match(b.play(deliver(0),T+1),/已更新/);
        assert.match(b.play(party(0),T+1),/已经交付/);
        assert.equal(f.log.length,1);
    });
}

test('stale sessions never repeat picnic credit and corrupt order or stage fields do not silently reset',()=>{
    const p=port(oldSave(0)), a=new FarmBook(p,T), b=new FarmBook(p,T);
    a.play(party(0),T);b.play(deliver(0),T);
    assert.equal(b.issue,'conflict');
    b.retry();assert.deepEqual(a.data,b.data);assert.equal(p.writes,1);
    for(const mutate of [
        f=>{f.ticket.price++}, f=>{f.ticket.i=4}, f=>{f.ticket.id++}, f=>{f.ticket.qty=0},
        f=>{f.picnic=4}, f=>{f.picnic=null}, f=>{delete f.ticket}, f=>{delete f.picnic}
    ]){
        const raw=JSON.parse(p.raw);mutate(raw.data.self);
        const bad=port(JSON.stringify(raw)), book=new FarmBook(bad,T);
        assert.equal(book.issue,'invalid-save');
        book.refresh(T+86400000);
        assert.equal(bad.writes,0);
    }
});

test('SQLite offline fixture replays shared picnic receipt and rejects a second old-ticket request',async()=>{
    const {openFarmStore}=await import('./server/store.mjs');
    const db=openFarmStore(':memory:','test-picnic');
    try {
        const {token}=db.login('local-only-test',T);
        const send=(id,rev,action,now)=>db.play(token,{id,kind:'action',action,rev},now);
        send('plant',0,{type:'plant',slot:0,crop:0},T);
        send('harvest',1,{type:'harvest',slot:0},T+30000);
        const first=send('one',2,party(0),T+30000);
        const replay=send('one',2,party(0),T+31000);
        assert.deepEqual(replay.self,first.self);
        assert.deepEqual([replay.rev,replay.self.picnic,replay.self.orders,replay.self.coins,replay.self.stock[0]],[3,1,1,57,1]);
        assert.throws(()=>send('two',3,deliver(0),T+31000),/订单已更新/);
        assert.throws(()=>send('three',3,party(0),T+31000),/已经交付/);
        assert.deepEqual(db.play(token,{id:'view',kind:'view'},T+32000).self,first.self);
    }finally{db.close();}
});
