'use strict';
// Node 24, current TypeScript sources only. No wall clock, private storage or rendering.
const test = require('node:test');
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const { resolve } = require('node:path');
registerHooks({resolve(id, context, next) {
    if (/^\.\/Farm\w+$/.test(id))
        return { shortCircuit: true, url: new URL(id + '.ts', context.parentURL).href };
    return next(id, context);
}});
const src = resolve(__dirname,'../assets/scripts/physics-v2');
const { act, validTasks, farmTasks, dayOf, ranchQuote, diamonds, CROPS, LIVESTOCK, makeFarm, cropAt, penOf, spareFeed, reservedStock, validRanch } = require(resolve(src,'FarmCore.ts'));
const { residents } = require(resolve(src,'FarmSupply.ts'));
const { DAILY_GEMS } = require(resolve(src,'FarmCatalog.ts'));
const { drawDaily, dailyKey, validPick } = require(resolve(src,'FarmDaily.ts'));
const T = Date.UTC(2026,0,1,4), DAY = 86400000, MIDNIGHT = Date.UTC(2026,0,1,16);
const names = ['hen','cow','duck','sheep'];
const six = [...names,'angora-rabbit','goat'];
const eight = [...six,'bee','alpaca'];
const animal = name => LIVESTOCK.findIndex(a => a.id === name);
const veg = id => CROPS.findIndex(c => c.id === id);
function village(now,owned = names) {
    const f = makeFarm(now);
    f.level = 8;
    f.stock.fill(8);
    f.seeds.fill(4);
    f.plots[0] = cropAt(f,veg('radish'),now-45000,0);
    f.plots[1] = cropAt(f,veg('tomato'),now,1);
    f.plots[1].trouble = 'weed';
    if (owned.length) {
        const version = owned.some(id => animal(id)>1)?2:1;
        const hill = owned.some(id => animal(id)>3);
        const full = owned.some(id => animal(id)>5);
        const tier = full?4:hill?3:2;
        Object.assign(f.houses,{small:tier,large:tier,grass:full?6:hill?4:3});
        f.ranch = {version,at:now,revision:full?160:100,collected:full?63:hill?24:8,
            pens:LIVESTOCK.slice(0,version===1?2:full?8:hill?6:4).map(a=>({owned:owned.includes(a.id),readyAt:0,stock:0}))};
    }
    assert.ok(validRanch(f));
    return f;
}
function board(f,now,seed,recent=[]) {
    const before=structuredClone(f);
    const tasks=drawDaily(f,now,seed,recent);
    assert.deepEqual(f,before);
    assert.deepEqual(tasks,drawDaily(structuredClone(f),now,seed,structuredClone(recent)));
    assert.equal(tasks.length,3);
    assert.equal(tasks.reduce((total,_,slot)=>total+DAILY_GEMS[slot],0),5);
    assert.equal(new Set(tasks.map(dailyKey)).size,3);
    assert.ok(tasks.findIndex(t=>t.kind==='login')<=0);
    assert.ok(tasks.every(validPick));
    const field=tasks.filter(t=>t.animal<0);
    assert.ok(field.some(t=>['plant','harvest','water','care','viewField'].includes(t.kind)));
    assert.equal(new Set(field.map(t=>t.kind)).size,field.length);
    const herd=tasks.filter(t=>t.animal>=0);
    assert.equal(new Set(herd.map(t=>t.animal)).size,herd.length);
    const needs=new Map();
    for(const t of herd) {
        const i=t.animal,p=penOf(f,i),a=LIVESTOCK[i],limit=MIDNIGHT+Math.floor((now-T)/DAY)*DAY;
        assert.ok(p.owned&&p.readyAt<limit);
        if(t.kind==='collectAnimal'&&p.readyAt)continue;
        if(t.kind==='collectAnimal')assert.ok(now+a.time*1000<limit);
        needs.set(a.feed,(needs.get(a.feed)??0)+1);
        assert.ok(needs.get(a.feed)<=spareFeed(f,i,now));
    }
    return tasks;
}

