'use strict';
// Node 24. This test uses only temporary Chromium contexts and the packaged Cocos Web game.
// All initial saves are reproducible 1.1.18 FarmBook transactions. No player data.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {load,memory,valid,versions,BACK}=require('./test-farm-compat.cjs');
const {serve,exercise,epoch,key,hivePoint,oldApiary}=require('./test-farm-touch.cjs');
const oldVersion='7bca6ab470162651b209f9350a73647e802a16d0';
const stamp=s=>createHash('sha256').update(s).digest('hex');
const GOAT=5,ALPACA=7,HEN=0,WHEAT=6,MELON=11;
const screens=[[320,568,{top:20,capsule:48,bottom:10}],[390,844,{top:47,capsule:80,bottom:34}],
    [768,1024,{top:38,capsule:68,bottom:20}],[1024,768,{top:38,capsule:68,bottom:20}]];

function prepare(c,now,{barn,orders,collected,level,seed=0}) {
    const data=new c.FarmBook(memory(),now).data;
    const f=data.self;
    Object.assign(f,{barn,orders,level,coins:1000,picked:80,picnic:3,seedId:seed});
    delete f.ticket;
    f.ticket=c.order(f);
    f.ranch={version:1,revision:collected*2+1,collected,at:now,
        pens:[{owned:true,readyAt:0,stock:0},{owned:false,readyAt:0,stock:0}]};
    return data;
}
function store(c,data,now) {
    const p=memory(JSON.stringify({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion:1,
        revision:42,appliedKeys:['old:42'],data}));
    const book=new c.FarmBook(p,now);
    valid(book);book.refresh(now);valid(book);
    const play=(at,type,slot,opts={})=>{
        const rev=JSON.parse(p.raw).revision;
        const msg=book.play({type,slot,quote:c.ranchQuote(valid(book),slot,at),...opts},at);
        assert.equal(JSON.parse(p.raw).revision,rev+1,msg);
        valid(book);
    };
    return {p,book,play};
}
function animalSave(old,slot,n,working) {
    const spec=old.LIVESTOCK[slot],goat=slot===GOAT,duration=spec.time*1000;
    let now=epoch-n*duration-(working?121000:1000);
    const data=prepare(old,now,{barn:goat?2:3,orders:goat?2:4,collected:goat?24:63,level:goat?7:15});
    const f=data.self;
    f.stock[WHEAT]=n+(working?1:0)+(goat?1:0);
    if(!goat){
        f.stock[4]=4;f.stock[5]=5;
        assert.deepEqual(f.ticket,{id:4,i:4,qty:4,price:165});
    }
    const {p,book,play}=store(old,data,now);
    play(now,'adopt',slot,{cost:spec.cost});
    for(let i=0;i<n;i++){
        play(now,'feedAnimal',slot,{qty:1});
        now+=duration;
        play(now,'collectAnimal',slot);
    }
    if(working)play(now,'feedAnimal',slot,{qty:1});
    book.refresh(now);const state=valid(new old.FarmBook(p,epoch));
    assert.equal(state.stock[WHEAT],Number(goat));
    assert.deepEqual(state.ranch.pens[slot],{owned:true,readyAt:working?now+duration:0,stock:n});
    assert.equal(state.coins,1000-spec.cost);
    return p.raw;
}
function melonSave(old,near=false) {
    // An established player on the harvest half of the second tour, with one
    // of four melons already picked. Select a seed with an existing egg daily.
    // One copy shows the full eight-hour task. A second starts close to
    // maturity after a historical neighbour waters the first plot (-15%).
    // All three clock transitions fit before the next 120 s village tick.
    const now=near?epoch-old.CROPS[MELON].time*850+110000:epoch-1000;
    for(let seed=0;seed<100;seed++){
        const data=prepare(old,now,{barn:1,orders:3,collected:5,level:15,seed});
        const f=data.self;
        f.ranch.pens[0].readyAt=now-2000;
        f.ranch.revision++;
        f.seeds[MELON]=3;
        const {book}=store(old,data,now);
        const current=valid(book);
        if(!current.tasks.daily.some(d=>d.key==='collectAnimal:hen'))continue;
        const setup=book.data;
        Object.assign(setup.self.tasks,{id:36,count:1,
            tour:{start:13,round:1,route:old.CROPS.map(c=>c.id),past:18}});
        const active=store(old,setup,now);
        for(let i=0;i<3;i++)active.play(now,'plant',i,{crop:MELON});
        if(near){
            active.book.refresh(epoch-1000);
            active.play(epoch-1000,'plant',3,{crop:1});
            active.book.refresh(epoch);
        }
        const after=valid(new old.FarmBook(active.p,epoch)),goal=old.farmTasks(after,epoch).main;
        if(near){
            assert.equal(after.plots[0].end,epoch+110000);
            assert.equal(after.plots[3].end,epoch+89000);
        }
        assert.deepEqual([goal.crop,goal.kind,goal.count,goal.goal],[MELON,'harvest',1,4]);
        assert.equal(after.plots.filter(p=>p?.crop===MELON).length,3);
        return active.p.raw;
    }
    throw Error('No historical egg task');
}
const recipes={
    duck:{xp:14,id:9,key:'potato-duck',label:'土豆煎鸭蛋',price:57,animal:2,crops:[7]},
    honey:{xp:18,id:11,key:'grape-honey',label:'蜂蜜葡萄杯',price:159,animal:6,crops:[9]},
    fruit:{xp:20,id:12,key:'melon-platter',label:'蜜瓜果盘',price:135,crops:[10,11]},
};
function preparedSave(old,{animal,crops}){
    const spec=old.LIVESTOCK[animal],duration=(spec?.time??60)*1000;
    const now=epoch-duration-1000;
    const data=prepare(old,now,{barn:3,orders:2,collected:63,level:15});
    const f=data.self;
    if(spec)f.stock[spec.feed]=1;
    for(const i of crops)f.stock[i]=1;
    const {book,p,play}=store(old,data,now);
    if(spec){
        play(now,'adopt',animal,{cost:spec.cost});
        play(now,'feedAnimal',animal,{qty:1});
        play(now+duration,'collectAnimal',animal);
    }
    book.refresh(epoch);
    return p.raw;
}
async function mealArt(ui,spec){
    const {page,tap,read,checkpoint}=ui;
    const before=await read();
    await tap('sign-tasks');await tap('task-meals');
    const dish=await page.evaluate(()=>farm().menuState.choices[2]);
    await checkpoint('01-menu');
    assert.deepEqual([dish.id,dish.recipeId,dish.name,dish.price,dish.xp],[spec.id,spec.key,spec.label,spec.price,spec.xp]);
    await tap('meals-take-2');
    const accepted=await checkpoint('02-accepted');
    assert.deepEqual([accepted.yard.recipeId,accepted.coins,accepted.stock],[spec.key,before.coins,before.stock]);
    // Product reservations advance the quote revision but keep every pen intact.
    assert.deepEqual(accepted.ranch.pens,before.ranch.pens);
    assert.equal(accepted.ranch.revision,before.ranch.revision+Number(spec.animal!==undefined));
    await tap('meals-serve',true);
    await tap('meal-toast');
    await page.waitForFunction(()=>(farm().album.small.walkers?.some(w=>w.wave.activeInHierarchy)??farm().album.small.hearts.some(h=>h.activeInHierarchy)));
    assert.equal(await page.evaluate(()=>farm().album.small.served),spec.id);
    const served=await checkpoint('03-served');
    assert.deepEqual([served.yard.done,served.yard.made,served.coins],[true,1,before.coins+spec.price]);
    assert.equal(served.xp,before.xp+spec.xp);
    for(const i of spec.crops)assert.deepEqual([before.stock[i],served.stock[i]],[1,0]);
    if(spec.animal!==undefined)assert.deepEqual([before.ranch.pens[spec.animal].stock,served.ranch.pens[spec.animal].stock],[1,0]);
}
// Same archived honey recipe as the meal audit. A separate disposable copy
// exercises missing feed, restocking, harvesting and filling the hive.
async function sunflower({page,read,hit,button,go,drag,capture}){
    const original=await read();
    const hive=async()=>{
        await page.evaluate(()=>advance(420));
        await drag(await hivePoint(page));
    };
    assert.equal(original.stock[8],0);
    assert.equal(original.seeds[8],0);
    await capture('bank-01-idle');
    await hive();
    await button('return-animal-6');
    assert.deepEqual(await read(),original);
    assert.equal(await page.evaluate(()=>farm().follow),'plant');
    await capture('bank-02-need');
    await go(0);
    await button('market-confirm-refill');
    assert.deepEqual(await read(),original);
    await hit('market-confirm-refill');
    const planted=await read();
    assert.equal(planted.coins,original.coins-38);
    assert.equal(planted.plots[0].crop,8);
    assert.deepEqual(planted.ranch,original.ranch);
    await hit('return-animal-6');
    await hive();
    assert.equal(await page.evaluate(()=>farm().slot),0);
    await page.evaluate(()=>advance(7200500));
    await page.waitForTimeout(1120);
    await capture('bank-03-ripe');
    await go(0);
    const harvested=await read();
    assert.ok(harvested.stock[8]>0);
    await hit('return-animal-6');
    await hive();
    await capture('bank-04-confirm');
    await hit('ranch-cancel');
    assert.deepEqual(await read(),harvested);
    await hive();
    await hit('ranch-confirm');
    const fed=await read(),bee=fed.ranch.pens[6];
    assert.equal(bee.readyAt,fed.ranch.at+1080000);
    assert.equal(fed.stock[8],harvested.stock[8]-1);
    await hive();
    await capture('bank-05-producing');
    assert.deepEqual(await read(),fed);
    await page.evaluate(()=>advance(1080500));
    await page.waitForFunction(()=>farm().hive.state===2);
    await capture('bank-06-ready');
    const pt=await hivePoint(page);
    await drag(pt);await drag(pt);
    const picked=await read();
    assert.equal(picked.ranch.pens[6].stock,bee.stock+1);
    assert.equal(picked.ranch.pens[6].readyAt,0);
    assert.equal(picked.tasks.herd.bee.collectAnimal.count,fed.tasks.herd.bee.collectAnimal.count+1);
    assert.equal(picked.coins,harvested.coins);
    assert.deepEqual(picked.stock,fed.stock);
    await capture('bank-07-collected');
}
// Narrow regression for blank honey inventory on the 1.1.21 field layout.
// Reuse the 1.1.18 shop + migration harness for three states of the same slot.
async function honeySources(browser,origin,folder){
    const old=await load(18),rows=[];
    for(const [width,height,inset] of screens){
        if(!widthFilter.includes(width))continue;
        for(const state of ['upgrade','adopt','owned']){
            const data=prepare(old,epoch,{barn:state==='upgrade'?1:3,orders:2,collected:63,level:15});
            data.self.stock[8]=1;
            const {p,play}=store(old,data,epoch);
            if(state==='owned')play(epoch,'adopt',6,{cost:450});
            await exercise(browser,origin,width,height,p.raw,async function honeySource({page,hit,read,capture,button,drag}){
                await hit('tab2');await hit('stock-products');
                const before=await read();
                assert.equal(before.ranch.pens[6]?.stock??0,0);
                await hit('stock-product-6');
                if(state==='owned'){
                    const pt=await hivePoint(page);
                    await capture('source-owned');
                    await drag(pt);
                    await button('ranch-confirm');
                    await hit('ranch-cancel');
                }else if(state==='adopt'){
                    await page.waitForFunction(()=>farm().buttons.some(b=>b.id==='market-animal-6'),null,{timeout:6000});
                    assert.equal(await page.evaluate(()=>farm().page),'animals');
                    await capture('source-adopt');
                    await hit('market-animal-6');
                    await button('ranch-confirm');
                    await hit('ranch-cancel');
                }else{
                    await page.waitForFunction(()=>farm().buttons.some(b=>b.id==='build-confirm'),null,{timeout:6000});
                    assert.equal(await page.evaluate(()=>farm().ranch.room),'small');
                    assert.equal(before.houses.small,2);
                    await button('build-guest-2');
                    assert.equal(await page.evaluate(()=>farm().buttons.some(b=>b.id==='build-guest-6')),false);
                    await capture('source-upgrade');
                }
                const after=await read();
                assert.deepEqual(after.ranch,before.ranch);
                assert.deepEqual(after.houses,before.houses);
                assert.equal(after.coins,before.coins);
                assert.deepEqual(after.stock,before.stock);
                rows.push({state,width,height,page:await page.evaluate(()=>farm().page),spent:0});
            },inset);
        }
    }
    assert.equal(rows.length,3*widthFilter.length);
    fs.writeFileSync(path.join(folder,'honey-sources.json'),JSON.stringify(rows,null,2)+'\n');
}

