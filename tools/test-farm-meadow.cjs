'use strict';
// Node 24, local Git objects + synthetic in-memory stores. No live storage, clocks or UI hooks.
const {before,test}=require('node:test');
const assert=require('node:assert/strict');
const {load,memory,valid,refuses,T,KEY,BACK}=require('./test-farm-compat.cjs');
const STEP=7200000,DAY=86400000;
const {parse,stringify}=JSON;
const slots=[0,1,2,3,4,5,6,7];
let c,old,feedBudget;
before(async()=>{
    c=await load(20);
    old=await load(19);
    ({feedBudget}=await import('../assets/scripts/physics-v2/FarmSupply.ts'));
});
const levels=f=>[f.houses.small,f.houses.large];
const quantity=(f,t=T)=>c.grassState(f,t).count;
function animals(game,f,owned){
    const small=owned.every(i=>i<2);
    f.ranch={version:small?1:2,revision:200,collected:63,at:T,
        pens:game.LIVESTOCK.slice(0,small?2:Math.max(4,1+Math.max(...owned)))
            .map(({slot})=>({owned:owned.includes(slot),stock:0,readyAt:0}))};
}
function farm(owned=slots){
    const f=c.makeFarm(T);
    f.level=15;f.coins=5000;f.stock.fill(20);
    animals(c,f,owned);
    for(const i of owned){
        const h=c.houseOf(i);
        f.houses[h]=Math.max(f.houses[h],c.barnStep(i));
    }
    f.houses.grass=[2,3,4,6][f.houses.large-1];
    assert.ok(c.validFarm(f));
    return f;
}
function packed(game,f,schemaVersion=3){
    const data=new game.FarmBook(memory(),T).data;
    data.self=f;
    return stringify({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion,
        revision:66,appliedKeys:['growth:7'],data});
}
function ranch(f,slot,type='feedAnimal',ration='grass',at=T){
    const feed=type==='feedAnimal';
    const terms=feed?{qty:1,ration}:type==='adopt'?{cost:c.LIVESTOCK[slot].cost}:{};
    return {type,slot,quote:c.ranchQuote(f,slot,at,feed?ration:undefined),...terms};
}
function deny(f,a,now=T,pattern){
    const before=structuredClone(f);
    assert.throws(()=>c.act(f,a,now),pattern);
    assert.deepEqual(f,before);
}
function play(f,a,now=T){
    c.act(f,a,now);
    assert.ok(c.validFarm(f),a.type);
}
function commit(b,p,a,now=T){
    const rev=parse(p.raw).revision;
    const msg=b.play(a,now);
    const f=valid(b);
    assert.equal(parse(p.raw).revision,rev+1,msg);
    assert.deepEqual(parse(p.raw).data.self,f);
    return f;
}
test('the first chicken can be adopted for 18 at the strawberry gate, with no free animal or repeat grass',()=>{
    const f=c.makeFarm(T);
    assert.deepEqual(levels(f),[1,1]);
    assert.equal(quantity(f),0);
    deny(f,ranch(f,0,'adopt'),T,/草莓/);
    f.level=3;f.picked=11;
    f.yard={day:c.dayOf(T),pick:-1,rank:0,done:false,made:0,owned:[0,0,0],styles:[0,0,0]};
    f.tasks={version:1,id:8,count:2,day:c.dayOf(T),done:1,claimed:0,gems:0};
    f.plots[0]=c.cropAt(f,3,T-c.CROPS[3].time*1000,0);
    play(f,{type:'harvest',slot:0});
    assert.ok(c.ranchOpen(f)&&!f.ranch);
    assert.deepEqual(c.grassState(f,T),{cap:2,count:2,nextAt:0});
    const gold=f.coins;
    play(f,ranch(f,0,'adopt'));
    assert.equal(f.coins,gold-18);
    deny(f,ranch(f,0,'adopt'),T,/已有/);
    deny(f,c.upgradeAction(f,'small'),T,/等级/);
    f.stock[0]=c.reservedStock(f,T)[0]+3;
    for(let i=0;i<3;i++){
        play(f,ranch(f,0,'feedAnimal','crop'),T+i*60000);
        play(f,ranch(f,0,'collectAnimal'),T+(i+1)*60000);
    }
    assert.deepEqual([c.husbandry(f).level,c.barnLimit(f,'small'),quantity(f)],[2,2,2]);
});
test('100 builds only the small tier 3 and an independent 225 buys a rabbit without a duck',()=>{
    for(const balance of [99,100,325]){
        const f=farm([0]);
        play(f,c.upgradeAction(f,'small'));
        f.coins=balance;
        const offer=c.upgradeAction(f,'small');
        assert.deepEqual([offer.from,offer.to,offer.cost],[2,3,100]);
        for(const patch of [{house:'large'},{cost:0},{from:1},{to:4},{quote:''}])deny(f,{...offer,...patch});
        deny(f,{type:'expandBarn',slot:3,cost:0});
        f.coins++;deny(f,offer);f.coins--;
        if(balance<100){deny(f,offer,T,/金币/);continue;}
        const ranchBefore=structuredClone(f.ranch);
        play(f,offer);
        assert.deepEqual(levels(f),[3,1]);
        assert.equal(f.coins,balance-100);assert.deepEqual(f.ranch,ranchBefore);
        deny(f,offer);assert.equal(c.penOf(f,4).owned,false);
        const rabbit=ranch(f,4,'adopt');
        if(balance===100){deny(f,rabbit,T,/金币/);continue;}
        play(f,rabbit);deny(f,rabbit);
        assert.equal(f.coins,0);
        assert.deepEqual(f.ranch.pens.map(p=>p.owned),[true,false,false,false,true]);
    }
});
test('all six fees match ID gates and never grant grass, residents or cross-house upgrades',()=>{
    const f=farm([0]),gold=f.coins;
    const specs=[['hen','duck','angora-rabbit','bee'],['cow','sheep','goat','alpaca']];
    for(const [index,h] of ['small','large'].entries()){
        const prices=index?[0,65,140,250]:[0,40,100,180];
        for(const [k,id] of specs[index].entries()){
            const i=c.LIVESTOCK.find(a=>a.id===id).slot;
            assert.deepEqual([c.houseOf(i),c.barnStep(i),c.upgradeCost(h,k+1)],[h,k+1,prices[k]]);
            if(k)play(f,c.upgradeAction(f,h));
            assert.equal(c.grassState(f,T).cap,index?[2,3,4,6][k]:2);
            assert.equal(quantity(f),2);
            assert.equal(f.houses[index?'small':'large'],index?4:1);
        }
        deny(f,c.upgradeAction(f,h));
    }
    assert.equal(gold-f.coins,775);
    assert.equal(f.ranch.pens.filter(p=>p.owned).length,1);
    assert.equal(c.CROPS.length,12);
});
test('capped recovery ignores surplus hours and a second upgrade keeps partial intervals and offline time',()=>{
    const f=farm([0,1]),late=T+10*DAY;
    play(f,ranch(f,1),T);
    assert.deepEqual(c.grassState(f,T+STEP-1),{count:1,cap:2,nextAt:T+STEP});
    assert.deepEqual(c.grassState(f,T+STEP),{count:2,cap:2,nextAt:0});
    const before=structuredClone(f);
    for(let i=0;i<200;i++)assert.equal(quantity(f,late+i),2);
    assert.deepEqual(f,before);
    assert.equal(c.penOf(f,1).stock,0);
    play(f,c.upgradeAction(f,'large'),late);
    assert.deepEqual(c.grassState(f,late),{count:2,cap:3,nextAt:late+STEP});
    play(f,c.upgradeAction(f,'large'),late+STEP/2);
    assert.deepEqual(c.grassState(f,late+STEP),{count:3,cap:4,nextAt:late+2*STEP});
    deny(f,c.upgradeAction(f,'large'),late+1,/校准/);
    play(f,c.upgradeAction(f,'large'),late+10*STEP);
    assert.deepEqual(c.grassState(f,late+10*STEP),{count:4,cap:6,nextAt:late+11*STEP});
    const far=late+20*STEP;
    play(f,ranch(f,1,'collectAnimal',undefined,far),far);
    assert.equal(c.penOf(f,1).stock,1);
    play(f,ranch(f,1,'feedAnimal','grass',far),far);
    assert.deepEqual(c.grassState(f,far),{count:5,cap:6,nextAt:far+STEP});
    assert.equal(quantity(f,far-DAY),5);
});
test('feed quotes bind food, pen, stock, date and recovery boundary, even when the crop is affordable',()=>{
    const f=farm(),first=ranch(f,1),initial=structuredClone(f.stock);
    deny(f,{...first,ration:'crop'});
    deny(f,{...first,ration:'flowers'});
    deny(f,{...first,qty:2});
    deny(f,{...first,slot:3});
    deny(f,first,T+DAY);
    f.stock[2]++;deny(f,first);f.stock[2]--;
    play(f,first);
    deny(f,first);deny(f,ranch(f,1));
    deny(f,ranch(f,1),c.penOf(f,1).readyAt,/先收取/);
    assert.deepEqual(initial,f.stock);
    const stale=ranch(f,3);
    deny(f,stale,T+STEP);
    for(const i of [0,2,4,6])deny(f,ranch(f,i),T,/牧草/);
    for(const i of [3,5,7])play(f,ranch(f,i));
    assert.equal(quantity(f),2);
    assert.deepEqual(f.stock,initial);
    for(const i of [1,3,5,7]){
        const spec=c.LIVESTOCK[i];
        assert.equal(c.penOf(f,i).readyAt,T+spec.time*1000);
        assert.equal(f.tasks.herd[spec.id].feedAnimal.count,1);
        assert.equal(f.tasks.herd[spec.id].collectAnimal.count,0);
    }
    play(f,ranch(f,5,'collectAnimal'),T+720000);
    play(f,ranch(f,5,'feedAnimal','crop'),T+720000);
    assert.equal(f.stock[6],initial[6]-1);
    assert.equal(quantity(f,T+720000),2);
});
test('two taps and two independent writers race for one portion, only the first starts production',()=>{
    const f=farm();
    Object.assign(f.houses,{at:T,grass:1,nextAt:T+STEP});
    const p=memory(packed(c,f)),a=new c.FarmBook(p,T),b=new c.FarmBook(p,T);
    const cow=ranch(f,1),sheep=ranch(f,3),first=commit(a,p,cow);
    const saved=p.raw;
    a.play(sheep,T);
    b.play(sheep,T);
    assert.equal(b.issue,'conflict');
    b.retry();assert.deepEqual(valid(b),first);
    assert.equal(saved,p.raw);
    assert.equal(quantity(first),0);
    assert.equal(c.penOf(first,3).readyAt,0);
    deny(first,ranch(first,3),T,/牧草/);
    const again=new c.FarmBook(p,T+STEP);
    assert.equal(quantity(valid(again),T+STEP),1);
    const second=commit(again,p,ranch(valid(again),3,'feedAnimal','grass',T+STEP),T+STEP);
    assert.equal(quantity(second,T+STEP),0);
    assert.equal(second.houses.nextAt,T+2*STEP);
    assert.equal(c.penOf(second,1).stock,0);
});
for(const fault of ['rejected','discarded','lost-ack'])test('grass transaction survives '+fault+' without a second feeding',()=>{
    const f=farm(),p=memory(packed(c,f)),b=new c.FarmBook(p,T);
    const request=ranch(f,5),write=p.write;
    p.write=(k,s)=>{
        assert.equal(k,KEY);
        if(fault==='lost-ack'){write(k,s);throw Error('lost');}
        return fault==='discarded';
    };
    b.play(request,T);assert.equal(b.issue,'save-failed');
    const pending=structuredClone(b.data.self);
    b.refresh(T+DAY);b.play(request,T);
    assert.deepEqual(b.data.self,pending);
    p.write=write;b.retry();b.retry();assert.deepEqual(valid(b),pending);
    assert.equal(parse(p.raw).revision,67);
    assert.equal(pending.tasks.herd.goat.feedAnimal.count,1);
    assert.equal(quantity(pending),5);
    const reboot=new c.FarmBook(p,T);reboot.play(request,T);
    assert.deepEqual(valid(reboot),pending);
    assert.equal(parse(p.raw).revision,67);
});
test('grass never expands the daily draw, and completed feeding releases only its corresponding ration',()=>{
    const f=farm([0,5,7]);f.stock.fill(0);
    for(let seed=0;seed<75;seed++){
        f.seedId=seed;
        assert.ok(c.farmTasks(f,T).daily.every(d=>d.animal===-1));
    }
    f.stock[6]=2;
    for(f.seedId=0;f.seedId<1000;f.seedId++){
        if(c.farmTasks(f,T).daily.filter(d=>d.animal>0).length===2)break;
    }
    assert.ok(f.seedId<1000);
    play(f,{type:'enterTasks'});
    const ids=f.tasks.daily.map(d=>d.key);
    assert.equal(feedBudget(f,6,T),2);
    assert.equal(c.mealSafe(f,{needs:[{i:6,qty:1}]},T),false);
    play(f,ranch(f,5));
    assert.equal(feedBudget(f,6,T),1);
    assert.equal(c.mealSafe(f,{needs:[{i:6,qty:1}]},T),true);
    play(f,ranch(f,7));
    assert.equal(feedBudget(f,6,T),0);
    assert.equal(f.stock[6],2);
    assert.deepEqual(f.tasks.daily.map(d=>d.key),ids);
    assert.equal(f.tasks.daily.reduce((sum,d)=>sum+d.gems,0),5);
});

