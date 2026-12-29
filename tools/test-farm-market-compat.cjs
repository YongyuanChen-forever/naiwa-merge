'use strict';
// Use the original serializers, validators, menu and ledgers from each release.
// Synthetic farms are created in RAM. No WeChat or browser keys are accessed.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {load,memory,valid,fixture,T,step,refuses,KEY}=require('./test-farm-compat.cjs');
const {parse,stringify}=JSON;
const DAY=86400000;
function play(b,p,a,t=T) {
    const before=parse(p.raw).revision;
    const msg=b.play(a,t);
    assert.equal(parse(p.raw).revision,before+1,msg);
    return valid(b);
}
async function kitchen(pick) {
    const c=await load(18), env=parse(fixture(c));
    const f=env.data.self;
    f.stock=f.stock.map((_,i)=>24+i);
    const p=memory(stringify(env)), b=new c.FarmBook(p,T);
    for(let n=0;n<7;n++){
        const a={type:n<3?'picnic':'order',slot:n<3?n:n-1};
        play(b,p,a);
    }
    const meal=c.dailyMenu(valid(b),T).choices[2];
    const a={type:'takeMeal',slot:c.dayOf(T),crop:meal.id};
    if(pick!==-1)play(b,p,a);
    if(pick===1)play(b,p,{...a,type:'serveMeal'});
    const daily=c.farmTasks(valid(b),T).daily[0];
    play(b,p,{type:'claimDaily',slot:0,crop:c.dayOf(T),quote:daily.key});
    valid(new c.FarmBook(p,T));
    return {raw:p.raw,meal};
}
test('1.1.18 historical reader signs real open, accepted and fulfilled menus with the same quoted warehouse ticket',async()=>{
    const c=await load(18);
    for(const pick of [-1,0,1]){
        const {raw,meal}=await kitchen(pick);
        const v=parse(raw).data, f=v.self;
        assert.equal(v.homes.length,3);
        assert.equal(f.tasks.gems,1);
        assert.equal(f.orders,6);
        assert.deepEqual(f.ticket,{id:6,i:0,qty:3,price:17});
        assert.equal(f.picnic,3);
        assert.equal(f.yard.pick,pick===-1?-1:2);
        assert.equal(f.yard.done,pick===1);
        assert.deepEqual(c.dailyMenu(f,T).choices[2],meal);
        assert.equal(c.farmTasks(f,T).daily[0].claimed,true);
    }
});
test('1.1.18 old parser reconstructs missing ticket and shared first two picnic deliveries exactly',async()=>{
    const c=await load(18), data=parse(fixture(c));
    for(const f of [data.data.self,...data.data.homes]){
        delete f.ticket;delete f.picnic;
        f.stock=f.stock.map(()=>10);
    }
    const p=memory(stringify(data)), b=new c.FarmBook(p,T);
    for(const [slot,price] of [17,37].entries()){
        const f=valid(b), o=c.order(f);
        assert.deepEqual(o,{id:slot,i:slot,qty:3+slot,price});
        assert.equal(c.sharedPicnic(f),true);
        const next=play(b,p,{type:slot?'picnic':'order',slot});
        assert.equal(next.coins,f.coins+price);
        assert.equal(next.orders,slot+1);
        assert.equal(next.picnic,slot+1);
    }
    assert.equal(c.sharedPicnic(valid(b)),false);
});