async function fixtures() {
    assert.equal(versions[18],oldVersion,'tests must use the exact 1.1.18 reader');
    const old=await load(18);
    assert.equal(old.LIVESTOCK[GOAT].productId,'goat-milk');
    assert.equal(old.LIVESTOCK[ALPACA].productId,'alpaca-fiber');
    assert.equal(old.CROPS[MELON].id,'hami-melon');
    const saves={milk:animalSave(old,GOAT,2,true),fiber:animalSave(old,ALPACA,3,false),wait:melonSave(old),clock:melonSave(old,true)};
    saves.short=saves.fiber;
    for(const [name,spec] of Object.entries(recipes))saves[name]=preparedSave(old,spec);
    for(const s of Object.values(saves)){
        const value=JSON.parse(s).data;
        assert.equal(value.homes.length,3);
        assert.deepEqual(valid(new old.FarmBook(memory(s),epoch)),value.self);
        assert.equal(value.self.tasks.daily.length,3);
    }
    return saves;
}

const legacy=process.argv.includes('--before');
const titles=['milk','fiber','wait',...(legacy?[]:['clock','short',...Object.keys(recipes)])];
const widthFilter=process.env.MARKET_WIDTHS?.split(',').map(Number)??screens.map(s=>s[0]);
const filter=process.env.MARKET_PATHS?.split(',')??titles;
// A real visit at each checkpoint. Avoid converting the same gesture into
// two intentional taps. Repeats marked "twice" deliberately omit the pause.
function audit(ui,pathName,run){
    const {page,read,button,hit,capture,drag}=ui;
    const ids=()=>page.evaluate(()=>farm().buttons.map(b=>b.id));
    const labels=()=>page.evaluate(()=>farm().labels.filter(l=>l.node.active).map(l=>l.string));
    const snapshot=()=>page.evaluate(name=>localStorage.getItem(name),key);
    const taps=[];
    const tap=async(id,twice=false)=>{
        const point=await button(id);
        const {xy,size}=await page.evaluate(([p,id])=>{
            const control=farm().buttons.find(b=>b.id===id);
            const o=screenPoint([0,0]),u=screenPoint([1,1]);
            return {xy:screenPoint(p),size:[control.w*Math.abs(u.x-o.x),control.h*Math.abs(u.y-o.y)].map(Math.round)};
        },[point,id]);
        taps.push({id,at:[xy.x,xy.y].map(Math.round),size,count:twice?2:1});
        if(!twice)await hit(id);
        else {await drag(point);await drag(point);}
    };
    const checkpoint=async(tag)=>{
        const f=await read(),state=JSON.parse(await snapshot());
        if(state.schemaVersion<3&&f.houses){
            // Reading a compatible archive does not force a write. Exercise verifies
            // both the input bytes and the two house levels on entry.
            const {barn,...prior}=state.data.self,{houses,...visible}=f;
            assert.deepEqual(prior,visible,'deferred schema conversion changes no assets');
            assert.equal(houses.small,barn+1);assert.equal(houses.large,barn+1);
        }else assert.deepEqual(state.data.self,f,'the disk snapshot must match the visible farm');
        const name=pathName+'-'+tag;
        await capture(name);
        const image=name+'-'+run.width+'.png';
        const bytes=fs.readFileSync(path.join(process.env.FARM_SHOTS,image));
        assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[2*run.width,2*run.height],image);
        const {id,count,tour,daily}=f.tasks;
        const details={stage:name,image,imageSHA256:stamp(bytes),taps:taps.splice(0),revision:state.revision,
            level:f.level,xp:f.xp,coins:f.coins,goatReadyAt:f.ranch.pens[GOAT]?.readyAt,
            orders:f.orders,ticket:f.ticket,milk:f.ranch.pens[GOAT]?.stock,wheat:f.stock[WHEAT],
            fiber:f.ranch.pens[ALPACA]?.stock,eggs:f.ranch.pens[HEN].stock,pumpkin:f.stock[4],watermelon:f.stock[5],
            delivered:f.yard.made,recipe:f.yard.recipeId,dish:f.yard.pick,served:f.yard.done,goal:id,count,tour:tour?.round,
            daily:daily.map(d=>[d.key,d.count,d.goal,d.claimed]),gems:f.tasks.gems};
        const extra=recipes[pathName];
        if(extra){
            details.ingredients=extra.crops.map(i=>f.stock[i]);
            details.product=f.ranch.pens[extra.animal]?.stock;
        }
        run.rows.push(details);
        return f;
    };
    return {...ui,tap,ids,labels,snapshot,checkpoint};
}
async function milkPath(ui,source){
    const {page,read,drag,tap,button,checkpoint,ids,snapshot,labels}=ui;
    const initial=JSON.parse(source).data.self;
    assert.equal(initial.ranch.pens[GOAT].stock,2);
    assert.deepEqual((await read()).ranch,initial.ranch);
    await drag([144,-255]);
    await page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.scene.ready);
    await checkpoint('01-working');
    await tap('ranch-pen-5');
    const end=initial.ranch.pens[GOAT].readyAt;
    assert.ok(end>await page.evaluate(()=>Date.now()));
    assert.equal((await read()).ranch.pens[GOAT].readyAt,end);
    await page.evaluate(t=>advance(t-Date.now()),end+1000);
    await tap('tab2');await tap('stock-products');await tap('stock-barn');
    await checkpoint('02-ready');
    await tap('ranch-pen-5');
    const collected=await checkpoint('03-collected');
    assert.deepEqual([collected.ranch.pens[GOAT].stock,collected.stock[WHEAT],collected.coins],[3,1,660]);
    assert.equal(collected.ranch.collected,initial.ranch.collected+1);
    await tap('sign-tasks');await tap('task-meals');
    const menu=await page.evaluate(()=>farm().menuState);
    await checkpoint('04-menu');
    if(legacy){
        assert.ok(!menu.choices.some(m=>m.id===10));
        return;
    }
    const dish=menu.choices[2];
    assert.deepEqual([dish.id,dish.recipeId,dish.price],[10,'goat-porridge',105]);
    assert.deepEqual(dish.needs,[{i:WHEAT,qty:1}]);
    assert.deepEqual(dish.products,[{i:GOAT,qty:1}]);
    await tap('meals-take-2',true);
    await button('meals-serve');
    const accepted=await checkpoint('05-reserved');
    assert.deepEqual([accepted.yard.pick,accepted.yard.done,accepted.coins,accepted.ranch.pens[GOAT].stock],[2,false,660,3]);
    assert.equal(accepted.stock[WHEAT],1);
    await tap('tab2');await tap('stock-products');
    await checkpoint('06-warehouse');
    await tap('stock-product-5');
    await button('product-meals');
    await checkpoint('07-sale');
    assert.equal(await page.evaluate(()=>farm().panels.sheet.qty),2);
    await tap('product-sell',true);
    const sold=await checkpoint('08-sold');
    assert.deepEqual([sold.coins,sold.ranch.pens[GOAT].stock,sold.stock[WHEAT]],[756,1,1]);
    await page.waitForTimeout(370);
    await tap('stock-product-5');
    assert.ok(!(await ids()).includes('product-sell'),'last bottle cannot be sold');
    await checkpoint('09-last');
    await tap('product-meals');
    assert.equal((await page.evaluate(()=>farm().menuState)).choices[2].id,dish.id);
    await checkpoint('10-serve');
    await tap('meals-serve',true);
    const served=await read();
    assert.equal(served.xp,sold.xp+16);
    assert.deepEqual([served.coins,served.ranch.pens[GOAT].stock,served.stock[WHEAT],served.yard.done,served.yard.made],
        [756+dish.price,0,0,true,1]);
    assert.ok(!(await ids()).includes('meals-serve'));
    await tap('meal-toast');
    await page.waitForFunction(()=>(farm().album.small.walkers?.some(w=>w.wave.activeInHierarchy)??farm().album.small.hearts.some(h=>h.activeInHierarchy)));
    assert.equal(await page.evaluate(()=>farm().album.small.served),dish.id);
    await checkpoint('11-served');
    assert.ok((await labels()).some(t=>t.includes(dish.name)));
    return {raw:await snapshot(),clock:await page.evaluate(()=>Date.now())+1000};
}
async function milkRestart(ui,prior){
    const {ids,tap,checkpoint,read,labels}=ui;
    assert.deepEqual(await read(),JSON.parse(prior).data.self);
    await tap('sign-tasks');
    assert.ok((await labels()).some(t=>t.includes('已交餐')));
    await tap('task-meals');
    assert.ok(!(await ids()).includes('meals-serve'));
    const f=await checkpoint('12-restart');
    assert.deepEqual(f,JSON.parse(prior).data.self);
}
async function fiberPath(ui,back=false){
    const {tap,page,checkpoint}=ui;
    await tap('tab2');
    const f=await checkpoint('01-ordinary');
    assert.equal(f.ticket.id,4);
    assert.equal(f.ticket.price,165);
    assert.equal(f.ranch.pens[ALPACA].stock,3);
    await tap('stock-order',true);
    await page.waitForFunction(()=>!farm().touring);
    const issued=await checkpoint('02-issued');
    assert.deepEqual([issued.coins,issued.orders,issued.stock[4],issued.ranch.pens[ALPACA].stock],[545,5,0,3]);
    if(legacy){
        assert.deepEqual(issued.ticket,{id:5,i:5,qty:5,price:325});
        return;
    }
    if(back==='missing')return missingOffer(ui,issued);
    return fiberReceipt(ui,issued,back);
}
async function waitPath(ui){
    const {tap,checkpoint}=ui;
    await tap('sign-tasks');
    const f=await checkpoint('01-wait');
    assert.deepEqual([f.tasks.id,f.tasks.count,f.tasks.tour.round],[36,1,1]);
    if(!legacy)await completeTask(ui,f);
}

