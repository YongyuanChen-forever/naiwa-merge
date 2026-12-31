'use strict';
// Node 24. Isolated memory and the actual rule modules from the two previous revisions.
const {before,test}=require('node:test');
const assert=require('node:assert/strict');
const {load,memory,valid,refuses,versions,T,BACK}=require('./test-farm-compat.cjs');
const DAY=86400000;
const base='bc8f8ce557e129edd9b0629c69f7d523661cf0e5';
const ids=['hen','cow','duck','sheep','angora-rabbit','goat','bee','alpaca'];
let current,previous,legacy,tier;
before(async()=>{
    // The compatibility harness reserves 20 for the current working tree.
    versions[120]=base;
    [legacy,previous,current]=await Promise.all([load(19),load(120),load(20)]);
    ({speciesFamiliarity:tier}=await import('../assets/scripts/physics-v2/FarmFriendship.ts'));
    assert.deepEqual(current.LIVESTOCK.map(a=>a.id).sort(),[...ids].sort());
});
function farm(api,owned=ids,small=4,large=4){
    const f=api.makeFarm(T);
    f.level=15;f.coins=5000;f.stock.fill(30);
    const last=Math.max(3,...api.LIVESTOCK.filter(a=>owned.includes(a.id)).map(a=>a.slot));
    f.ranch={version:2,revision:200,collected:63,at:T,pens:api.LIVESTOCK.slice(0,last+1)
        .map(({id})=>({owned:owned.includes(id),stock:0,readyAt:0}))};
    if(api===legacy)f.barn=3;
    else Object.assign(f.houses,{small,large,grass:[2,3,4,6][large-1]});
    assert.ok(api.validFarm(f));
    return f;
}
function packed(api,f){
    const data=new api.FarmBook(memory(),T).data;
    data.self=f;
    return JSON.stringify({formatVersion:1,namespace:'naiwa.garden.local',
        schemaVersion:api===legacy?2:3,revision:66,appliedKeys:['growth:7'],data});
}
function request(api,f,slot,type,at){
    const terms=type==='feedAnimal'?{qty:1,ration:'crop'}:{};
    return {type,slot,quote:api.ranchQuote(f,slot,at,terms.ration),...terms};
}
function denied(f,action,at,reason){
    const snapshot=structuredClone(f);
    assert.throws(()=>current.act(f,action,at),reason);
    assert.deepEqual(f,snapshot);
}
function timed(api,f,slot,type,at){
    api.act(f,request(api,f,slot,type,at),at);
    assert.ok(api.validFarm(f));
}
// Real production actions, stopped with one last serving ready to collect.
function waiting(api,f,id,alreadyCollected){
    const {slot}=api.LIVESTOCK.find(a=>a.id===id);
    let at=T;
    for(let n=0;n<=alreadyCollected;n++){
        timed(api,f,slot,'feedAnimal',at);
        at=f.ranch.pens[slot].readyAt;
        if(n<alreadyCollected)timed(api,f,slot,'collectAnimal',at);
    }
    return at;
}
const expected=n=>Number(n>=3)+Number(n>=10);
function checkTiers(f,id,n){
    const snapshot=structuredClone(f);
    for(const key of ids)assert.equal(tier(f,key),key===id?expected(n):0,key);
    assert.deepEqual(f,snapshot);
}
for(const id of ids)test(id+' • 0 → 3 → 10, same farm state and rewards as 1.1.20, claimed and unclaimed',()=>{
    const {slot,time}=current.LIVESTOCK.find(a=>a.id===id);
    for(const claim of [false,true]){
        const f=farm(current),control=farm(previous),crossed=[];
        let at=T;
        checkTiers(f,id,0);
        for(let n=1;n<=11;n++){
            const beforeCoins=f.coins;
            timed(previous,control,slot,'feedAnimal',at);
            timed(current,f,slot,'feedAnimal',at);
            assert.deepEqual(f,control);
            at+=time*1000;
            assert.equal(f.ranch.pens[slot].readyAt,at);
            const quote=request(current,f,slot,'collectAnimal',at);
            // Preview, cancel, premature collection, stale quote.
            checkTiers(f,id,n-1);
            denied(f,request(current,f,slot,'collectAnimal',at-1),at-1,/还没有/);
            denied(f,{...quote,quote:'stale'},at,/更新/);
            const from=tier(f,id);
            timed(previous,control,slot,'collectAnimal',at);
            current.act(f,quote,at);
            if(tier(f,id)>from)crossed.push(n);
            assert.equal(f.tasks.herd[id].collectAnimal.count,n);
            assert.equal(f.ranch.pens[slot].stock,n);
            assert.equal(f.coins,beforeCoins);
            checkTiers(f,id,n);
            assert.deepEqual(f,control);
            denied(f,quote,at,/更新/);
            if(claim&&[1,3,6,10].includes(n)){
                const task=current.farmTasks(f,at).herd.find(a=>a.animal===slot&&a.kind==='collectAnimal');
                assert.equal(task.goal,n);
                const pay={type:'claimHerd',slot,crop:current.dayOf(at),quote:task.key};
                const bonus=f.tasks.bonusXp;
                current.act(f,pay,at);
                previous.act(control,pay,at);
                assert.equal(f.coins,beforeCoins+5);
                assert.equal(f.tasks.bonusXp,bonus+1);
                assert.deepEqual(f,control);
                denied(f,pay,at);
            }
            assert.ok(current.validFarm(f));
            if([2,3,9,10,11].includes(n)){
                const p=memory(packed(previous,control));
                const restored=valid(new current.FarmBook(p,at));
                checkTiers(restored,id,n);
                assert.deepEqual(restored.tasks,control.tasks);
                assert.deepEqual(p.writes,[]);
            }
        }
        assert.deepEqual(crossed,[3,10]);
        assert.equal(f.tasks.herd[id].collectAnimal.paid,claim?4:0);
    }
});
test('missing species history never inferred from stock, aggregate XP, paid rewards or daily objectives',()=>{
    const f=farm(current);
    f.ranch.pens[0].stock=31;
    const p=memory(packed(current,f));
    checkTiers(valid(new current.FarmBook(p,T)),'hen',0);
    assert.deepEqual(p.writes,[]);
    const broken=farm(current);
    waiting(current,broken,'hen',10);
    assert.equal(tier(broken,'unknown'),0);
    for(const field of [undefined,-1,'10',NaN,Infinity,3.2,Number.MAX_SAFE_INTEGER+1]){
        broken.tasks.herd.hen.collectAnimal.count=field;
        assert.equal(tier(broken,'hen'),0);
        refuses(current,memory(packed(current,broken)));
    }
    delete broken.tasks.herd.hen.collectAnimal;
    assert.equal(tier(broken,'hen'),0);
    broken.tasks.version=1;
    assert.equal(tier(broken,'hen'),0);
    const c=farm(current);
    timed(current,c,0,'feedAnimal',T);
    assert.equal(tier(c,'hen'),0);
});
test('1.1.19 production + herd counters migrate once with backup, no loss on fresh load',()=>{
    for(const id of ['bee','alpaca']){
        const f=farm(legacy,['hen',id]),ready=waiting(legacy,f,id,9);
        const raw=packed(legacy,f),p=memory(raw),book=new current.FarmBook(p,ready);
        valid(new legacy.FarmBook(p,ready));
        const migrated=valid(book);
        assert.deepEqual(p.writes,[]);
        assert.deepEqual([migrated.houses.small,migrated.houses.large],[4,4]);
        assert.deepEqual(migrated.ranch,f.ranch);
        assert.deepEqual(migrated.tasks,f.tasks);
        checkTiers(migrated,id,9);
        const {slot}=current.LIVESTOCK.find(a=>a.id===id);
        book.play(request(current,migrated,slot,'collectAnimal',ready),ready);
        checkTiers(valid(book),id,10);
        assert.equal(p.read(BACK),raw);
        const again=valid(new current.FarmBook(p,ready));
        assert.deepEqual(again.ranch,valid(book).ranch);
        assert.equal(again.coins,f.coins);
        assert.equal(again.ranch.pens[slot].stock,10);
        checkTiers(again,id,10);
    }
});
test('1.1.20 asymmetric housing, midnight, stale submit, restart, continued backward readability',()=>{
    for(const [id,small,large] of [['bee',4,1],['alpaca',1,4]]){
        const f=farm(previous,['hen',id],small,large);
        const ready=waiting(previous,f,id,2);
        const {slot}=current.LIVESTOCK.find(a=>a.id===id);
        const stale=request(previous,f,slot,'collectAnimal',ready);
        const p=memory(packed(previous,f)),at=T+DAY;
        const b=new current.FarmBook(p,at);
        assert.deepEqual(valid(b).houses,f.houses);
        assert.deepEqual(valid(b).ranch,f.ranch);
        b.refresh(at);
        b.play(stale,at);
        const resumed=valid(b);
        assert.deepEqual(resumed.ranch,f.ranch);
        checkTiers(resumed,id,2);
        assert.equal(resumed.tasks.daily.length,3);
        const req=request(current,resumed,slot,'collectAnimal',at);
        b.play(req,at);
        checkTiers(valid(b),id,3);
        const bytes=p.raw;
        b.play(req,at);
        assert.equal(p.raw,bytes);
        const restored=valid(new current.FarmBook(p,at));
        assert.deepEqual(restored.houses,f.houses);
        assert.equal(restored.ranch.pens[slot].stock,3);
        assert.equal(restored.ranch.pens[slot].readyAt,0);
        assert.deepEqual(valid(new previous.FarmBook(p,at)),restored);
        assert.equal(p.read(BACK),undefined);
    }
});
test('bee adoption, sunflower held by a returning customer, no free pollen, exactly one jar per 18 minutes',()=>{
    const bee=current.LIVESTOCK.find(a=>a.id==='bee'),{slot,feed}=bee;
    assert.deepEqual([current.houseOf(slot),current.barnStep(slot),bee.level,bee.herd,bee.cost,bee.time,current.CROPS[feed].id],
        ['small',4,8,6,450,1080,'sunflower']);
    const f=farm(current,['hen','alpaca'],3,4);
    const adopt=()=>({...request(current,f,slot,'adopt',T),cost:450});
    denied(f,adopt(),T,/扩建/);
    current.act(f,current.upgradeAction(f,'small'),T);
    const coins=f.coins;
    current.act(f,adopt(),T);
    assert.equal(f.coins,coins-450);
    f.stock.fill(0);
    denied(f,request(current,f,slot,'feedAnimal',T),T,/向日葵/);
    f.stock[0]=5;f.stock[1]=4;f.stock[feed]=1;
    current.act(f,{type:'picnic',slot:0},T);
    current.act(f,{type:'picnic',slot:1},T);
    assert.equal(f.ticket.guest.item,'sunflower');
    const ticket=type=>({type,slot:f.orders,quote:current.saleQuote(f,T)});
    current.act(f,ticket('switchOrder'),T);
    assert.equal(current.spareFeed(f,slot,T),0);
    denied(f,request(current,f,slot,'feedAnimal',T),T,/向日葵/);
    current.act(f,ticket('returnOrder'),T);
    assert.equal(current.spareFeed(f,slot,T),1);
    timed(current,f,slot,'feedAnimal',T);
    const done=T+1080000;
    assert.equal(f.stock[feed],0);
    assert.equal(f.ranch.pens[slot].readyAt,done);
    const p=memory(packed(current,f)),b=new current.FarmBook(p,T+500000);
    const busy=valid(b);
    assert.equal(busy.ranch.pens[slot].readyAt,done);
    denied(busy,request(current,busy,slot,'feedAnimal',T+500000),T+500000,/吃饱/);
    denied(busy,request(current,busy,slot,'collectAnimal',done-1),done-1,/还没有/);
    const req=request(current,busy,slot,'collectAnimal',done);
    b.play(req,done);
    b.play(req,done);
    const restored=valid(new current.FarmBook(p,done));
    assert.equal(restored.ranch.pens[slot].stock,1);
    assert.equal(restored.ranch.collected,f.ranch.collected+1);
    assert.equal(restored.tasks.herd.bee.collectAnimal.count,1);
    assert.equal(current.sellableProduct(restored,slot,done),1);
    assert.equal(JSON.parse(p.raw).revision,67);
});
test('reserved honey in a grape dish survives reload and can be consumed only once',()=>{
    const f=farm(previous),{slot,sell}=previous.LIVESTOCK.find(a=>a.id==='bee');
    const at=waiting(previous,f,'bee',0);
    timed(previous,f,slot,'collectAnimal',at);
    let now=at;
    while(now<at+14*DAY&&!previous.dailyMenu(f,now).choices.some(m=>m.id===11))now+=DAY;
    assert.ok(now<at+14*DAY);
    previous.act(f,{type:'takeMeal',slot:previous.dayOf(now),crop:11},now);
    assert.ok(previous.validFarm(f));
    const p=memory(packed(previous,f)),b=new current.FarmBook(p,now);
    const u=valid(b);
    assert.equal(current.sellableProduct(u,slot,now),0);
    denied(u,{...request(current,u,slot,'sellProduct',now),qty:1,cost:sell},now,/库存/);
    const serve={type:'serveMeal',slot:current.dayOf(now),crop:11};
    b.play(serve,now);
    const served=valid(b);
    assert.equal(served.ranch.pens[slot].stock,0);
    assert.equal(served.tasks.herd.bee.collectAnimal.count,1);
    assert.ok(served.yard.done);
    const raw=p.raw;
    b.play(serve,now);
    assert.equal(p.raw,raw);
});
test('storage rejection or lost acknowledgement on a tier boundary never duplicates the transaction',()=>{
    for(const persisted of [false,true]){
        const f=farm(previous),at=waiting(previous,f,'bee',9);
        const p=memory(packed(previous,f)),b=new current.FarmBook(p,at);
        const slot=current.LIVESTOCK.find(a=>a.id==='bee').slot;
        const req=request(current,valid(b),slot,'collectAnimal',at);
        const write=p.write;
        p.write=(k,s)=>{if(persisted){write(k,s);throw Error('lost ack');}return false;};
        b.play(req,at);
        assert.equal(b.issue,'save-failed');
        const pending=structuredClone(b.data.self);
        b.play(req,at);
        b.refresh(at+DAY);
        assert.deepEqual(b.data.self,pending);
        p.write=write;
        b.retry();b.retry();
        assert.deepEqual(valid(b),pending);
        const restored=valid(new current.FarmBook(p,at));
        assert.equal(restored.ranch.pens[slot].stock,10);
        assert.equal(restored.tasks.herd.bee.collectAnimal.count,10);
        assert.equal(tier(restored,'bee'),2);
        assert.equal(JSON.parse(p.raw).revision,67);
    }
});
