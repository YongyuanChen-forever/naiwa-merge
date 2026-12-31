'use strict';
// Node 24. Compare three revisions with identical calendars and decisions. All
// actions mutate private makeFarm() instances only, with no access to a save.
const assert = require('node:assert/strict');
const {registerHooks} = require('node:module');
const {execFileSync} = require('node:child_process');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {mkdirSync, writeFileSync, readFileSync} = require('node:fs');
const root = resolve(__dirname, '..'), src = 'assets/scripts/physics-v2/';
const dir = pathToFileURL(resolve(root, src)).href + '/';
const baseline = '0cc38ee173714fdfb72b84bd8380b9daf4cba459';
const meadow = 'bc8f8ce557e129edd9b0629c69f7d523661cf0e5';
const first = Date.UTC(2026, 0, 5, 0), minute = 60000, day = minute * 1440;
const sessions = {twice: [[8,4],[20,4]], three: [[8,3],[13,3],[20,3]], active: [[8,120]]};
const stamp = t => 'D'+(Math.floor((t-first)/day)+1)+' '+new Date(t+8*60*minute).toISOString().slice(11,16);
const count = (row,key,n=1) => { row[key]=(row[key]??0)+n; };
const amount = (rows,items) => rows.reduce((sum,n,i)=>sum + n*items[i].sell,0);

// Use the Git snapshot for prior rules without changing any file in the tree.
registerHooks({
    resolve(id,ctx,next) {
        if(ctx.parentURL?.startsWith(dir) && /^\.\/Farm\w+$/.test(id))
            return {shortCircuit:true,url:dir + id.slice(2)+'.ts'+new URL(ctx.parentURL).search};
        return next(id,ctx);
    },
    load(url,ctx,next) {
        if(url.startsWith(dir)&&(url.endsWith('?baseline')||url.endsWith('?meadow'))) {
            const revision=url.endsWith('?meadow')?meadow:baseline;
            const file = src + url.slice(dir.length).split('?')[0];
            return {shortCircuit:true,format:'module-typescript',
                source:execFileSync('git',['show',revision+':'+file],{cwd:root,encoding:'utf8',windowsHide:true})};
        }
        return next(url,ctx);
    }
});
async function runtime(suffix='') {
    const get = name=>import(dir+'Farm'+name+'.ts'+suffix);
    return {...await get('Core'), ...await get('Supply'), validFarm:(await get('Book')).validFarm};
}