async function fiberReceipt(ui,issued,back){
    const {tap,read,page,checkpoint,ids,snapshot}=ui;
    const ticket=issued.ticket;
    assert.deepEqual([ticket.version,ticket.route,ticket.item,ticket.qty,ticket.price],[2,'base','watermelon',5,325]);
    assert.deepEqual(ticket.guest,{item:'alpaca-fiber',kind:'product',i:ALPACA,qty:1,price:90});
    const before=await snapshot();
    await page.waitForTimeout(370);
    await tap('stock-order-guest');
    assert.deepEqual(await checkpoint('03-preview'),issued);
    assert.equal(await snapshot(),before,'preview should not write a save');
    await tap('panel-cancel');
    assert.ok((await ids()).includes('stock-order-guest'));
    assert.equal(await snapshot(),before,'cancelling the offer must not reserve anything');
    await tap('stock-order-guest');
    await tap('stock-order-switch',true);
    const selected=await checkpoint('04-switched');
    assert.deepEqual(selected.ticket,{...ticket,route:'guest'});
    assert.deepEqual([selected.stock,selected.ranch,selected.coins],[issued.stock,issued.ranch,issued.coins]);
    if(back){
        await page.waitForTimeout(380);
        await tap('stock-order-original');
        assert.deepEqual(await checkpoint('05-preview'),selected);
        await tap('stock-order-return',true);
        const returned=await checkpoint('06-returned');
        assert.deepEqual(returned.ticket,{...ticket,route:'returned'});
        assert.deepEqual([returned.coins,returned.ranch,returned.stock],[issued.coins,issued.ranch,issued.stock]);
        assert.ok(!(await ids()).some(id=>['stock-order-guest','stock-order-return','stock-order-switch'].includes(id)));
        await page.waitForTimeout(380);
        await tap('stock-order',true);
        const settled=await checkpoint('07-fulfilled');
        assert.deepEqual([settled.coins,settled.orders,settled.stock[5],settled.ranch.pens[ALPACA].stock],[870,6,0,3]);
        assert.equal(settled.xp,issued.xp+6);
        return;
    }
    // Confirmation and the products tab occupy the same place across the modal boundary.
    await page.waitForTimeout(380);
    await tap('stock-products');await tap('stock-product-7');
    await ui.button('product-order');
    assert.equal(await page.evaluate(()=>farm().panels.sheet.qty),2);
    assert.deepEqual(await checkpoint('05-held'),selected);
    await tap('product-order');
    await ui.button('stock-order-original');
    assert.deepEqual(await read(),selected);
    // Reopen the saved choice in an independent context before delivery.
    return {raw:await snapshot(),clock:await page.evaluate(()=>Date.now())+1000};
}
async function fiberRestart(ui,prior){
    const {tap,checkpoint,read,page,ids}=ui;
    const selected=JSON.parse(prior).data.self;
    assert.deepEqual(await read(),selected);
    await tap('tab2');
    assert.deepEqual(await checkpoint('06-reloaded'),selected);
    assert.ok((await ids()).includes('stock-order-original'));
    await tap('stock-order-deliver',true);
    const settled=await checkpoint('07-fulfilled');
    assert.deepEqual([settled.coins,settled.orders,settled.stock[5],settled.ranch.pens[ALPACA].stock],[635,6,5,2]);
    assert.equal(settled.xp,selected.xp+6);
    assert.equal(settled.ranch.revision,selected.ranch.revision+1);
    await page.waitForTimeout(400);
    assert.deepEqual(await read(),settled);
    await tap('stock-find');
    assert.equal(await page.evaluate(()=>farm().page),'land');
    assert.deepEqual(await checkpoint('08-find'),settled);
    await tap('sign-stock');
    assert.equal(await page.evaluate(()=>farm().page),'stock');
    assert.deepEqual(await checkpoint('09-back'),settled);
}
async function completeTask(ui,f){
    const {page,tap,checkpoint}=ui;
    const goal=t=>[t.tasks.id,t.tasks.count,t.tasks.tour,t.plots,t.coins,t.tasks.gems,t.tasks.daily.map(row=>row.key)];
    const daily=t=>t.tasks.daily.find(d=>d.key==='collectAnimal:hen');
    assert.deepEqual([daily(f).count,daily(f).goal,daily(f).claimed],[0,1,false]);
    assert.equal(f.ranch.pens[HEN].stock,0);
    // No production action until the player explicitly touches the animal.
    await tap('task-now');
    await page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.scene.ready,null,{timeout:6500});
    const focused=await checkpoint('02-hen');
    assert.deepEqual(focused,f,'guidance cannot collect, redeem or spend');
    await tap('ranch-pen-0');
    const collected=await checkpoint('03-collected');
    assert.deepEqual(goal(collected),goal(f));
    assert.deepEqual([collected.ranch.pens[HEN].stock,daily(collected).count,daily(collected).claimed],[1,1,false]);
    await tap('return-growth');
    const returned=await checkpoint('04-return');
    assert.deepEqual(goal(returned),goal(f));
    assert.deepEqual(await page.evaluate(()=>[farm().page,farm().taskView.herd]),['tasks',false]);
    assert.deepEqual([daily(returned).count,daily(returned).claimed],[1,false]);
    const i=returned.tasks.daily.findIndex(d=>d.key==='collectAnimal:hen');
    await tap('task-daily-'+i,true);
    const paid=await checkpoint('05-claimed');
    assert.equal(paid.ranch.pens[HEN].stock,1);
    assert.deepEqual([daily(paid).claimed,paid.tasks.gems,paid.tasks.id,paid.tasks.count,paid.coins],[true,2,36,1,f.coins]);
}