function previous(owned=[0],barn=1){
    const f=old.makeFarm(T);
    f.level=15;f.coins=900;f.picked=48;f.barn=barn;
    if(owned.length)animals(old,f,owned);
    return f;
}
function migrate(f,compact=false){
    assert.ok(old.validFarm(f));
    const env=parse(packed(old,f,2));
    if(compact)for(const h of [env.data.self,...env.data.homes]){
        delete h.barn;
        h.seeds.length=h.stock.length=6;
    }
    const raw=stringify(env),p=memory(raw);
    valid(new old.FarmBook(p,T));
    const b=new c.FarmBook(p,T);
    const current=valid(b);
    assert.equal(p.raw,raw);
    assert.deepEqual(p.writes,[]);
    return {b,p,raw,current};
}
test('each previous built tier preserves both entitlements even below personal rank and creates just one exact checkpoint',()=>{
    for(const barn of [1,2,3]){
        const f=previous([0],barn);
        f.level=1;
        f.ranch.collected=0;
        old.act(f,{type:'enterTasks'},T);
        const {b,p,current,raw}=migrate(f);
        assert.deepEqual(levels(current),[barn+1,barn+1]);
        assert.deepEqual(current.tasks,f.tasks);
        assert.deepEqual(current.ranch,f.ranch);
        assert.equal(quantity(current),2);
        deny(current,ranch(current,2,'adopt'),T,/种植/);
        p.data.set('naiwa.garden.local:before-119','older snapshot');
        p.data.set('naiwa.garden.local:before-118','earliest snapshot');
        const next=commit(b,p,{type:'buy',crop:0,qty:1,cost:3});
        assert.deepEqual(p.writes,[BACK,KEY]);
        assert.equal(p.read(BACK),raw);
        assert.equal(parse(p.raw).schemaVersion,3);
        assert.deepEqual(parse(p.raw).appliedKeys,['growth:7']);
        assert.equal(next.barn,undefined);
        assert.equal(next.coins,897);
        refuses(old,p,'future-schema');
        const again=new c.FarmBook(p,T+1);
        assert.deepEqual(valid(again),next);
        commit(again,p,{type:'buy',crop:0,qty:1,cost:3},T+1);
        assert.equal(p.writes.filter(k=>k===BACK).length,1);
        assert.equal(p.read('naiwa.garden.local:before-119'),'older snapshot');
        assert.equal(p.read('naiwa.garden.local:before-118'),'earliest snapshot');
    }
});
test('a closed old farm starts at 1/1, six-slot hill progress survives, and a current farm never migrates again',()=>{
    const closed=previous([]);
    const first=migrate(closed,true);
    assert.deepEqual(levels(first.current),[1,1]);
    assert.equal(quantity(first.current),0);
    const f=previous([0]);
    const {current}=migrate(f,true);
    assert.deepEqual(levels(current),[3,3]);
    assert.equal(current.ranch.pens.length,2);
    assert.equal(current.stock.length,12);
    assert.deepEqual(current.seeds.slice(6),Array(6).fill(0));
    const next=farm([0]),p=memory(packed(c,next));
    for(let i=0;i<3;i++){
        const b=new c.FarmBook(p,T+i);
        commit(b,p,{type:'enterTasks'},T+i);
        assert.deepEqual(levels(valid(b)),[1,1]);
    }
    assert.equal(p.read(BACK),undefined);
});
test('grandfather only the higher resident side, retaining stored goods, ready and active production across restarts',()=>{
    for(const [i,expected] of [[4,[3,2]],[5,[2,3]],[6,[4,2]],[7,[2,4]]]){
        for(const at of [0,T,T+old.LIVESTOCK[i].time*1000]){
            const f=previous([0,i]);
            Object.assign(f.ranch.pens[i],{stock:4,readyAt:at});
            const {b,p,current}=migrate(f);
            assert.deepEqual(levels(current),expected);
            assert.deepEqual(current.ranch,f.ranch);
            deny(current,ranch(current,i,'adopt'),T,/已有/);
            const next=commit(b,p,{type:'enterTasks'});
            assert.deepEqual(next.ranch,f.ranch);
            assert.equal(next.coins,f.coins);
            assert.deepEqual(valid(new c.FarmBook(p,T)),next);
        }
    }
});
test('native 1.1.19 guest and return quotes, claimed dailies and revision survive the first paid transaction',()=>{
    const f=previous([0,7],3);
    f.ranch.pens[7].stock=1;
    f.stock[0]=5;f.stock[1]=4;
    for(f.seedId=0;f.seedId<100;f.seedId++){
        if(old.farmTasks(f,T).daily.some(d=>d.kind==='login'))break;
    }
    old.act(f,{type:'picnic',slot:0},T);
    old.act(f,{type:'picnic',slot:1},T);
    assert.equal(f.ticket.guest.item,'alpaca-fiber');
    old.act(f,{type:'switchOrder',slot:f.orders,quote:old.saleQuote(f,T)},T);
    const d=old.farmTasks(f,T).daily.find(d=>d.count>=d.goal);
    assert.ok(d);
    old.act(f,{type:'claimDaily',slot:d.id,crop:old.dayOf(T),quote:d.key},T);
    const {b,p,raw,current}=migrate(f);
    assert.deepEqual(current.ticket,f.ticket);
    assert.deepEqual(current.tasks,f.tasks);
    assert.equal(c.order(current).price,90);
    assert.equal(c.sellableProduct(current,7,T),0);
    const paid=commit(b,p,ranch(current,2,'adopt'));
    assert.equal(paid.coins,f.coins-95);
    assert.equal(p.read(BACK),raw);
    const again=new c.FarmBook(p,T);
    assert.deepEqual(valid(again).ticket,f.ticket);
    assert.deepEqual(valid(again).tasks,f.tasks);
    const returned=commit(again,p,{type:'returnOrder',slot:f.orders,quote:c.saleQuote(paid,T)});
    assert.deepEqual(returned.ticket,{...f.ticket,route:'returned'});
    assert.equal(c.order(returned).price,f.ticket.price);
    assert.equal(c.sellableProduct(returned,7,T),1);
});
test('1.1.19 porridge keeps its last wheat, grass starts goat production, serve once and sell surplus across reboot',()=>{
    const f=previous([0,5],2);
    f.level=6;f.stock[0]=5;f.stock[1]=4;f.stock[2]=8;f.stock[6]=1;
    f.ranch.pens[5].stock=1;
    for(f.seedId=0;f.seedId<100;f.seedId++){
        if(!old.farmTasks(f,T).daily.some(d=>d.animal===5))break;
    }
    old.act(f,{type:'order',slot:0},T);
    old.act(f,{type:'order',slot:1},T);
    assert.equal(old.dailyMenu(f,T).choices[2].id,10);
    old.act(f,{type:'takeMeal',slot:old.dayOf(T),crop:10},T);
    const {b,p,current}=migrate(f);
    assert.equal(current.yard.recipeId,'goat-porridge');
    assert.equal(c.reservedStock(current,T)[6],1);
    assert.equal(c.spareFeed(current,5,T),0);
    deny(current,ranch(current,5,'feedAnimal','crop'));
    const fed=commit(b,p,ranch(current,5));
    assert.equal(fed.stock[6],1);
    assert.equal(quantity(fed),1);
    const at=T+720000;
    const reboot=new c.FarmBook(p,at);
    const collected=commit(reboot,p,ranch(valid(reboot),5,'collectAnimal',undefined,at),at);
    assert.equal(c.sellableProduct(collected,5,at),1);
    assert.equal(collected.tasks.herd.goat.feedAnimal.count,1);
    assert.equal(collected.tasks.herd.goat.collectAnimal.count,1);
    const served=commit(reboot,p,{type:'serveMeal',slot:c.dayOf(at),crop:10},at);
    assert.equal(served.stock[6],0);
    assert.equal(served.coins,900+17+37+105);
    const sold=commit(reboot,p,{...ranch(served,5,'sellProduct',undefined,at),cost:48,qty:1},at);
    assert.equal(sold.coins,900+17+37+105+48);
    assert.equal(sold.ranch.pens[5].stock,0);
    assert.equal(sold.yard.made,1);
    const final=new c.FarmBook(p,at+1);
    assert.deepEqual(valid(final),sold);
    const done=p.raw;
    final.play({type:'serveMeal',slot:c.dayOf(at),crop:10},at+1);
    assert.equal(p.raw,done);
});
test('invalid legacy or current tiers, stock, clocks and unknown rules never overwrite stored bytes',()=>{
    const historical=packed(old,previous(),2),current=packed(c,farm());
    for(const [base,mutations] of [
        [historical,[f=>f.barn=7,f=>f.ranch.revision=1,f=>f.houses={version:2}]],
        [current,[f=>f.houses.version=2,f=>f.houses.large=3,f=>f.houses.small=5,f=>f.houses.grass=7,
            f=>f.houses.at=-1,f=>f.houses.nextAt=T,f=>f.houses.revision=-1,f=>delete f.houses,f=>f.barn=3]]
    ])for(const patch of mutations){
        const obj=parse(base);patch(obj.data.self);
        const corrupt=stringify(obj),p=memory(corrupt);
        p.data.set(BACK,historical);
        const b=new c.FarmBook(p,T);
        assert.equal(b.issue,'invalid-save',patch.toString());
        if(obj.data.self.houses?.version===2)assert.equal(b.canRestore,false);
        b.refresh(T+DAY);b.retry();b.play({type:'enterTasks'},T);
        assert.equal(p.raw,corrupt);assert.deepEqual(p.writes,[]);
    }
});
test('restore follows 120, 119, 118 in order and never bypasses a damaged recent checkpoint',()=>{
    const keys=[BACK,'naiwa.garden.local:before-119','naiwa.garden.local:before-118'];
    for(let n=0;n<3;n++){
        const p=memory('{damaged');
        for(let k=n;k<3;k++){
            const f=previous();f.coins=500+k;
            p.data.set(keys[k],packed(old,f,2));
        }
        const b=new c.FarmBook(p,T);
        assert.equal(b.canRestore,true);
        assert.equal(b.restoreBackup(),true);
        assert.equal(valid(b).coins,500+n);
        assert.equal(p.read('naiwa.garden.local:damaged-120'),'{damaged');
        p.raw='{broken';p.data.set(keys[n],'{bad');
        assert.equal(new c.FarmBook(p,T).canRestore,false);
    }
});