const currentKey='naiwa.garden.local:before-120',priorKey='naiwa.garden.local:before-118';
const damaged='naiwa.garden.local:damaged-120',priorDamaged='naiwa.garden.local:damaged-118';
function converted(f){
    const {barn,...rest}=f,open=!!f.ranch;
    const houses={version:1,revision:0,small:open?barn+1:1,large:open?barn+1:1,
        at:open?T:0,grass:2,nextAt:open?T+7200000:0};
    return {...rest,houses};
}
const buyOne={type:'buy',crop:0,qty:1,cost:3};
const serve=(c,d,t=T)=>({type:'serveMeal',slot:c.dayOf(t),crop:d.id});
const warehouse=(c,f,type='order',at=T)=>({type,slot:f.orders,quote:c.saleQuote(f,at)});
function denied(b,p,a,t=T){
    const before=p.raw;
    b.play(a,t);
    assert.equal(b.issue,undefined);
    assert.equal(p.raw,before,'no write or reward on '+a.type);
    assert.deepEqual(valid(b),parse(before).data.self);
}
test('15 → 17 → refused 15 → 20 → refused 18: preserve active progress AND the earlier checkpoint',async()=>{
    const valley=await load(15),hill=await load(17),barn=await load(18),c=await load(20);
    const p=memory(fixture(valley)), initial=valid(new valley.FarmBook(p,T));
    const middle=step(hill,p,'goat');
    const before=p.raw;
    refuses(valley,p);
    const b=new c.FarmBook(p,T);
    assert.deepEqual(valid(b).ranch,valid(middle).ranch);
    assert.deepEqual(b.data.homes.map(h=>h.plots),middle.data.homes.map(h=>h.plots));
    assert.equal(p.raw,before);
    play(b,p,buyOne);
    assert.equal(p.read(currentKey),before);
    assert.equal(parse(p.raw).schemaVersion,3);
    const restored=new c.FarmBook(p,T);
    assert.equal(valid(restored).coins,initial.coins-340-3);
    refuses(barn,p,'future-schema');
    const downgraded=new barn.FarmBook(p,T);
    assert.equal(downgraded.canRestore,false);
    assert.equal(downgraded.restoreBackup(),false);
    assert.deepEqual(valid(new c.FarmBook(p,T)),valid(restored));
});
test('18 menus and all three neighbours survive previews, level changes, retries and later rewards',async()=>{
    const barn=await load(18), c=await load(20);
    for(const pick of [-1,0,1]){
        const {raw,meal}=await kitchen(pick);
        const old=parse(raw),f=old.data.self;
        f.xp=barn.nextXp(f.level)-6;
        const original=stringify(old);
        const p=memory(original), firstCheckpoint=fixture(await load(15));
        p.data.set(priorKey,firstCheckpoint);
        p.data.set(priorDamaged,'{already damaged');
        valid(new barn.FarmBook(p,T));
        const b=new c.FarmBook(p,T);
        assert.deepEqual(valid(b),converted(f));
        assert.deepEqual(b.data.homes,old.data.homes.map(converted));
        b.refresh(T);
        assert.deepEqual(p.writes,[]);
        assert.equal(p.raw,original);
        const dish=c.dailyMenu(valid(b),T);
        assert.deepEqual([dish.pick,dish.done],[f.yard.pick,f.yard.done]);
        if(pick>=0)assert.deepEqual(dish.choices[dish.pick],meal);
        const intent=warehouse(c,f), after=play(b,p,intent);
        assert.equal(after.coins,f.coins+f.ticket.price+10);
        assert.equal(after.level,f.level+1);
        assert.equal(after.orders,7);
        assert.equal(after.ticket.version,2);
        assert.deepEqual(after.yard,f.yard);
        assert.deepEqual(after.ranch,f.ranch);
        assert.deepEqual(after.tasks,f.tasks);
        assert.deepEqual(after.seeds,f.seeds);
        assert.deepEqual(after.stock,f.stock.map((n,i)=>i===f.ticket.i?n-f.ticket.qty:n));
        assert.deepEqual(parse(p.raw).data.homes,old.data.homes.map(converted));
        assert.deepEqual(parse(p.raw).appliedKeys,old.appliedKeys);
        assert.equal(parse(p.raw).schemaVersion,3);
        assert.deepEqual(p.writes,[currentKey,KEY]);
        assert.equal(p.read(currentKey),original);
        assert.equal(p.read(priorKey),firstCheckpoint);
        assert.equal(p.read(priorDamaged),'{already damaged');
        const repeat=new c.FarmBook(p,T);
        assert.deepEqual(valid(repeat),after);
        denied(repeat,p,intent);
        const reward=c.farmTasks(after,T).daily[0];
        denied(repeat,p,{type:'claimDaily',slot:0,crop:c.dayOf(T),quote:reward.key});
        if(pick>=0){
            assert.deepEqual(c.dailyMenu(after,T).choices[2],meal);
            if(pick===0){
                const complete=play(repeat,p,serve(c,meal));
                assert.equal(complete.coins,after.coins+meal.price);
                assert.equal(complete.yard.made,f.yard.made+1);
            }
            denied(new c.FarmBook(p,T),p,serve(c,meal));
        }else{
            const menu=c.dailyMenu(after,T);
            play(repeat,p,{type:'takeMeal',crop:menu.choices[0].id,slot:menu.day});
            assert.equal(valid(repeat).yard.version,2);
        }
        const final=p.raw, back=new barn.FarmBook(p,T);
        assert.equal(back.issue,'future-schema');
        assert.equal(back.canRestore,false);
        assert.equal(back.restoreBackup(),false);
        back.retry();back.refresh(T+DAY);back.play(buyOne,T);
        assert.equal(p.raw,final);
        assert.equal(p.read(priorKey),firstCheckpoint);
        assert.equal(p.read(currentKey),original);
        console.log('18→20',pick,'rev',old.revision,'→',parse(final).revision,'coins',f.coins,'→',parse(final).data.self.coins);
    }
});
test('an old farm without tickets keeps all four 18 prices through the first transaction and level-up',async()=>{
    const c=await load(20), old=await load(18), data=parse(fixture(old));
    const f=data.data.self;
    for(const [index,farm] of [f,...data.data.homes].entries()){
        delete farm.picnic;
        delete farm.ticket;
        farm.orders=5+index;
    }
    f.level=4;
    f.xp=old.nextXp(f.level)-1;
    const p=memory(stringify(data));
    const oldReader=new old.FarmBook(p,T);
    valid(oldReader);
    const expected=[f,...data.data.homes].map(old.order);
    const b=new c.FarmBook(p,T);
    assert.deepEqual([valid(b),...b.data.homes].map(c.order),expected);
    assert.deepEqual(p.writes,[]);
    const grown=play(b,p,{type:'harvest',slot:1},T+31000);
    assert.equal(grown.level,5);
    const reloaded=new c.FarmBook(p,T+31000);
    assert.deepEqual([valid(reloaded),...reloaded.data.homes].map(h=>h.ticket),expected);
    assert.deepEqual([valid(reloaded),...reloaded.data.homes].map(h=>h.picnic),[0,0,0,0]);
    assert.equal(p.read(currentKey),stringify(data));
});
test('old zero ticket and picnic continue through two shared deliveries without double credit',async()=>{
    const c=await load(20),old=await load(18), env=parse(fixture(old));
    const f=env.data.self;
    delete f.ticket;delete f.picnic;
    f.stock[0]=3;f.stock[1]=4;
    const p=memory(stringify(env));
    for(const [slot,price] of [17,37].entries()){
        const b=new c.FarmBook(p,T), initial=valid(b);
        assert.equal(c.sharedPicnic(initial),true);
        const a={type:slot?'picnic':'order',slot};
        const after=play(b,p,a);
        assert.equal(after.coins,initial.coins+price);
        assert.equal(after.stock[slot],0);
        assert.equal(after.orders,slot+1);
        assert.equal(after.picnic,slot+1);
        denied(b,p,{...a,type:slot?'order':'picnic'});
    }
    assert.equal(valid(new c.FarmBook(p,T)).ticket.version,2);
});
test('the latest checkpoint wins, the older one stays read-only and a concurrent upgrade blocks restore',async()=>{
    const c=await load(20), previous=fixture(await load(15)), {raw}=await kitchen(1);
    for(const missing of [true,false])for(const latest of [true,false]){
        const p=memory(missing?undefined:'{broken');
        p.data.set(priorKey,previous);
        p.data.set(priorDamaged,'{old');
        if(latest)p.data.set(currentKey,raw);
        const b=new c.FarmBook(p,T);
        assert.equal(b.canRestore,true);
        if(!latest){
            p.data.set(currentKey,raw);
            assert.equal(b.restoreBackup(),false);
            p.data.delete(currentKey);
        }
        assert.deepEqual(p.writes,[]);
        assert.equal(b.restoreBackup(),true);
        assert.equal(p.read(priorKey),previous);
        assert.equal(p.read(priorDamaged),'{old');
        assert.equal(p.read(damaged),missing?undefined:'{broken');
        assert.equal(p.read(currentKey),latest?raw:undefined);
        const chosen=parse(latest?raw:previous), result=parse(p.raw);
        assert.equal(result.schemaVersion,3);
        assert.equal(result.revision,chosen.revision+1);
        assert.equal(result.data.self.coins,chosen.data.self.coins);
        assert.deepEqual(result.appliedKeys,chosen.appliedKeys);
        assert.deepEqual(result.data.self.tasks,chosen.data.self.tasks);
        if(latest)assert.equal(result.data.self.yard.done,true);
        assert.equal(b.restoreBackup(),false);
    }
    const p=memory('{');
    p.data.set(priorKey,previous);
    p.data.set(currentKey,'{malformed');
    assert.equal(new c.FarmBook(p,T).canRestore,false,'never silently skip an unreadable recent backup');
    assert.deepEqual(p.writes,[]);
});
test('unknown market, ticket or meal versions cannot be replaced, even by a valid checkpoint',async()=>{
    const c=await load(20), {raw}=await kitchen(0);
    for(const edit of [v=>v.marketVersion=2,v=>v.self.ticket.version=9,v=>v.self.yard.version=9,
        v=>v.homes[2].ticket.version=9,v=>v.homes[0].yard={...v.self.yard,version:9}]){
        const env=parse(raw);
        edit(env.data);
        const suspicious=stringify(env);
        const p=memory(suspicious);
        p.data.set(currentKey,raw);
        const b=new c.FarmBook(p,T);
        assert.equal(b.issue,'invalid-save');
        assert.equal(b.canRestore,false);
        assert.equal(b.restoreBackup(),false);
        b.retry();b.refresh(T+DAY);b.play(buyOne,T);
        assert.equal(p.raw,suspicious);
        assert.deepEqual(p.writes,[]);
    }
});