async function clockPath(ui){
    await waitPath(ui);
    const {page,ids,labels,checkpoint,snapshot}=ui;
    await page.waitForFunction(()=>!farm().notice,null,{timeout:5600});
    const raw=await snapshot();
    assert.ok((await labels()).includes('2分后熟'));
    assert.ok(!(await ids()).includes('task-now'));
    const tick=async(at,tag,minute,tomato)=>{
        // Change only elapsed time. No touch, direct redraw, scene or save edit.
        const time=epoch+at*1000;
        assert.ok(time>await page.evaluate(()=>Date.now()));
        await page.evaluate(to=>advance(to-Date.now()),time);
        await page.waitForFunction(t=>farm().last>=t,time,{timeout:4200});
        const words=await labels();
        assert.equal(await page.evaluate(()=>farm().page),'tasks');
        assert.deepEqual(words.filter(s=>s.includes('后熟')),minute?['1分后熟']:[],tag);
        assert.equal((await ids()).includes('task-now'),tomato,tag);
        assert.equal(words.some(s=>s.includes('收番茄')),tomato,tag);
        assert.equal(await snapshot(),raw,'stationary board must not write a transaction');
        await checkpoint(tag);
    };
    await tick(54,'06-minute',true,false);
    await tick(92,'07-tomato',true,true);
    await tick(112,'08-ripe',false,false);
}