test('45 Beijing days per profile • replay, daily variety, farm/ranch mix and shared diamond budget',()=>{
    const coverage = new Set(), summary = [];
    for(const mode of ['locked','hen','cow','duck+sheep','working','reserved','ready','all','23:59',
        'six','six-working','six-ready','six-reserved','six-23:59','one-radish','hill-only',
        'eight','eight-working','eight-ready','eight-reserved','eight-23:59','one-wheat','no-sunflower']){
        let singles=0,doubles=0,checkins=0;
        const different=new Set(),recent=[];
        for(let n=0;n<45;n++) {
            const last=mode.endsWith('23:59');
            const tick=last?MIDNIGHT-60000:T;
            const now=tick+n*DAY;
            const expanded=mode.startsWith('six')||mode==='hill-only'||mode==='one-radish';
            const full=mode.startsWith('eight')||mode==='one-wheat'||mode==='no-sunflower';
            const f=village(now,mode==='locked'?[]:mode==='hen'||mode==='cow'?[mode]:full?eight:expanded?six:names);
            if(mode==='no-sunflower')f.stock[veg('sunflower')]=0;
            if(mode==='one-wheat'){
                f.stock=reservedStock(f,now);f.stock[veg('wheat')]++;
            }
            if(mode.endsWith('reserved')||mode.endsWith('ready')||mode==='one-radish'||mode==='hill-only')
                f.stock=reservedStock(f,now);
            if(mode==='one-radish')f.stock[veg('radish')]++;
            if(mode==='hill-only'){
                f.stock[veg('wheat')]++;
                f.ranch.pens[animal('angora-rabbit')].readyAt=now+60000;
            }
            if(mode==='duck+sheep')for(const id of ['hen','cow']){
                const food=LIVESTOCK[animal(id)].feed;
                f.stock[food]=reservedStock(f,now)[food];
            }
            if(mode.endsWith('working')||mode.endsWith('ready'))f.ranch.pens.forEach((p,i)=>{
                p.readyAt=mode.endsWith('ready')?now:now+500*LIVESTOCK[i].time;
            });
            assert.ok(validRanch(f));
            const tasks=board(f,now,12345,recent);
            const keys=tasks.map(dailyKey).sort();
            if(!last)assert.notDeepEqual(keys,recent[0]);
            if(last)assert.deepEqual(keys,['login','viewField','viewStorage']);
            different.add(keys.join(' '));
            if(keys.includes('login'))checkins++;
            recent.unshift(keys);recent.length=Math.min(recent.length,3);
            const herd=tasks.filter(t=>t.animal>=0);
            if(mode==='locked'||mode.endsWith('reserved')||last)assert.equal(herd.length,0);
            else assert.ok(herd.length===1||herd.length===2);
            if(mode.endsWith('ready'))assert.ok(herd.every(t=>t.kind==='collectAnimal'));
            if(mode==='no-sunflower')assert.ok(herd.every(h=>h.animal!==animal('bee')));
            if(mode==='one-wheat'){
                assert.equal(herd.length,1);
                assert.ok(['alpaca','goat'].includes(LIVESTOCK[herd[0].animal].id));
            }
            if(mode==='one-radish'){
                assert.equal(herd.length,1);
                assert.ok(['hen','angora-rabbit'].includes(LIVESTOCK[herd[0].animal].id));
            }
            if(mode==='hill-only')assert.ok(herd.every(t=>t.animal===4||t.animal===5));
            if(mode==='duck+sheep')assert.ok(herd.every(t=>['duck','sheep'].includes(LIVESTOCK[t.animal].id)));
            if(herd.length===1)singles++;
            if(herd.length===2)doubles++;
            for(const task of herd)coverage.add(dailyKey(task));
        }
        if(!mode.endsWith('23:59'))assert.ok(checkins<45);
        if(mode==='all')assert.ok(doubles>0&&doubles<singles);
        summary.push({mode,boards:different.size,singles,doubles,checkins});
    }
    console.table(summary);
    for(const id of eight)for(const verb of ['feedAnimal','collectAnimal'])assert.ok(coverage.has(verb+':'+id));
});
test('no unavailable seeds, purchase, timer shortcut or tomorrow-only production is required',()=>{
    const now=MIDNIGHT-70000;
    const f=village(now,['cow']);
    f.seeds.fill(0);f.coins=0;f.bags=0;
    f.plots.fill(null);
    f.stock=reservedStock(f,now);
    for(let n=0;n<25;n++)assert.deepEqual(board(f,now,n).map(dailyKey).sort(),['login','viewField','viewStorage']);
    const cow=animal('cow'),p=f.ranch.pens[cow];
    f.stock[LIVESTOCK[cow].feed]++;
    for(let n=0;n<25;n++)assert.deepEqual(board(f,now,n).filter(t=>t.animal>=0).map(dailyKey),['feedAnimal:cow']);
    p.readyAt=MIDNIGHT+100;
    f.seeds[veg('watermelon')]=1;
    for(let n=0;n<25;n++){
        const tasks=board(f,now,n);
        assert.ok(tasks.every(t=>t.animal<0&&t.kind!=='harvest'&&t.goal===1));
    }
    p.readyAt=now+5000;
    f.seeds.fill(0);f.stock=reservedStock(f,now);
    for(let n=0;n<25;n++)assert.ok(board(f,now,n).some(t=>dailyKey(t)==='collectAnimal:cow'));
});
test('one unit of feed cannot serve two animals even in an expanded shared-feed catalog',()=>{
    const cow=animal('cow'),hen=animal('hen'),prev=LIVESTOCK[cow];
    LIVESTOCK[cow]={...prev,feed:LIVESTOCK[hen].feed,feedId:LIVESTOCK[hen].feedId};
    try {
        const f=village(T,['hen','cow']);
        f.stock=reservedStock(f,T);
        f.stock[LIVESTOCK[hen].feed]++;
        for(let n=0;n<100;n++)assert.equal(board(f,T,n).filter(t=>t.animal>=0).length,1);
        f.ranch.pens[hen].readyAt=T;
        assert.ok(Array.from({length:100},(_,n)=>board(f,T,n)).some(tasks=>
            tasks.some(t=>dailyKey(t)==='collectAnimal:hen')&&tasks.some(t=>t.animal===cow)));
    } finally {
        LIVESTOCK[cow]=prev;
    }
});
test('the last free radish can feed either animal, never both, and leaves a ready product collectible',()=>{
    const hen=animal('hen'),rabbit=animal('angora-rabbit'),food=veg('radish');
    for(const first of [hen,rabbit]){
        const other=first===hen?rabbit:hen;
        const f=village(T,['hen','angora-rabbit']);
        f.stock=reservedStock(f,T);
        assert.equal(f.stock[food],3);
        f.stock[food]++;
        const request=slot=>({type:'feedAnimal',slot,qty:1,quote:ranchQuote(f,slot,T)});
        const stale=request(other);
        act(f,request(first),T);
        assert.equal(f.stock[food],3);
        const saved=structuredClone(f);
        assert.throws(()=>act(f,stale,T),/更新/);
        assert.throws(()=>act(f,request(other),T),/没有多余的萝卜/);
        assert.deepEqual(f,saved);
        const ready=penOf(f,first).readyAt;
        assert.equal(ready-T,LIVESTOCK[first].time*1000);
        act(f,{type:'collectAnimal',slot:first,quote:ranchQuote(f,first,ready)},ready);
        assert.equal(penOf(f,first).stock,1);
        assert.equal(spareFeed(f,other,ready),0);
        assert.ok(validTasks(f)&&validRanch(f));
    }
});