async function oldStock(item){
    const old=await load(18), prior=parse(fixture(old)), farm=prior.data.self;
    // Use the old transaction API to lock the first two shared deliveries. The
    // candidate does not exist yet. None of today's tasks require feeding wheat.
    delete farm.tasks;farm.seedId=0;
    farm.level=6;farm.barn=3;farm.ranch.collected=63;farm.ranch.revision=150;
    farm.ranch.pens=old.LIVESTOCK.map(a=>({owned:a.id==='hen'||a.id==='goat'||a.id==='alpaca',
        readyAt:0,stock:a.productId===item?1:0}));
    farm.stock[0]=5;farm.stock[1]=4;farm.stock[2]=8;
    farm.stock[6]=item==='goat-milk'?1:0;
    for(;farm.seedId<100;farm.seedId++){
        if(!old.farmTasks(farm,T).daily.some(d=>[5,7].includes(d.animal)))break;
    }
    assert.ok(farm.seedId<100);
    const p=memory(stringify(prior)), b=new old.FarmBook(p,T);
    play(b,p,{type:'order',slot:0});
    if(item==='goat-milk')play(b,p,{type:'order',slot:1});
    valid(new old.FarmBook(p,T));
    return p.raw;
}
function retryTransaction(c,p,b,a,ack){
    const before=parse(p.raw).revision, write=p.write;
    p.write=(k,t)=>{
        if(k!==KEY)return write(k,t);
        if(!ack)return false;
        write(k,t);
        throw Error('simulated lost acknowledgement');
    };
    b.play(a,T);
    assert.equal(b.issue,'save-failed');
    assert.equal(parse(p.raw).revision,before+Number(ack));
    const pending=structuredClone(b.data);
    b.play(a,T);b.refresh(T+DAY);
    assert.deepEqual(b.data,pending);
    p.write=write;
    b.retry();
    const committed=p.raw;
    assert.equal(parse(committed).revision,before+1);
    assert.deepEqual(parse(committed).data,pending);
    b.retry();
    assert.equal(p.raw,committed);
    const reloaded=new c.FarmBook(p,T);
    denied(reloaded,p,a);
    return valid(reloaded);
}
test('18 → 20 fibre: reserve once, undo at most once, recover after uncertain acknowledgements on either path',async()=>{
    const c=await load(20), original=await oldStock('alpaca-fiber');
    for(const undo of [true,false]){
        const p=memory(original), b=new c.FarmBook(p,T);
        const base=play(b,p,warehouse(c,valid(b)));
        const offered=base.ticket;
        assert.equal(offered.id,2);
        assert.equal(offered.guest.item,'alpaca-fiber');
        assert.equal(c.sellableProduct(base,7,T),1);
        const selected=retryTransaction(c,p,b,warehouse(c,base,'switchOrder'),true);
        assert.equal(c.sellableProduct(selected,7,T),0);
        assert.equal(base.coins,selected.coins);
        assert.equal(base.orders,selected.orders);
        const resumed=new c.FarmBook(p,T);
        denied(resumed,p,warehouse(c,base));
        if(undo){
            const returned=retryTransaction(c,p,resumed,warehouse(c,selected,'returnOrder'),false);
            assert.deepEqual(returned.ticket,{...offered,route:'returned'});
            assert.equal(c.sellableProduct(returned,7,T),1);
            denied(resumed,p,warehouse(c,returned,'switchOrder'));
        }
        const locked=valid(resumed), due=undo?offered.price:offered.guest.price;
        const paid=retryTransaction(c,p,resumed,warehouse(c,locked),!undo);
        assert.equal(paid.orders,3);
        assert.equal(paid.coins,base.coins+due);
        assert.equal(paid.stock[2],undo?3:8);
        assert.equal(paid.ranch.pens[7].stock,Number(undo));
        assert.equal(p.read(currentKey),original);
    }
});
test('18 → 20 porridge: one remaining wheat and goat milk stay reserved through rollback and restart',async()=>{
    const c=await load(20), original=await oldStock('goat-milk');
    for(const finish of [true,false]){
        const p=memory(original), b=new c.FarmBook(p,T);
        const menu=c.dailyMenu(valid(b),T), dish=menu.choices[2];
        assert.equal(dish.id,10);
        const accepted=retryTransaction(c,p,b,{type:'takeMeal',slot:menu.day,crop:dish.id},false);
        assert.equal(accepted.yard.recipeId,'goat-porridge');
        assert.equal(c.sellableProduct(accepted,5,T),0);
        assert.equal(c.sellableProduct(accepted,5,T-DAY),0);
        assert.equal(c.reservedStock(accepted,T-DAY)[6],1);
        assert.equal(c.reservedStock(accepted,T)[6],1);
        const rebooted=new c.FarmBook(p,T);
        for(const slot of [5,7]){
            assert.equal(c.spareFeed(accepted,slot,T),0);
            denied(rebooted,p,{type:'feedAnimal',slot,qty:1,quote:c.ranchQuote(accepted,slot,T)});
        }
        denied(rebooted,p,{type:'sellProduct',slot:5,qty:1,cost:48,quote:c.ranchQuote(accepted,5,T)});
        denied(rebooted,p,{type:'sellExtra',crop:6,quote:c.saleQuote(accepted,T)});
        denied(rebooted,p,serve(c,dish),T-DAY);
        if(finish){
            const paid=retryTransaction(c,p,rebooted,serve(c,dish),true);
            assert.equal(paid.coins,accepted.coins+dish.price);
            assert.deepEqual([paid.stock[6],paid.ranch.pens[5].stock,paid.yard.made],[0,0,1]);
            assert.equal(paid.yard.done,true);
        }else{
            const midnight=(menu.day+1)*DAY-28800000;
            assert.equal(c.reservedStock(accepted,midnight-1)[6],1);
            assert.equal(c.reservedStock(accepted,midnight)[6],0);
            const previous=c.saleQuote(accepted,T);
            rebooted.refresh(midnight);
            const fresh=valid(new c.FarmBook(p,midnight));
            assert.equal(c.sellableProduct(fresh,5,midnight),1);
            assert.deepEqual([fresh.stock[6],fresh.yard.pick,fresh.yard.done],[1,-1,false]);
            assert.equal(c.dailyMenu(fresh,T).blocked,true);
            denied(rebooted,p,serve(c,dish),T);
            denied(rebooted,p,{type:'sellExtra',quote:previous},midnight);
        }
        assert.equal(p.read(currentKey),original);
    }
});
test('new ticket and menu never accept tampered IDs, price or count from disk',async()=>{
    const c=await load(20), p=memory(await oldStock('alpaca-fiber'));
    const b=new c.FarmBook(p,T);
    play(b,p,warehouse(c,valid(b)));
    const q=memory(await oldStock('goat-milk')), a=new c.FarmBook(q,T);
    play(a,q,{type:'takeMeal',slot:c.dayOf(T),crop:10});
    for(const [data,mutations] of [[p.raw,[
        f=>f.ticket.price++,f=>f.ticket.guest.item='goat-milk',f=>f.ticket.guest.price++,
        f=>f.ticket.guest.qty++,f=>f.ticket.guest.kind='crop',f=>f.ticket.guest.i=6,
        f=>f.ticket.item='wheat',f=>f.ticket.route='unlocked',f=>f.ticket.version=91]],
        [q.raw,[f=>f.yard.recipeId='unknown',f=>f.yard.specialId='tomato-egg',f=>f.yard.version=91]]]){
        for(const mutate of mutations){
            const obj=parse(data);mutate(obj.data.self);
            const broken=stringify(obj),fail=memory(broken);
            const testBook=new c.FarmBook(fail,T);
            assert.equal(testBook.issue,'invalid-save',mutate.toString());
            testBook.play(buyOne,T);testBook.refresh(T+DAY);
            assert.equal(fail.raw,broken);
            assert.deepEqual(fail.writes,[]);
        }
    }
});

test('a byte change to the old primary before the first transaction is a conflict, not a perpetual backup error',async()=>{
    const c=await load(20),original=fixture(await load(18));
    const p=memory(original),b=new c.FarmBook(p,T);
    const reformatted=stringify(parse(original),null,2);
    p.raw=reformatted;
    b.play(buyOne,T);
    assert.equal(b.issue,'conflict');
    assert.equal(p.raw,reformatted);
    assert.deepEqual(p.writes,[]);
    b.retry();
    assert.deepEqual(valid(b),converted(parse(original).data.self));
    play(b,p,buyOne);
    assert.equal(p.read(currentKey),reformatted);
    assert.equal(parse(p.raw).revision,parse(original).revision+1);
});