async function missingOffer(ui,issued){
    const {page,tap,checkpoint,ids,snapshot}=ui;
    await tap('stock-products');await tap('stock-product-7');
    assert.equal(await page.evaluate(()=>farm().panels.sheet.qty),3);
    await tap('product-sell',true);
    const sold=await checkpoint('03-sold');
    assert.deepEqual([sold.coins,sold.ranch.pens[ALPACA].stock,sold.ticket],[761,0,issued.ticket]);
    const raw=await snapshot();
    await tap('stock-fruit');await tap('stock-order-guest');
    assert.ok(!(await ids()).includes('stock-order-switch'));
    assert.deepEqual(await checkpoint('04-missing'),sold);
    await tap('guest-find');
    await page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.scene.ready,null,{timeout:6500});
    await ui.button('ranch-order');
    assert.deepEqual(await checkpoint('05-ranch'),sold);
    await tap('ranch-order');
    assert.equal(await page.evaluate(()=>farm().page),'stock');
    assert.deepEqual(await checkpoint('06-return'),sold);
    await tap('stock-order-guest');
    assert.ok(!(await ids()).includes('stock-order-switch'));
    assert.deepEqual(await checkpoint('07-again'),sold);
    assert.equal(await snapshot(),raw,'finding the missing product must leave the quote intact');
}

