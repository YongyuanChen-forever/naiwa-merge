'use strict';
// Node 24. Isolated save port + deterministic clocks, without touching player data.
const test = require('node:test');
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const staged = process.env.FARM_COMPILED === '1';
const assets = resolve(__dirname, staged ? require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'temp/naiwa-1.1.8/assets') : '../naiwa-map2-animals/assets');
const src = staged ? resolve(assets, 'scripts/physics-v2') : __dirname;
const store = pathToFileURL(resolve(assets, 'vendor/wechat-minigame-kit/src/store.js')).href;
registerHooks({resolve(id,context,next){
    if(id==='./FarmCore')return {shortCircuit:true,url:new URL('./FarmCore.ts',context.parentURL).href};
    if(id==='../../vendor/wechat-minigame-kit/src/store.js')return {shortCircuit:true,url:store};
    return next(id,context);
}});
const {FarmBook,validFarm}=require(resolve(src,'FarmBook.ts'));
const {makeFarm,act,CROPS,dayOf,order,dailyMenu,reservedStock,extraValue,decorOpen,yardOf,STYLE_COSTS}
    =require(resolve(src,'FarmCore.ts'));
const v115=require('../naiwa-1.1.5/FarmCore.ts');
const T=Date.UTC(2026,0,1,12),day=86400000,midnight=Date.UTC(2026,0,1,16);
const take=(id,at=T)=>({type:'takeMeal',slot:dayOf(at),crop:id});
const serve=(id,at=T)=>({type:'serveMeal',slot:dayOf(at),crop:id});
const buy=(slot,crop)=>({type:'buyStyle',slot,crop});
const wear=(slot,crop)=>({type:'wearStyle',slot,crop});
const paid=(f,at,index=0)=>{
    const meal=dailyMenu(f,at).choices[index];
    act(f,take(meal.id,at),at);act(f,serve(meal.id,at),at);
};
function port(raw){
    return {
        raw,fault:'',count:0,
        read(k){assert.equal(k,'naiwa.garden.local:save');return this.raw;},
        write(k,v){
            this.count++;if(this.fault==='reject')return false;
            this.raw=v;if(this.fault==='uncertain')throw Error('ack missing');
            return true;
        }
    };
}
function legacy(stage=3){
    const b=new FarmBook(port(),T);
    const self=v115.makeFarm(T);self.level=5;self.stock.fill(40);self.coins=500;
    for(let slot=0;slot<stage;slot++)v115.act(self,{type:'picnic',slot},T);
    v115.act(self,{type:'plant',slot:0,crop:4},T);
    v115.act(self,{type:'daily'},T);
    const data={...b.data,self};
    return JSON.stringify({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion:1,revision:7,appliedKeys:[],data});
}
function denied(f,a,pattern,at=T,other){
    const previous=structuredClone([f,other]);
    assert.throws(()=>act(f,a,at,other),pattern);
    assert.deepEqual([f,other],previous);
}

test('quick and prep menus rotate only among unlocked crops; three specialty recipes at level 5+',()=>{
    for(const level of [1,2,3,4,5,8]){
        const f=makeFarm(T);f.level=level;
        const initial=structuredClone(f),fast=new Set(),slow=new Set();
        for(let offset=0;offset<6;offset++){
            const now=T+offset*day,{choices,pick,done,blocked}=dailyMenu(f,now);
            assert.deepEqual([choices.length,pick,done,blocked],[2,-1,false,false]);
            const [a,b]=choices;assert.notEqual(a.id,b.id);fast.add(a.id);slow.add(b.name);
            assert(b.price>a.price&&b.xp>a.xp);
            for(const dish of choices){
                assert.equal(dish.id,dish.needs[0].i);
                assert(dish.needs.every(n=>n.qty>0&&CROPS[n.i].level<=level));
                assert(dish.price>dish.needs.reduce((v,n)=>v+CROPS[n.i].sell*n.qty,0));
            }
            assert.deepEqual(dailyMenu(f,now+1).choices,choices);
        }
        assert.deepEqual(fast,new Set([0,1]));
        if(level>=5)assert.deepEqual(slow,new Set(['草莓冷杯','南瓜浓汤','西瓜冰沙']));
        assert.deepEqual(f,initial);
    }
});