test('one wheat frees a single feeder, and an idle hive cannot produce honey without a sunflower',()=>{
    for(const first of ['goat','alpaca']){
        const f=village(T,eight);
        const other=animal(first==='goat'?'alpaca':'goat');
        const a=animal(first),bee=animal('bee');
        f.stock=reservedStock(f,T);f.stock[veg('wheat')]++;
        const request=slot=>({type:'feedAnimal',slot,qty:1,quote:ranchQuote(f,slot,T)});
        const pending=request(other);
        act(f,request(a),T);
        assert.equal(spareFeed(f,other,T),0);
        assert.throws(()=>act(f,pending,T),/更新/);
        assert.throws(()=>act(f,request(other),T),/没有多余的小麦/);
        assert.throws(()=>act(f,request(bee),T),/向日葵/);
        for(let i=0;i<45;i++){
            const tasks=board(f,T,i).filter(t=>t.animal>=0);
            assert.deepEqual(tasks.map(dailyKey),['collectAnimal:'+first]);
        }
    }
});

test('one available plot supports one sequence of actions while long crops occupy the other beds near midnight',()=>{
    const now=MIDNIGHT-70000;
    const potato=veg('potato'),wheat=veg('wheat'),radish=veg('radish');
    for(const mode of ['ripe','empty','blocked'])for(let seed=0;seed<45;seed++){
        const f=village(now,six);
        f.seedId=seed;
        f.coins=f.bags=0;
        f.stock=reservedStock(f,now);
        f.seeds.fill(0);
        f.seeds[wheat]=3;
        f.plots=f.plots.map((_,i)=>({...cropAt(f,potato,now,i),wet:true,trouble:''}));
        if(mode==='empty'){f.plots[0]=null;f.seeds[radish]=1;}
        if(mode==='ripe')f.plots[0]=cropAt(f,potato,now-CROPS[potato].time*1000,0);
        for(const p of f.ranch.pens)p.readyAt=MIDNIGHT+1;
        // The hen cannot actually run for 70 s. Its empty pen has no available feed.
        f.ranch.pens[0].readyAt=0;
        assert.ok(validRanch(f));
        act(f,{type:'enterTasks'},now);
        const tasks=farmTasks(f,now).daily;
        assert.ok(tasks.every(t=>t.animal===-1&&t.goal===1));
        if(mode==='blocked')assert.deepEqual(tasks.map(dailyKey).sort(),['login','viewField','viewStorage']);
        for(const t of tasks)if(t.kind==='viewStorage'||t.kind==='viewField')act(f,{type:t.kind},now);
        if(mode==='ripe')act(f,{type:'harvest',slot:0},now);
        if(mode!=='blocked'){
            act(f,{type:'plant',crop:mode==='empty'?radish:wheat,slot:0},now);
            act(f,{type:'water',slot:0},now);
        }
        const finish=now+30000;
        if(mode==='empty')act(f,{type:'harvest',slot:0},finish);
        for(const t of farmTasks(f,finish).daily){
            assert.equal(t.count,t.goal);
            act(f,{type:'claimDaily',slot:t.id,crop:dayOf(finish),quote:t.key},finish);
        }
        assert.equal(diamonds(f),5);
        assert.equal(f.coins,0);
        assert.ok(validTasks(f)&&validRanch(f));
    }
});