function gallery(folder,report){
    const parent=path.dirname(folder),baseline=path.join(parent,'before','steps.json');
    const before=fs.existsSync(baseline)?JSON.parse(fs.readFileSync(baseline,'utf8')).runs:[];
    const labels={
        ...Object.fromEntries(Object.entries(recipes).map(([k,v])=>[k,[v.label,'当日菜单','已接餐单','交付与上桌']])),
        milk:['羊奶粥 · 只卖余量','羊奶在产','到时可收','收取一瓶','今日菜单','接下羊奶粥','牧产存量','确认余量','售出两瓶','最后一瓶留给餐单','返回交餐','上桌与回应','重启确认'],
        fiber:['羊驼绒 · 交熟客单','旧南瓜单','新西瓜单','预览熟客单','确认留绒','可卖余量','重启复核','交付羊驼绒','新单缺货定位','回到新单'],
        original:['羊驼绒 · 独立副本选择原单','旧南瓜单','新西瓜单','预览熟客单','确认留绒','核对原单','回到原报价','交付五个西瓜'],
        short:['羊驼绒 · 缺货找回牧舍','旧南瓜单','发出两份报价','售完三团余量','缺货无法切换','定位至牧舍','返回原单','报价仍锁定'],
        clock:['哈密瓜 · 保持任务页打开','目标即将成熟','引导至母鸡','收取鸡蛋','返回种植任务','领取每日奖励','分钟变更','番茄先成熟','目标成熟'],
        wait:['哈密瓜 · 等待期间收鸡蛋','种植进度','引导至母鸡','收取鸡蛋','返回种植任务','领取每日奖励']
    };
    const body=[],nav=[];
    for(const width of [390,320,768,1024]){
        const entries=report.runs.filter(r=>r.width===width);
        if(!entries.length)continue;
        const screen=width+' × '+entries[0].height;
        nav.push('<a href="#s'+width+'">'+screen+'</a>');
        body.push('<h2 id="s'+width+'">'+screen+'　<a href="#top">回到顶部 ↑</a></h2>');
        for(const {title,rows,sourceSHA256} of entries){
            const ref=before.find(r=>r.width===width&&r.title===title);
            if(ref)assert.equal(ref.sourceSHA256,sourceSHA256,'the before/after fixtures must be identical');
            const card=(r,old)=>{
                const kind=r.stage.split('-')[0],index=Number(r.stage.split('-')[1]);
                const src=(old?'before/':'after/')+r.image;
                assert.ok(/^[a-z0-9/-]+\.png$/.test(src)&&fs.existsSync(path.join(parent,src)));
                const balance=recipes[kind]?'作物余量 '+r.ingredients.join(' / ')+(r.product===undefined?'':' · 牧产余量 '+r.product):kind==='milk'?'羊奶 '+r.milk+' · 小麦 '+r.wheat+' · 已交餐 '+r.delivered:
                    (kind==='wait'||kind==='clock')?'鸡蛋 '+r.eggs+' · 哈密瓜 '+r.count+'/4 · 钻石 '+r.gems:
                    '羊驼绒 '+r.fiber+' · 西瓜 '+r.watermelon+' · 南瓜 '+r.pumpkin;
                return '<a class="card" href="'+src+'"><img loading="lazy" alt="'+labels[kind][index]+'" src="'+src+'"><b>'+
                    (old?'1.1.18 对照':index+'. '+labels[kind][index])+'</b><em>'+r.coins+' 金币</em><small>'+balance+'</small></a>';
            };
            const cursor={milk:3,fiber:1,wait:0}[title];
            for(const kind of (title==='fiber'?['fiber','original']:[title])){
                const items=rows.filter(r=>r.stage.startsWith(kind+'-')).map(r=>card(r,false));
                if(ref&&kind===title)items.splice(cursor,0,card(ref.rows[cursor],true));
                body.push('<h3>'+labels[kind][0]+'</h3><section>'+items.join('')+'</section>');
            }
        }
    }
    const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
        '<title>奶家农场 1.1.21 · 操作对照</title><style>body{max-width:1240px;margin:auto;padding:4vw;color:#254634;background:#fff9ea;font:16px/1.6 system-ui,sans-serif}'+
        'a{color:#116344;text-decoration:none}h2{padding-top:2em;border-bottom:1px solid #dacfac}h2 a{font-size:14px}h3{margin-top:2.5em}p{max-width:780px}'+
        'nav a{display:inline-block;padding:7px 16px;background:#e1eed6;margin:3px;border-radius:10px}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(218px,43%),1fr));gap:22px 14px}'+
        '.card{display:flex;flex-direction:column;gap:3px}img{background:#e2ecda;width:100%;aspect-ratio:1/1.96;object-fit:contain;border-radius:14px}em{font-style:normal;color:#925414}'+
        '#s1024~section{grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr))}#s1024~section img{aspect-ratio:4/3}#s768~section:not(#s1024~section) img{aspect-ratio:3/4}</style>'+
        '<body id="top"><h1>奶家农场 1.1.21 · 操作对照</h1><p>来自独立 Chrome 环境中的 Cocos Web 运行画面。点图查看原始截图。旧档由历史代码按测试条件生成，生产等待使用模拟时钟。羊驼绒的两条结算分支分别使用同一起点的独立副本。</p>'+
        '<nav>'+nav.join('')+'<a href="after/steps.json">逐步操作与余额</a></nav>'+body.join('')+'</body></html>';
    fs.writeFileSync(path.join(parent,'index.html'),html);
}