function week(api, houseOf, schedule, route, ration, strategy='fallback', observe) {
    const mixed=route!=='hen',old=!api.upgradeAction;
    const {act, makeFarm, farmTasks, CROPS, LIVESTOCK, order, spareFeed, husbandry, sellableProduct, reservedStock,
        penOf, ranchQuote, dailyMenu, saleQuote, dayOf, ranchOpen, barnLimit, areaCost, areaLevel, PICNIC} = api;
    const f = makeFarm(first);
    const owned = a=>penOf(f,a.slot).owned;
    const summary = {schedule,mixed,strategy,route,ration,grass:0,upgrades:[],eligible:{},emptyMeadow:{},actions:0, ordinary:{}, customers:{}, meals:{}, sales:{}, production:{},
        reservations:{}, noFeed:{}, days:[], byAction:{}, cashFlow:{}, levels:{}, adopted:{}, wait:[], prices:{},
        firstNewDish:null, firstCustomer:null, repeatedItem:0, offers:0, rationSkips:{}, bothReady:0, idle:0, ticks:0, budgetHits:0, long:{ticks:0, work:0, trades:0}, feed:{}, planted:{}, discounts:[]};
    let now, today, left, previous, previousIdle;
    const charged = new Set(), dinners = new Set();
    const value = ()=>f.coins+amount(f.stock,CROPS)+LIVESTOCK.reduce((v,a)=>v+penOf(f,a.slot).stock*a.sell,0);
    const transact = (type,args={})=>{
        assert.ok(left>0);
        const before=f.coins, level=f.level, herd=husbandry(f).level, hadRanch=ranchOpen(f);
        act(f,{type,...args},now);
        if(observe)observe(f,type,args,now);
        if(!hadRanch&&ranchOpen(f))summary.gate=stamp(now);
        if(level!==f.level) summary.levels['crop'+f.level]=stamp(now);
        if(herd!==husbandry(f).level) summary.levels['herd'+husbandry(f).level]=stamp(now);
        count(summary.byAction,type);
        count(summary.cashFlow,type,f.coins-before);
        if(type==='adopt')summary.adopted[LIVESTOCK[args.slot].name]=stamp(now);
        if(type==='feedAnimal')count(summary.feed,LIVESTOCK[args.slot].name);
        if(type==='buyPlant'||type==='plant')count(summary.planted,CROPS[args.crop].name);
        if(type==='collectAnimal')count(summary.production,LIVESTOCK[args.slot].product);
        if(type==='sellProduct')count(summary.sales,LIVESTOCK[args.slot].product,args.qty);
        left--; summary.actions++;
    };
    const herdAction = (type,slot,args)=>transact(type,{slot,quote:ranchQuote(f,slot,now),...args});
    const affordable = (amount)=>f.coins>=amount;
    const rewards = ()=>{
        while(left) {
            const {daily,main,herd}=farmTasks(f,now);
            const due=t=>!t.claimed&&t.count>=t.goal&&f.level>=t.level;
            const task=daily.find(due)??(due(main)?main:herd.find(due));
            if(!task)break;
            const type=daily.includes(task)?'claimDaily':task===main?'claimGrowth':'claimHerd';
            transact(type,{slot:task.id,quote:task.key,crop:dayOf(now)});
        }
    };
    const ready = dish => {
        const keep=reservedStock(f,now);
        return (!api.mealSafe||api.mealSafe(f,dish,now))&&dish.needs.every(n=>f.stock[n.i]-keep[n.i]>=n.qty)&&
            (dish.products??[]).every(n=>sellableProduct(f,n.i,now)>=n.qty);
    };
    function serve(last) {
        const m=dailyMenu(f,now);
        if(!left||m.done)return;
        const chosen=m.pick<0?[...m.choices].reverse().find(ready):m.choices[m.pick];
        // Give a specialty a chance to mature during the visit before falling back.
        if(!chosen||m.pick<0&&chosen.id<9&&!last&&m.choices.some(c=>c.id>=9))return;
        const args={slot:m.day,crop:chosen.id};
        if(m.pick<0)transact('takeMeal',args);
        if(!left||api.canDeliver&&!api.canDeliver(f,'serveMeal',now))return;
        const raw=chosen.needs.reduce((v,n)=>v+CROPS[n.i].sell*n.qty,0)+
            (chosen.products??[]).reduce((v,n)=>v+LIVESTOCK[n.i].sell*n.qty,0);
        transact('serveMeal',args);
        assert.ok(!dinners.has(m.day)); dinners.add(m.day);
        today.dish=chosen.name;
        if(chosen.id>=9)summary.firstNewDish??=stamp(now)+' '+chosen.name;
        count(summary.meals,chosen.name);
        summary.prices[chosen.name]={raw,reward:chosen.price,actions:2};
    }
    function deliver() {
        if(!left)return;
        let o=order(f);
        const g=o.guest;
        if(strategy!=='never'&&g&&o.route==='base'&&left>=2&&api.canSwitch(f,now)&&
            (strategy==='always'||!api.canDeliver(f,'order',now))) {
            if(api.canDeliver(f,'order',now)){
                summary.bothReady++;
                summary.discounts.push({id:o.id,base:o.price-o.qty*CROPS[o.i].sell,
                    guest:g.price-g.qty*(g.kind==='product'?LIVESTOCK[g.i]:CROPS[g.i]).sell});
            }
            const oldValue=value(), oldId=o.id;
            transact('switchOrder',{slot:o.id,quote:saleQuote(f,now)});
            o=order(f);
            assert.equal(o.id,oldId); assert.equal(o.route,'guest');
            assert.equal(value(),oldValue,'switching cannot pay a reward');
            assert.ok(api.canDeliver(f,'order',now),'freshly switched order no longer deliverable');
        }
        const ticketQuote=()=>({slot:o.id,quote:saleQuote(f,now)});
        if(api.canDeliver ? api.canDeliver(f,'order',now) : f.stock[o.i]>=reservedStock(f,now)[o.i]) {
            const product=o.kind==='product', customer=o.route==='guest';
            const label=product?LIVESTOCK[o.i].product:CROPS[o.i].name;
            const raw=o.qty*(product?LIVESTOCK[o.i]:CROPS[o.i]).sell;
            transact('order',ticketQuote());
            assert.equal(f.orders,o.id+1); assert.ok(!charged.has(o.id)); charged.add(o.id);
            if(customer)summary.firstCustomer??=stamp(now)+' '+label;
            if(order(f).guest)summary.offers++;
            if(f.ticket.avoid) {
                const original=api.issue(f.orders,f.level);
                count(summary.rationSkips,CROPS[original.i].name+' → '+CROPS[f.ticket.i].name);
            }
            if(previous===label)summary.repeatedItem++;
            previous=label;
            count(customer?summary.customers:summary.ordinary,label);
            summary.prices[(customer?'熟客 ':'普通 ')+label+'×'+o.qty]={raw,reward:o.price,actions:customer?2:1};
        }
        if(left && f.picnic===PICNIC.length-1 && (api.canDeliver?api.canDeliver(f,'picnic',now):
            PICNIC[f.picnic].needs.every(n=>f.stock[n.i]>=reservedStock(f,now)[n.i])))
            transact('picnic',{slot:f.picnic, quote:saleQuote(f,now)});
    }
    function tend() {
        for(const [slot,p] of f.plots.entries()) {
            if(!p||!left)continue;
            if(p.end<=now)transact('harvest',{slot});
            else {
                if(p.trouble)transact(p.trouble,{slot});
                if(left&&!p.wet)transact('water',{slot});
            }
        }
        for(const a of LIVESTOCK) {
            const p=penOf(f,a.slot);
            if(left&&p.readyAt&&p.readyAt<=now)herdAction('collectAnimal',a.slot);
        }
    }
    function animals() {
        if(!ranchOpen(f)||!left)return;
        if(old&&mixed&&f.barn<barnLimit(f))transact('expandBarn',{slot:barnLimit(f),cost:0});
        const allowed=a=>mixed||a.id==='hen';
        const candidates=LIVESTOCK.filter(a=>allowed(a)&&a.level<=f.level&&a.herd<=husbandry(f).level);
        // A focused keeper finishes one house before investing in the other.
        // Everyone can start with a hen. Only the actual rules decide eligibility.
        const planned=a=>route==='both'||route==='hen'||a.id==='hen'||houseOf(a.slot)===route||(old?LIVESTOCK.filter(x=>houseOf(x.slot)===route).every(owned):f.houses[route]===4);
        for(const a of candidates)if(planned(a)&&!owned(a)){
            summary.eligible[a.id]??={since:stamp(now),at:now,delay:null};
            if(old||!left)continue;
            const h=api.houseOf(a.slot);
            if(api.barnStep(a.slot)===f.houses[h]+1&&barnLimit(f,h)>f.houses[h]){
                const action=api.upgradeAction(f,h);
                if(!affordable(action.cost+50))continue;
                transact(action.type,action);
                summary.upgrades.push({h,to:action.to,id:a.id,time:stamp(now),at:now,cost:action.cost,
                    balance:f.coins,short:Math.max(0,a.cost-f.coins),wait:null});
            }
        }
        const daily=farmTasks(f,now).daily;
        const priority=a=>daily.some(d=>d.animal===a.slot&&d.count<d.goal);
        for(const a of [...LIVESTOCK].sort((a,b)=>Number(priority(b))-Number(priority(a)))) {
            if(!left||(!mixed&&a.id!=='hen'))continue;
            if(!owned(a)&&candidates.includes(a)&&planned(a)&&api.barnStep(a.slot)<=(old?f.barn:f.houses[api.houseOf(a.slot)])&&affordable(a.cost+50)){
                herdAction('adopt',a.slot,{cost:a.cost});
                const build=summary.upgrades.find(b=>b.id===a.id);
                if(build)build.wait=(now-build.at)/minute;
                summary.eligible[a.id]??={since:stamp(now),at:now,delay:null};
                summary.eligible[a.id].delay=(now-summary.eligible[a.id].at)/minute;
            }
            if(!left||!owned(a)||penOf(f,a.slot).readyAt)continue;
            if(!old&&ration!=='crop'&&api.houseOf(a.slot)==='large'){
                if(api.canGraze(f,a.slot,now)){
                    const prior=api.grassState(f,now).count;
                    herdAction('feedAnimal',a.slot,{qty:1,ration:'grass',quote:ranchQuote(f,a.slot,now,'grass')});
                    assert.equal(api.grassState(f,now).count,prior-1);
                    summary.grass++;
                    continue;
                }
                if(ration==='grassOnly'){count(summary.emptyMeadow,a.name);continue;}
            }
            if(spareFeed(f,a.slot,now))herdAction('feedAnimal',a.slot,{qty:1});
            else if(f.stock[a.feed])count(summary.reservations,a.name);
            else count(summary.noFeed,a.name);
        }
    }
    // Liquidate complete rows only through real quotes. Avoid selling feed
    // stores while the same crop is needed for production.
    function sell(closing) {
        const keep=reservedStock(f,now);
        for(const a of LIVESTOCK) {
            const qty=sellableProduct(f,a.slot,now);
            if(left&&qty&&(closing||f.coins<80||qty>3))
                herdAction('sellProduct',a.slot,{qty,cost:qty*a.sell});
        }
        for(const c of CROPS) {
            const extra=f.stock[c.slot]-keep[c.slot];
            const feeding=LIVESTOCK.some(a=>owned(a)&&a.feed===c.slot);
            if(left&&extra>0&&(f.coins<70||!feeding&&(extra>=9||closing)))
                transact('sellExtra',{slot:dayOf(now),crop:c.slot,quote:saleQuote(f,now)});
        }
    }
    function seed() {
        if(!left)return;
        const n=f.plots.length;
        if(n<12&&areaLevel(n)<=f.level&&affordable(areaCost(n)+200))
            transact('expand',{slot:n,cost:areaCost(n)});
        const {main}=farmTasks(f,now), keep=reservedStock(f,now);
        const planted=CROPS.map(()=>0),needs=CROPS.map(()=>0);
        for(const p of f.plots)if(p)planted[p.crop]++;
        // Limit speculative planting to one bed per species. Maintain enough
        // fresh feed for shared species, leaving priority for current goals.
        for(const a of LIVESTOCK.filter(owned)){
            if(ration==='grassOnly'&&api.houseOf(a.slot)==='large')continue;
            needs[a.feed]+=a.time<=180?4:2;
        }
        const potential=c=>f.stock[c.slot]+planted[c.slot]*4-keep[c.slot];
        const canPay=c=>c.level<=f.level&&(f.seeds[c.slot]||affordable(c.cost));
        for(const [slot,p] of f.plots.entries()) {
            if(p||!left)continue;
            const own=CROPS[main.crop];
            const grow=main.kind==='plant'?f.tasks.count:main.count+planted[main.crop];
            const c=(grow<main.goal&&canPay(own)?own:null)??
                CROPS.find(c=>canPay(c)&&potential(c)<0)??
                CROPS.find(c=>canPay(c)&&needs[c.slot]>potential(c))??
                CROPS.findLast(c=>canPay(c)&&potential(c)<2&&!planted[c.slot]);
            if(!c)break;
            const crop=c.slot;
            if(f.seeds[crop])transact('plant',{slot,crop});
            else transact('buyPlant',{slot,crop,cost:c.cost});
            planted[crop]++;
            if(left&&f.plots[slot].trouble)transact(f.plots[slot].trouble,{slot});
            if(left)transact('water',{slot});
        }
    }
    function visit(last) {
        left=30;
        const before=summary.actions;
        if(f.day<dayOf(now))transact('daily');
        const {main,daily}=farmTasks(f,now);
        const waiting=main.kind==='harvest'&&CROPS[main.crop].time>=2*3600&&
            f.plots.some(p=>p&&p.crop===main.crop&&p.end>now);
        const oldOrders=f.orders, oldMeals=f.yard?.made??0;
        assert.deepEqual(daily.map(d=>d.gems),[1,2,2]);
        for(const task of daily)if(task.count<task.goal&&task.kind.startsWith('view'))transact(task.kind);
        tend(); rewards(); serve(last); deliver(); animals(); sell(last); seed(); rewards();
        assert.ok(api.validFarm(f),'invalid state at '+stamp(now));
        summary.ticks++; if(!left)summary.budgetHits++;
        if(waiting){
            summary.long.ticks++;
            if(before!==summary.actions)summary.long.work++;
            summary.long.trades+=f.orders-oldOrders+(f.yard.made-oldMeals);
        }
        if(before===summary.actions) {
            if(previousIdle!==now-minute)summary.wait.push({from:stamp(now),minutes:0,
                empty:f.plots.filter(p=>!p).length,goal:main.key});
            previousIdle=now;
            summary.wait.at(-1).minutes++; summary.idle++;
        }
    }
    for(let d=0;d<7;d++) {
        today={day:d+1};
        const start=summary.actions;
        for(const [h,duration] of sessions[schedule])for(let n=0;n<duration;n++) {
            now=first+day*d+((h-8)*60+n)*minute;
            visit(h===sessions[schedule].at(-1)[0]&&n===duration-1);
        }
        summary.days.push({...today,actions:summary.actions-start,level:f.level,herd:husbandry(f).level,
            fields:f.plots.length,barn:old?f.barn:{...f.houses},owned:LIVESTOCK.filter(owned).length,coins:f.coins,
            gems:api.diamonds(f),orders:f.orders,value:value(),harvests:f.picked,main:f.tasks.id});
    }
    assert.ok(summary.bothReady<=summary.offers);
    assert.equal(charged.size,f.orders);
    assert.equal(dinners.size,f.yard.made);
    assert.equal(f.coins,40+Object.values(summary.cashFlow).reduce((a,b)=>a+b,0));
    assert.ok(api.diamonds(f)<=35);
    assert.ok(summary.days.every((d,i)=>d.gems<=(i+1)*5));
    if(schedule==='active'&&!mixed)assert.ok(husbandry(f).level>=8&&LIVESTOCK.filter(owned).length===1);
    return summary;
}
function pricing(api) {
    const {CROPS,LIVESTOCK,guestPrice,signatureDish,issue}=api;
    const guests=[...CROPS.slice(6), ...LIVESTOCK.filter(a=>['wool','rabbit-fiber','alpaca-fiber'].includes(a.productId))]
        .map(x=>({label:x.product??x.name,raw:x.sell,reward:guestPrice(x.sell),actions:2}));
    const originals=CROPS.slice(0,6).map(c=>{
        const o=issue(c.slot,15);
        return {label:c.name+'×'+o.qty,raw:o.qty*c.sell,reward:o.price,actions:1};
    });
    const dishes=[9,10,11,12].map(id=>{
        const d=signatureDish(id);
        const raw=d.needs.reduce((v,x)=>v+CROPS[x.i].sell*x.qty,0)+
            (d.products??[]).reduce((v,x)=>v+LIVESTOCK[x.i].sell*x.qty,0);
        return {label:d.name,raw,reward:d.price,actions:2};
    });
    const rows=[...originals,...guests,...dishes];
    assert.ok(guests.every(x=>x.reward>x.raw&&x.reward-x.raw<=18));
    return rows.map(r=>({...r,premium:r.reward-r.raw,perAction:(r.reward-r.raw)/r.actions}));
}