test('taking one choice preserves its recipe over a level-up and serves exactly once, independent of gift and picnic',()=>{
    const f=makeFarm(T);f.level=2;f.xp=35;f.stock.fill(8);
    const {choices:[a,b]}=dailyMenu(f,T);
    denied(f,serve(b.id),/接下/);
    act(f,take(b.id),T);
    const locked=dailyMenu(f,T);assert.equal(locked.pick,1);
    assert.equal(f.coins,40);assert(f.stock.every(n=>n===8));
    denied(f,take(a.id),/已经/);denied(f,take(b.id),/已经/);denied(f,serve(a.id),/接下/);
    act(f,{type:'plant',slot:0,crop:0},T);act(f,{type:'water',slot:0},T);
    assert.equal(f.level,3);assert.deepEqual(dailyMenu(f,T),locked);
    act(f,{type:'daily'},T);
    const before=structuredClone(f);
    const expected=before.stock.slice();for(const n of b.needs)expected[n.i]-=n.qty;
    act(f,{...serve(b.id),xp:9999,price:9999},T);
    assert.deepEqual([f.coins,f.xp,f.stock],[before.coins+b.price,before.xp+b.xp,expected]);
    assert.deepEqual([order(f),f.picnic,f.orders,f.day],[order(before),0,0,before.day]);
    assert.equal(dailyMenu(f,T).done,true);assert.equal(yardOf(f).made,1);
    denied(f,serve(b.id),/已完成/);denied(f,take(a.id),/已完成/);
    assert.equal(validFarm(f),true);
});

test('cancelled or malformed requests, visitors, and incomplete prep cannot spend either ingredient',()=>{
    const f=makeFarm(T),other=makeFarm(T);f.level=5;f.stock.fill(5);
    const b=dailyMenu(f,T).choices[1];
    for(const bad of [null,undefined,-1,7,.5,'0',{},[b.id],NaN]){
        denied(f,take(bad),/查看/);denied(f,{...take(b.id),slot:bad},/日期/);
    }
    for(const a of [take(b.id),serve(b.id),buy(0,1),wear(0,0)])denied(f,a,/只能/,T,other);
    act(f,take(b.id),T);
    for(const n of b.needs){
        const missing=structuredClone(f);missing.stock[n.i]=n.qty-1;
        denied(missing,serve(b.id),/还不够/);
    }
});

test('UTC+8 expiry, date rollback and stale menu IDs do not grant another delivery',()=>{
    const f=makeFarm(T);f.stock.fill(20);
    const start=midnight-1,previous=dailyMenu(f,start).choices[0];
    paid(f,start);assert(dailyMenu(f,start).done);
    denied(f,serve(previous.id,start),/日期/,midnight);
    denied(f,take(previous.id,start),/日期/,midnight);
    assert.equal(dailyMenu(f,midnight).pick,-1);
    paid(f,midnight);
    const second=dailyMenu(f,midnight);
    assert.equal(second.done,true);assert.equal(yardOf(f).made,2);
    assert.equal(dailyMenu(f,start).blocked,true);
    denied(f,take(previous.id,start),/日期/,start);
    denied(f,serve(previous.id,start),/日期/,start);
    denied(f,take(second.choices[0].id,midnight),/已完成/,midnight+day-1);
    act(f,{type:'daily'},midnight+3*day);
    assert.equal(dailyMenu(f,midnight+day).blocked,true);
    assert.deepEqual([yardOf(f).made,f.picnic],[2,0]);
});

test('sell extra protects exactly one shared ticket plus accepted daily ingredients; expiry releases its stock',()=>{
    const f=makeFarm(T);f.level=3;f.stock.fill(8);
    const task=dailyMenu(f,T).choices[1];
    const baseline=reservedStock(f,T);assert.deepEqual(baseline,[3,0,0,0,0,0]);
    act(f,take(task.id),T);
    const keep=baseline.slice();for(const n of task.needs)keep[n.i]+=n.qty;
    assert.deepEqual(reservedStock(f),keep);assert.deepEqual(reservedStock(f,T-day),keep);
    assert.deepEqual(reservedStock(f,midnight),baseline);
    const amount=extraValue(f,T);
    act(f,{type:'sellExtra'},T);
    assert.deepEqual(f.stock,keep);assert.equal(f.coins,40+amount);
    const late=structuredClone(f);
    denied(late,serve(task.id),/日期/,midnight);
    denied(late,{type:'sellExtra',slot:dayOf(midnight-1)},/换日/,midnight);
    act(late,{type:'sellExtra'},midnight);
    assert.deepEqual(late.stock,baseline);assert.equal(late.yard.pick,-1);
    act(f,serve(task.id),T);
    assert.deepEqual(f.stock,baseline);assert.equal(extraValue(f,T),0);
    act(f,{type:'picnic',slot:0},T);
    assert.equal(f.picnic,1);assert.equal(decorOpen(f,1),true);
});