test('saved target validation rejects unknown actions, forged counts and swapped targets',()=>{
    const pick={kind:'feedAnimal',animal:animal('hen'),crop:-1,goal:1};
    assert.equal(validPick(pick),true);
    assert.equal(dailyKey(pick),'feedAnimal:hen');
    for(const invalid of [null,{},...['constructor','unknown','water','plant','care'].map(kind=>({...pick,kind})),
        {...pick,crop:veg('tomato')},{...pick,animal:LIVESTOCK.length},{...pick,goal:2},{...pick,goal:'1'},
        {...pick,animal:-1,kind:'harvest',crop:CROPS.length},{...pick,animal:-1,kind:'water',goal:3}])
        assert.equal(validPick(invalid),false);
});
test('270 actual farm boards can finish and pay exactly 5 gems with no purchases or time skips across midnight',()=>{
    for(const mode of ['seed','farm','production','23:59','six','eight'])for(let n=0;n<45;n++){
        const now=(mode==='23:59'?MIDNIGHT-1000:T)+n*DAY;
        const f=mode==='seed'?makeFarm(now):village(now,mode==='farm'?[]:mode==='six'?six:mode==='eight'?eight:names);
        f.coins=0;f.bags=0;f.seedId=12345;
        if(mode==='production'||mode==='six'||mode==='eight')f.ranch.pens.forEach((p,i)=>{
            if((n+i)%3===1)p.readyAt=now;
            if((n+i)%3===2)p.readyAt=now+LIVESTOCK[i].time*500;
        });
        act(f,{type:'enterTasks'},now);
        const daily=at=>farmTasks(f,at).daily;
        const tasks=daily(now);
        const qty=kind=>tasks.find(t=>t.kind===kind)?.goal??0;
        for(const t of tasks)if(t.kind==='viewStorage'||t.kind==='viewField')act(f,{type:t.kind},now);
        if(qty('care'))act(f,{type:'weed',slot:1},now);
        const harvest=tasks.find(t=>t.kind==='harvest');
        const need=Math.max(qty('plant'),qty('water')-Number(!!f.plots[1]),
            qty('harvest')-f.plots.filter(Boolean).length);
        const start=f.plots.indexOf(null);
        for(let k=0;k<need;k++)act(f,{type:'plant',slot:start+k,crop:veg('radish')},now);
        for(let k=0;k<qty('water');k++)act(f,{type:'water',slot:f.plots.findIndex(p=>p&&!p.wet&&p.end>now)},now);

        const events=[];
        for(const t of tasks.filter(t=>t.animal>=0)){
            const slot=t.animal,pen=penOf(f,slot);
            const at=Math.max(now,pen.readyAt);
            if(t.kind==='collectAnimal'){
                if(!pen.readyAt)events.push({at:now,type:'feedAnimal',slot});
                events.push({at:pen.readyAt?at:now+LIVESTOCK[slot].time*1000,type:'collectAnimal',slot});
            }else{
                if(pen.readyAt)events.push({at,type:'collectAnimal',slot});
                events.push({at,type:'feedAnimal',slot});
            }
        }
        let finish=now;
        for(const event of events.sort((a,b)=>a.at-b.at)){
            const {at,type,slot}=event;
            const args=type==='feedAnimal'?{qty:1}:{};
            act(f,{type,slot,...args,quote:ranchQuote(f,slot,at)},at);
            finish=at;
        }
        if(harvest)for(let k=0;k<harvest.goal;k++){
            const slot=f.plots.findIndex(p=>p&&(harvest.crop<0||p.crop===harvest.crop));
            finish=Math.max(finish,f.plots[slot].end);
            act(f,{type:'harvest',slot},finish);
        }
        assert.equal(dayOf(finish),dayOf(now));
        assert.deepEqual(daily(finish).map(t=>t.key),tasks.map(t=>t.key));
        for(const d of daily(finish)){
            assert.equal(d.count,d.goal,mode+' day '+n+' '+d.key);
            const a={type:'claimDaily',slot:d.id,crop:dayOf(finish),quote:d.key};
            act(f,a,finish);
            const saved=structuredClone(f);
            assert.throws(()=>act(f,a,finish),/已领取/);
            assert.deepEqual(f,saved);
        }
        assert.equal(f.coins,0);
        assert.equal(diamonds(f),5);
        assert.equal(f.tasks.bonusXp,tasks.filter(t=>t.animal>=0).length);
        assert.ok(validTasks(f)&&validRanch(f));
    }
});
test('a temporary 14-crop / 9-animal catalog reaches extra targets and keeps an existing board pinned',()=>{
    const prior=village(T);
    act(prior,{type:'enterTasks'},T);
    const slots=farmTasks(prior,T).daily;
    const cropCount=CROPS.length,animalCount=LIVESTOCK.length;
    try {
        // Test-only runtime inventory. Neither the production config nor assets are changed.
        while(CROPS.length<14){
            const slot=CROPS.length;
            CROPS.push({...CROPS[0],slot,id:'test-crop-'+slot,starter:0,level:8});
        }
        const crop=CROPS.length-1;
        while(LIVESTOCK.length<9){
            const slot=LIVESTOCK.length;
            residents['test-animal-'+slot]=['small',4];
            LIVESTOCK.push({...LIVESTOCK[0],slot,id:'test-animal-'+slot,productId:'test-product-'+slot,
                zone:2,feed:crop,feedId:CROPS[crop].id,level:8});
        }
        const i=LIVESTOCK.length-1;
        assert.deepEqual(farmTasks(prior,T).daily,slots);
        assert.ok(validRanch(prior)&&validTasks(prior));
        const targets=new Set();
        for(let seed=0;seed<45;seed++) {
            const f=makeFarm(T);
            f.level=8;Object.assign(f.houses,{small:4,large:4,grass:6});
            f.seedId=seed;
            f.seeds.fill(0);
            f.stock[crop]=1;
            f.plots[0]=cropAt(f,crop,T-CROPS[crop].time*1000,0);
            f.ranch={version:2,at:T,revision:1,pens:LIVESTOCK.map(a=>({owned:a.slot===i,readyAt:0,stock:0}))};
            assert.ok(validRanch(f));
            act(f,{type:'enterTasks'},T);
            for(const d of farmTasks(f,T).daily)targets.add(dailyKey(d));
            const run=(type,now,extra={})=>act(f,{type,slot:i,quote:ranchQuote(f,i,now),...extra},now);
            run('feedAnimal',T,{qty:1});
            act(f,{type:'harvest',slot:0},T);
            const ready=T+LIVESTOCK[i].time*1000;
            run('collectAnimal',ready);
            assert.ok(validRanch(f)&&validTasks(f));
            assert.ok(farmTasks(f,ready).daily.every(t=>t.count===t.goal));
            assert.ok(farmTasks(f,ready).herd.every(t=>t.animal===i&&t.count===1));
        }
        assert.ok(targets.has('harvest:'+CROPS[crop].id));
        for(const kind of ['feedAnimal','collectAnimal'])assert.ok(targets.has(kind+':'+LIVESTOCK[i].id));
    } finally {
        CROPS.length=cropCount;
        for(const a of LIVESTOCK.slice(animalCount))delete residents[a.id];
        LIVESTOCK.length=animalCount;
    }
});