async function main(){
    assert.ok(!process.env.FARM_CASES,'unset FARM_CASES. Use MARKET_PATHS and MARKET_WIDTHS to run subsets.');
    assert.ok(filter.length&&filter.every(n=>titles.includes(n))&&widthFilter.length&&widthFilter.every(w=>screens.some(s=>s[0]===w)));
    const root=fs.realpathSync(process.argv[2]);
    assert.ok(fs.existsSync(path.join(root,'index.html')));
    const saves=await fixtures();
    const {chromium}=require(process.env.V2_PLAYWRIGHT);
    const folder=path.resolve(process.env.FARM_SHOTS||'screenshots/market-paths',legacy?'before':'after');
    fs.mkdirSync(folder,{recursive:true});
    process.env.FARM_SHOTS=folder;
    const {server,origin}=await serve(root);
    let browser;
    try{
        browser=await chromium.launch({executablePath:process.env.V2_CHROME,headless:true,args:['--mute-audio']});
        if(process.argv.includes('--hive-sources')){
            assert.ok(!oldApiary);
            return await honeySources(browser,origin,folder);
        }
        const report={source:oldVersion,web:path.basename(root),before:legacy,browser:browser.version(),
            clock:'injected',input:'Chromium touch',runs:[]};
        for(const [width,height,inset] of screens){
            if(!widthFilter.includes(width))continue;
            for(const title of filter){
                const raw=saves[title],run={width,height,inset,title,sourceSHA256:stamp(raw),rows:[]};
                const op=recipes[title]?ui=>mealArt(ui,recipes[title]):{milk:milkPath,fiber:ui=>fiberPath(ui),wait:waitPath,clock:clockPath,short:ui=>fiberPath(ui,'missing')}[title];
                let carry;
                await exercise(browser,origin,width,height,raw,async function market(input){
                    carry=await op(audit(input,title,run),raw);
                    if(!legacy){
                        const [saved,backup]=await input.page.evaluate(([k,b])=>[JSON.parse(localStorage.getItem(k)),localStorage.getItem(b)],[key,BACK]);
                        assert.equal(saved.schemaVersion,3);
                        assert.equal(backup,raw,'first migration checkpoint must survive every later write');
                    }
                },inset);
                if(!oldApiary&&title==='honey')
                    await exercise(browser,origin,width,height,raw,sunflower,inset);
                if(carry){
                    await exercise(browser,origin,width,height,carry.raw,async function reload(input){
                        const again=title==='milk'?milkRestart:fiberRestart;
                        await again(audit(input,title,run),carry.raw);
                    },inset,carry.clock);
                }
                if(!legacy&&title==='fiber'){
                    // Mutually exclusive branches are tested in separate local stores.
                    await exercise(browser,origin,width,height,raw,async function rollback(input){
                        await fiberPath(audit(input,'original',run),true);
                    },inset);
                }
                assert.ok(run.rows.length>0);
                console.log(title,width,run.rows.map(r=>r.coins).join(' → '));
                report.runs.push(run);
                fs.writeFileSync(path.join(folder,'steps.json'),JSON.stringify(report,null,2)+'\n');
            }
        }
        assert.equal(report.runs.length,widthFilter.length*filter.length);
        if(!legacy)gallery(folder,report);
    }finally{server.close();await browser?.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