test('v1.1.5 migration derives free slots on read; first style purchase preserves earlier progress',()=>{
    for(let stage=0;stage<=3;stage++){
        const raw=legacy(stage),p=port(raw),book=new FarmBook(p,T);
        book.refresh(T);
        const self=book.data.self;
        assert.deepEqual(self,JSON.parse(raw).data.self);assert.equal(book.issue,undefined);
        assert.deepEqual(yardOf(self),{made:0,owned:[0,1,2].map(i=>Number(stage>i)),styles:[0,0,0]});
        assert.equal(p.count,0);assert.equal(p.raw,raw);
        if(stage===0){denied(self,buy(0,1),/解锁/);continue;}
        const slot=stage-1;book.play(buy(slot,1),T);
        const next=new FarmBook(p,T).data.self;
        assert.deepEqual(next.plots,self.plots);assert.deepEqual(next.stock,self.stock);
        assert.deepEqual(next.ticket,self.ticket);assert.equal(next.picnic,self.picnic);
        assert.equal(next.day,self.day);assert.equal(next.coins,self.coins-STYLE_COSTS[slot][1]);
        assert.equal(yardOf(next).styles[slot],1);
    }
});

test('daily meals unlock fixed positions, paid variants once only, previous purchases remain wearable for free',()=>{
    const f=makeFarm(T);f.stock.fill(40);f.coins=500;
    for(let slot=0;slot<3;slot++){
        const at=T+day*slot;
        denied(f,buy(slot,1),/解锁/,at);paid(f,at);
        assert.equal(yardOf(f).owned[slot],1);
        assert.equal(yardOf(f).styles[slot],0);
        const poor=structuredClone(f);poor.coins=STYLE_COSTS[slot][1]-1;
        denied(poor,buy(slot,1),/不足/,at);
        denied(f,buy(slot,0),/拥有/,at);denied(f,wear(slot,2),/未拥有/,at);
        const before=f.coins;
        for(const i of [1,2]){
            act(f,{...buy(slot,i),cost:0},at);
            assert.equal(yardOf(f).styles[slot],i);denied(f,buy(slot,i),/拥有/,at);
        }
        for(const i of [0,2,1])act(f,wear(slot,i),at);
        assert.equal(f.coins,before-STYLE_COSTS[slot][1]-STYLE_COSTS[slot][2]);
        denied(f,wear(slot,1),/使用/,at);assert(validFarm(f));
    }
    assert.deepEqual(yardOf(f),{made:3,owned:[7,7,7],styles:[1,1,1]});
    for(const bad of [-1,3,0.5,'0',null,undefined,[],{},NaN]){
        denied(f,buy(bad,0),/解锁/);denied(f,wear(0,bad),/款式/);
    }
});

test('an unserved ticket expires at midnight even with no farm interaction, stays expired when the clock reverses',()=>{
    const p=port(legacy()),b=new FarmBook(p,T);
    const f=b.data.self,meal=dailyMenu(f,midnight-1).choices[1];
    b.play(take(meal.id,midnight-1),midnight-1);
    assert.equal(b.data.self.yard.pick,1);
    b.refresh(midnight);
    const n=new FarmBook(p,T);
    assert(dailyMenu(n.data.self,T).blocked);
    assert.equal(yardOf(n.data.self).made,0);
    assert.match(n.play(serve(meal.id),T),/日期/);
    assert.deepEqual(n.data.self.stock,f.stock);
    assert.equal(n.data.self.coins,f.coins);
});