async function main() {
    const output=process.argv[2], all=[];
    const current=await runtime(), prior=await runtime('?baseline'), previous=await runtime('?meadow');
    const {speciesFamiliarity}=await import(dir+'FarmFriendship.ts');
    assert.ok(current.canDeliver&&current.guestPrice&&current.signatureDish&&current.canSwitch,'1.1.19 market rules required');
    assert.deepEqual(current.CROPS,prior.CROPS);
    assert.deepEqual(current.LIVESTOCK,prior.LIVESTOCK);
    assert.deepEqual(current.CROPS,previous.CROPS);
    assert.deepEqual(current.LIVESTOCK,previous.LIVESTOCK);
    const affinity=[];
    for(const [version,api] of [['1.1.19',prior],['1.1.20',previous],['1.1.21',current]]){
        const old=api===prior;
        function run(schedule,route,ration,strategy='fallback'){
            const counts=current.LIVESTOCK.map(()=>0),firstResponse={},closeResponse={};
            function observe(f,type,args,now){
                if(type!=='collectAnimal')return;
                const a=current.LIVESTOCK[args.slot],n=++counts[args.slot];
                assert.equal(speciesFamiliarity(f,a.id),n>=10?2:n>=3?1:0);
                if(n===3)firstResponse[a.id]=stamp(now);
                if(n===10)closeResponse[a.id]=stamp(now);
            }
            const result=week(api,api.houseOf??current.houseOf,schedule,route,ration,strategy,api===current?observe:undefined);
            if(api===current){
                const control=all.find(r=>r.version==='1.1.20'&&r.schedule===schedule&&r.route===route&&r.ration===ration&&r.strategy===strategy);
                assert.deepEqual({version:'1.1.20',...result},control,'1.1.20 economic parity');
                affinity.push({schedule,route,ration,strategy,firstResponse,closeResponse});
            }
            all.push({version,...result});
        }
        for(const key of Object.keys(sessions)){
            for(const route of ['hen','small','large','both']){
                for(const ration of old||route==='hen'?['crop']:['crop','grass','grassOnly']){
                    run(key,route,ration);
                }
            }
            if(!old)for(const policy of ['never','always'])run(key,'both','grass',policy);
        }
    }
    console.table(all.map(r=>{
        const end=r.days.at(-1);
        return {version:r.version, schedule:r.schedule, herd:r.route,ration:r.ration,strategy:r.strategy,grass:r.grass,
            guests:Object.values(r.customers).reduce((a,b)=>a+b,0),levels:end.level+'/'+end.herd,
            orders:end.orders,meals:Object.values(r.meals).reduce((a,b)=>a+b,0),
            net:end.value-40,actions:r.actions,perAction:((end.value-40)/r.actions).toFixed(2),idle:r.idle};
    }));
    const n=r=>Object.values(r.customers).reduce((a,b)=>a+b,0);
    for(const row of all){
        if(row.strategy==='legacy'||row.strategy==='never')assert.equal(n(row),0);
        if(row.strategy==='fallback')assert.equal(row.bothReady,0);
        if(row.strategy==='always')assert.equal(n(row),row.byAction.switchOrder??0);
    }
    assert.ok(all.some(r=>r.firstNewDish)&&all.some(r=>r.firstCustomer));
    for(const row of all){
        if(row.ration==='crop'||row.route==='hen')assert.equal(row.grass,0);
        if(row.version==='1.1.19'||row.route==='hen')assert.deepEqual(row.upgrades,[]);
        else {
            for(const h of ['small','large']){
                const paid=row.upgrades.filter(b=>b.h===h);
                assert.deepEqual(paid.map(b=>b.to),Array.from({length:paid.length},(_,i)=>i+2));
            }
            assert.ok(row.upgrades.every(b=>b.balance>=0&&b.short>=0&&(b.wait===null||b.wait>=0)));
        }
    }
    for(const schedule of Object.keys(sessions)){
        const [a,b,c]=all.filter(r=>r.schedule===schedule&&r.route==='hen');
        const economics=({barn,...day})=>day;
        assert.deepEqual(a.days.map(economics),b.days.map(economics),'one-hen strategy stays affordable');
        assert.deepEqual(b.days,c.days,'1.1.21 single hen must retain the entire budget');
        for(const version of ['1.1.20','1.1.21']){
            const both=all.find(r=>r.version===version&&r.schedule===schedule&&r.route==='both'&&r.ration==='grass');
            assert.equal(both.upgrades.reduce((a,b)=>a+b.cost,0),775);
            assert.equal(both.days.at(-1).owned,8);
        }
    }
    const prices=pricing(current);
    assert.deepEqual(prices,pricing(previous));
    for (const row of all)for(const price of prices){
        const name=price.actions===1?'普通 '+price.label:price.label in row.meals?price.label:'熟客 '+price.label+'×1';
        if(row.prices[name])assert.equal(row.prices[name].reward,price.reward);
    }
    const files=['FarmCore.ts','FarmGrowth.ts','FarmSupply.ts','FarmDaily.ts','FarmCatalog.ts','FarmBook.ts','FarmFriendship.ts'];
    const sha=file=>require('node:crypto').createHash('sha256').update(readFileSync(file)).digest('hex');
    const hashes=Object.fromEntries([...files.map(f=>src+f),'tools/farm-week.cjs'].map(f=>[f,sha(resolve(root,f))]));
    if(output){
        mkdirSync(output,{recursive:true});
        writeFileSync(resolve(output,'week.json'),JSON.stringify({baseline,meadow,hashes,sessions,first,prices,all,affinity},null,2)+'\n');
    }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
