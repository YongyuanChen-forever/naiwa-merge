'use strict';
// Run with Node 24. Each URL loads the real FarmBook and rule graph into its own
// ES module cache entry. Only the catalog declarations are extended, in memory.
const { registerHooks } = require('node:module');
const { resolve } = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');
const { readFileSync } = require('node:fs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const source = resolve(__dirname,'../assets/scripts/physics-v2');
const prefix = pathToFileURL(source).href+'/';
const variants = { live:[6,4], season1:[12,8], season2:[14,9] };
const T = Date.UTC(2026,0,6,0); // Beijing 08:00. Two full tours fit in this day.
const plantId = slot => 'trial-crop-'+slot;
const animalId = slot => 'trial-pet-'+slot;

function extend(text,variant) {
    const [crops,animals]=variants[variant];
    const plants=[],pets=[];
    for(let slot=6;slot<crops;slot++)plants.push({
        id:plantId(slot),slot,name:'试种'+slot,time:40+slot,cost:10+slot,sell:5+slot,xp:15+slot,
        level:7,color:'#67AF60',art:0,starter:0,growthCoins:22+slot,growthXp:12+slot,
    });
    for(let slot=4;slot<animals;slot++)pets.push({
        id:animalId(slot),slot,name:'试养'+slot,productId:'trial-product-'+slot,product:'样品'+slot,
        unit:'份',collectLabel:'收样品',level:7,herd:4,cost:90+slot,feedId:plantId(slot+2),
        time:35+slot,sell:20+slot,art:0,zone:Math.floor(slot/4),
    });
    // The declaration order must not assign storage slots.
    const inject='CROP_CONFIG.push(...'+JSON.stringify(plants.reverse())+');\n'+
        'ANIMAL_CONFIG.push(...'+JSON.stringify(pets.reverse())+');\n';
    const extras=[
        {kind:'building',id:'trial-barn',name:'试验谷仓',level:7,herd:4,pasture:true},
        {kind:'scene',id:'trial-hill',name:'试验山坡',level:7,herd:4,pasture:true},
    ];
    const start='export const CROPS=indexed';
    assert.ok(text.includes(start),'Inject prior to the production catalog indexing and validation');
    return text.replace(start,inject+start)+'\nUNLOCKS.push(...'+JSON.stringify(extras)+');\n';
}
const hooks=registerHooks({
    resolve(id,context,next){
        if(context.parentURL?.startsWith(prefix)&&/^\.\/Farm\w+$/.test(id)){
            const url=new URL(id+'.ts',context.parentURL);
            url.search=new URL(context.parentURL).search;
            return {shortCircuit:true,url:url.href};
        }
        return next(id,context);
    },
    load(url,context,next){
        if(!url.startsWith(prefix))return next(url,context);
        const variant=new URL(url).searchParams.get('test_catalog');
        if(!variant||variant==='live'||!url.startsWith(prefix+'FarmCatalog.ts?'))return next(url,context);
        return {shortCircuit:true,format:'module-typescript',source:extend(readFileSync(fileURLToPath(url),'utf8'),variant)};
    }
});
const games={};
before(async()=>{
    for(const variant of Object.keys(variants)){
        const load=name=>import(prefix+'Farm'+name+'.ts?test_catalog='+variant);
        games[variant]={...await load('Core'),...await load('Book')};
    }
});
after(()=>hooks.deregister());

test('production and two separate in-memory catalog additions register gated crops, pens, buildings and scenes',()=>{
    for(const [variant,[crops,animals]] of Object.entries(variants)){
        const game=games[variant],f=game.makeFarm(T);
        assert.equal(game.CROPS.length,crops);
        assert.equal(game.LIVESTOCK.length,animals);
        assert.deepEqual(f.seeds.slice(6),Array(crops-6).fill(0));
        assert.equal(f.ranch,undefined);
        assert.ok(!game.availableUnlocks(f).some(g=>g.id.startsWith('trial-')));
        for(let i=6;i<crops;i++){
            assert.equal(game.CROPS[i].id,plantId(i));
            assert.equal(f.stock[i],0);
            assert.ok(!game.cropOpen(f,i));
        }
        for(let i=4;i<animals;i++){
            assert.equal(game.LIVESTOCK[i].id,animalId(i));
            assert.equal(game.LIVESTOCK[i].feed,i+2);
            assert.deepEqual(game.penOf(f,i),{owned:false,readyAt:0,stock:0});
        }
    }
});
function port(raw){
    return {
        raw,writes:0,
        read(key){assert.equal(key,'naiwa.garden.local:save');return this.raw;},
        write(key,bytes){assert.equal(key,'naiwa.garden.local:save');this.writes++;this.raw=bytes;return true;},
    };
}
// A 1.1.15-format save with six stock entries and a paused production timer.
// Login and harvest have both already been claimed. Water is done and unpaid.
function oldSave(id,count,slots=4,gathered=0){
    const g=games.live,v=new g.FarmBook(port(),T).data,f=v.self;
    for(const farm of [f,...v.homes])delete farm.seedId;
    const day=g.dayOf(T);
    Object.assign(f,{
        coins:5000,level:7,xp:0,picked:300,orders:7,picnic:3,
        ticket:{id:7,i:1,qty:4,price:37},stock:[17,18,20,21,22,23],seeds:[1,2,3,4,5,6],
        tasks:{version:1,id,count,gathered,day,done:7,claimed:3,gems:3},
        yard:{day,pick:-1,rank:0,done:false,made:0,owned:[1,1,1],styles:[0,0,0]},
        ranch:{version:slots===2?1:2,at:T,collected:14,revision:42,
            pens:Array.from({length:slots},(_,i)=>({owned:true,stock:i+1,readyAt:i===0?T+30000:0}))},
    });
    assert.ok(g.validFarm(f));
    return port(JSON.stringify({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion:1,
        revision:12,appliedKeys:[],data:v}));
}
function session(game,p,now=T){
    const initial=p.raw,book=new game.FarmBook(p,now);
    assert.equal(book.issue,undefined);
    assert.equal(p.raw,initial,'loading does not rewrite the caller’s save');
    const s={
        game,book,p,now,
        get f(){return book.data.self;},
        get tasks(){return game.farmTasks(s.f,s.now);},
        play(action){
            const n=p.writes,msg=book.play(action,s.now);
            assert.equal(book.issue,undefined,action.type+' '+msg);
            assert.equal(p.writes,n+1,action.type+' '+msg);
            assert.ok(game.validFarm(s.f));
        },
        claim(type,t){
            s.play({type,slot:t.id,crop:game.dayOf(s.now),quote:t.key});
        },
        ranch(type,slot){
            const terms=type==='adopt'?{cost:game.LIVESTOCK[slot].cost}:type==='feedAnimal'?{qty:1}:{};
            return {type,slot,quote:game.ranchQuote(s.f,slot,s.now),...terms};
        },
    };
    return s;
}

test('first 60 historic task IDs retain their crop, phase, quantity and payout with either pen layout',()=>{
    for(let id=1;id<=60;id++){
        const crop=Math.floor((id-1)/2)%6,harvest=id%2===0,round=Math.floor((id-1)/12);
        const goal=Math.min(6,3+round),gathered=harvest?0:1;
        for(const slots of [2,4]){
            const p=oldSave(id,2,slots,gathered),old=JSON.parse(p.raw).data.self;
            const s=session(games.season1,p),g=s.game;
            assert.deepEqual(s.f.ranch,old.ranch);
            assert.equal(g.husbandry(s.f).level,3);
            assert.equal(g.ranchOpen(s.f),true);
            assert.deepEqual(s.f.ticket,old.ticket);
            assert.deepEqual(s.f.stock,[...old.stock,...Array(6).fill(0)]);
            assert.deepEqual(s.f.seeds,[...old.seeds,...Array(6).fill(0)]);
            const original=games.live.farmTasks(old,T).main;
            assert.equal(original.goal,goal);
            assert.equal(original.kind,harvest?'harvest':'plant');
            assert.equal(original.crop,crop);
            assert.equal(original.coins,goal*(4+3*crop+Number(harvest)));
            assert.equal(original.xp,6+2*crop+2*Number(harvest));
            assert.deepEqual(s.tasks.main,original);
            s.book.refresh(T);
            assert.equal(s.book.issue,undefined);
            const r=session(games.season1,p);
            assert.equal(r.f.tasks.version,2);
            assert.equal(r.f.tasks.gathered,gathered);
            assert.deepEqual(r.tasks.main,original);
            assert.deepEqual(r.f.ranch,old.ranch);
            assert.deepEqual(r.tasks.daily.map(t=>[t.kind,t.count,t.claimed]),[
                ['login',1,true],['harvest',1,true],['water',1,false],
            ]);
            assert.equal(r.f.coins,old.coins);
            assert.equal(r.f.bags,old.bags);
        }
    }
});

test('the old reward is paid once, early harvests roll over and base economy remains unchanged',()=>{
    const p=oldSave(21,4,2,2),s=session(games.season1,p);
    const [login,,water]=s.tasks.daily;
    s.claim('claimDaily',water);
    assert.equal(s.game.diamonds(s.f),5);
    const paid=p.raw;
    for(const d of [login,water]){
        const msg=s.book.play({type:'claimDaily',slot:d.id,crop:s.game.dayOf(T),quote:d.key},T);
        assert.match(msg,/已领取/);
        assert.equal(p.raw,paid);
    }
    const main=s.tasks.main,before=s.f.coins;
    s.claim('claimGrowth',main);
    assert.equal(s.f.coins,before+64);
    assert.equal(s.f.xp,14);
    assert.equal(s.tasks.main.id,22);
    assert.equal(s.tasks.main.crop,4);
    assert.equal(s.tasks.main.count,2);
    const reboot=session(games.season2,p);
    assert.deepEqual(reboot.tasks,s.tasks);
    assert.equal(reboot.f.ranch.pens.length,2);
    const f=games.live.makeFarm(T);
    f.level=s.f.level;f.orders=7;f.ticket=s.f.ticket;f.picnic=3;
    f.stock=s.f.stock.slice(0,6);
    assert.equal(s.game.extraValue(s.f,T),games.live.extraValue(f,T));
    assert.deepEqual(s.game.reservedStock(s.f,T).slice(0,6),games.live.reservedStock(f,T));
    assert.deepEqual(s.game.CROPS.slice(0,6).map(c=>[c.cost,c.sell,c.time,c.xp]),[
        [3,2,30,4],[6,4,90,7],[11,7,300,10],[19,12,900,16],[32,20,3600,28],[48,32,14400,48],
    ]);
    assert.deepEqual(s.game.LIVESTOCK.slice(0,4).map(a=>[a.cost,a.sell,a.time,a.feed]),[
        [18,7,60,0],[65,18,180,2],[95,12,120,1],[160,32,300,3],
    ]);
    s.play({type:'order',slot:7});
    assert.deepEqual(s.f.ticket,{id:8,i:2,qty:5,price:75});
    assert.equal(s.f.coins,before+64+37);
});
function seed(s,slot,count){
    const cost=s.game.CROPS[slot].cost;
    const first=s.tasks.main.count,qty=Math.max(0,count-first-s.f.seeds[slot]),coins=s.f.coins;
    if(qty)s.play({type:'buy',crop:slot,qty,cost:cost*qty});
    assert.equal(s.f.coins,coins-cost*qty);
    for(let k=first;k<count;k++)s.play({type:'plant',slot:k,crop:slot});
}
function completePair(s,slot){
    const crop=s.game.CROPS[slot],t=s.tasks.main;
    assert.equal(t.kind,'plant');
    assert.equal(t.crop,slot);
    seed(s,slot,t.goal);
    const coins=s.f.coins,up=s.f.xp+t.xp>=s.game.nextXp(s.f.level);
    s.claim('claimGrowth',s.tasks.main);
    assert.equal(s.tasks.main.kind,'harvest');
    assert.equal(s.tasks.main.crop,slot);
    assert.equal(s.f.coins,coins+t.goal*crop.growthCoins+10*Number(up));
    const expected=s.f.stock[slot]+s.f.plots.reduce((sum,p)=>p?sum+s.game.yieldOf(p):sum,0);
    s.now+=crop.time*1000;
    for(let k=0;k<t.goal;k++)s.play({type:'harvest',slot:k});
    assert.equal(s.f.stock[slot],expected);
    assert.equal(s.tasks.main.coins,t.goal*(crop.growthCoins+1));
    assert.equal(s.tasks.main.xp,crop.growthXp+2);
    s.claim('claimGrowth',s.tasks.main);
}

test('two catalog installations keep tours pinned, unlock new pens on earned XP and preserve active production',()=>{
    const p=oldSave(24,4),s=session(games.season1,p),g=s.game;
    const unlocked=()=>g.availableUnlocks(s.f).filter(u=>u.id.startsWith('trial-')).map(u=>u.id);
    assert.equal(g.husbandry(s.f).level,3);
    assert.deepEqual(unlocked(),g.CROPS.slice(6).map(c=>c.id));
    const old=p.raw;
    assert.match(s.book.play(s.ranch('adopt',7),T),/畜牧 4 级/);
    assert.equal(p.raw,old);
    s.claim('claimGrowth',s.tasks.main);
    assert.equal(s.tasks.main.id,25);
    assert.deepEqual(s.f.tasks.tour.route,g.CROPS.map(c=>c.id));
    const frozen=s.tasks.daily;
    completePair(s,0);
    assert.equal(s.now,s.f.ranch.pens[0].readyAt);
    s.play(s.ranch('collectAnimal',0));
    assert.equal(g.husbandry(s.f).level,4);
    assert.ok(unlocked().includes('trial-barn')&&unlocked().includes('trial-hill')&&unlocked().includes(animalId(7)));
    const before=structuredClone(s.f.ranch.pens);
    const money=s.f.coins;
    s.play(s.ranch('adopt',7));
    assert.equal(s.f.coins,money-97);
    assert.deepEqual(s.f.ranch.pens.slice(0,4),before);
    assert.equal(s.f.ranch.pens.length,8);
    assert.equal(g.penOf(s.f,7).owned,true);
    assert.equal(g.penOf(s.f,4).owned,false);
    assert.deepEqual(s.tasks.daily,frozen);
    for(let i=1;i<12;i++)completePair(s,i);
    assert.equal(s.tasks.main.id,49);
    assert.equal(s.tasks.main.crop,0);
    seed(s,0,2);
    assert.equal(s.tasks.main.count,2);
    const feed=g.LIVESTOCK[7].feed,stock=s.f.stock[feed];
    s.play(s.ranch('feedAnimal',7));
    assert.equal(s.f.stock[feed],stock-1);
    const readyAt=s.f.ranch.pens[7].readyAt;
    assert.equal(readyAt,s.now+42000);
    const r=session(games.season2,p,s.now);
    assert.deepEqual(r.tasks,s.tasks);
    assert.deepEqual(r.f.tasks.tour,s.f.tasks.tour);
    assert.equal(r.f.tasks.tour.route.length,12);
    assert.deepEqual(r.f.plots,s.f.plots);
    assert.deepEqual(r.f.stock,[...s.f.stock,0,0]);
    assert.deepEqual(r.f.seeds,[...s.f.seeds,0,0]);
    assert.deepEqual(r.f.ranch,s.f.ranch);
    assert.equal(r.game.penOf(r.f,8).owned,false);
    r.now=readyAt;
    r.play(r.ranch('collectAnimal',7));
    assert.equal(r.f.ranch.pens[7].stock,1);
    assert.equal(r.f.ranch.collected,16);
    const prior=structuredClone(r.f.ranch),gold=r.f.coins,plantXp=r.f.xp;
    const goals=r.tasks.herd.filter(t=>t.animal===7);
    assert.deepEqual(goals.map(t=>t.key),['herd:trial-pet-7:feedAnimal:1','herd:trial-pet-7:collectAnimal:1']);
    for(const goal of goals)r.claim('claimHerd',goal);
    assert.equal(r.f.coins,gold+10);
    assert.equal(r.f.tasks.bonusXp,2);
    assert.equal(r.f.xp,plantXp);
    assert.deepEqual(r.f.ranch,prior);
    assert.deepEqual(session(games.season2,p,r.now).tasks,r.tasks);
    r.play(r.ranch('adopt',8));
    assert.equal(r.f.ranch.pens.length,9);
    assert.deepEqual(r.f.ranch.pens.slice(0,8),prior.pens);
    // Current tour continues the old 12-species route, including the two
    // partially planted radishes. New crops may enter only the next tour.
    for(let i=0;i<12;i++)completePair(r,i);
    assert.equal(r.tasks.main.id,73);
    assert.equal(r.f.tasks.tour.start,73);
    assert.deepEqual(r.f.tasks.tour.route,r.game.CROPS.map(c=>c.id));
    assert.equal(r.f.tasks.tour.route.length,14);
    assert.deepEqual(r.tasks.daily,frozen);
    const reboot=session(games.season2,p,r.now);
    assert.deepEqual(reboot.f,r.f);
});