for(const mode of ['reject','uncertain'])test('retry persists delivery and purchase once after '+mode,()=>{
    const p=port(legacy()),b=new FarmBook(p,T);
    const before=b.data.self,dish=dailyMenu(before,T).choices[0];
    b.play(take(dish.id),T);p.fault=mode;
    b.play(serve(dish.id),T);assert.equal(b.issue,'save-failed');
    assert.match(b.play(serve(dish.id),T),/恢复/);
    p.fault='';b.retry();assert(!b.issue);
    const after=b.data.self;
    assert.equal(after.coins,before.coins+dish.price);
    assert.equal(after.stock[dish.id],before.stock[dish.id]-3);
    assert.equal(yardOf(after).made,1);
    p.fault=mode;b.play(buy(2,2),T);
    assert.equal(b.issue,'save-failed');p.fault='';b.retry();assert(!b.issue);
    const c=new FarmBook(p,T);
    assert.equal(yardOf(c.data.self).styles[2],2);assert.equal(c.data.self.coins,after.coins-96);
    assert.match(c.play(serve(dish.id),T),/已完成/);assert.match(c.play(buy(2,2),T),/拥有/);
    assert.equal(JSON.parse(p.raw).revision,10);assert.equal(p.count,mode==='reject'?5:3);
});

test('stale revisions cannot spend a second time or replace another order; malformed saves cannot reset the day',()=>{
    const p=port(legacy()),a=new FarmBook(p,T),b=new FarmBook(p,T);
    const [fast,prep]=dailyMenu(a.data.self,T).choices;
    a.play(take(fast.id),T);b.play(take(prep.id),T);
    assert.equal(b.issue,'conflict');b.retry();assert.deepEqual(a.data.self,b.data.self);
    a.play(serve(fast.id),T);b.play(serve(fast.id),T);
    assert.equal(b.issue,'conflict');b.retry();assert.equal(b.data.self.yard.made,1);
    a.play(buy(0,1),T);b.play(buy(0,2),T);
    assert.equal(b.issue,'conflict');b.retry();assert.deepEqual(a.data.self,b.data.self);assert.equal(p.count,3);
    for(const breakIt of [
        f=>{f.yard=null},f=>{f.yard.day=-1},f=>{f.yard.pick=2},f=>{f.yard.rank=6},
        f=>{f.yard.pick=-1},f=>{f.yard.done=1},f=>{f.yard.made=0},f=>{f.yard.made=NaN},
        f=>{f.yard.owned.pop()},f=>{f.yard.styles[0]=2},f=>{f.yard.owned[1]=8},f=>{f.yard.styles[2]=0.1},
        f=>{f.yard.owned[2]=0},f=>{f.picnic=0},f=>{f.yard.styles=null}
    ]){
        const raw=JSON.parse(p.raw);breakIt(raw.data.self);
        const broken=port(JSON.stringify(raw)),book=new FarmBook(broken,T);
        assert.equal(book.issue,'invalid-save',String(breakIt));
        book.refresh(T+day);book.retry();assert.equal(broken.count,0);
    }
});

test('SQLite offline fixture: same request replay gives the same meal and buy receipts without a second debit',async()=>{
    const {openFarmStore}=await import('./server/store.mjs');
    const db=openFarmStore(':memory:','yard-only');
    try{
        const {token}=db.login('yard-test',T);
        const send=(id,rev,action,now)=>db.play(token,{id,kind:'action',action,rev},now);
        const meal=dailyMenu(makeFarm(T),T).choices[0],ready=T+90000;
        send('take',0,take(meal.id),T);
        send('plant',1,{type:'plant',slot:0,crop:meal.id},T);
        send('harvest',2,{type:'harvest',slot:0},ready);
        const result=send('serve',3,serve(meal.id),ready);
        assert.deepEqual(send('serve',3,serve(meal.id),ready+1).self,result.self);
        assert.throws(()=>send('bad',4,serve(meal.id),ready+2),/已完成/);
        const receipt=send('buy',4,buy(0,1),ready+3);
        assert.deepEqual(send('buy',4,buy(0,1),ready+4).self,receipt.self);
        assert.equal(receipt.self.coins,result.self.coins-28);
        assert.equal(yardOf(receipt.self).styles[0],1);
    }finally{db.close();}
});
