'use strict';
// Node 24. Synthetic local snapshot at 23:59:55 Beijing time. Let the real
// daily draw choose the goal, then vary only the sequence of player actions.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {registerHooks} = require('node:module');
registerHooks({resolve(id, ctx, next) {
    if (/^\.\/Farm\w+$/.test(id))
        return {shortCircuit:true, url:new URL(id+'.ts',ctx.parentURL).href};
    return next(id,ctx);
}});
const {act,makeFarm,order,ranchQuote,saleQuote,farmTasks,spareFeed,diamonds,dayOf,penOf,canDeliver} =
    require('../assets/scripts/physics-v2/FarmCore.ts');
const {validFarm} = require('../assets/scripts/physics-v2/FarmBook.ts');
const {issue,newTicket} = require('../assets/scripts/physics-v2/FarmSupply.ts');
const noon = Date.UTC(2026,0,5,4), midnight = Date.UTC(2026,0,5,16), end = midnight-5000;
const ticket = (f,t)=>({type:'order',slot:f.orders,quote:saleQuote(f,t)});
const ration = (f,t)=>({type:'feedAnimal',slot:0,qty:1,quote:ranchQuote(f,0,t)});
const board = f=>farmTasks(f,end).daily;
const task = f=>board(f).find(t=>t.kind==='feedAnimal'&&t.animal===0);
function fixture(legacy) {
    const f=makeFarm(noon);
    f.seedId=2;
    f.level=15;
    f.picnic=3;
    f.orders=5;
    f.stock[0]=1;
    f.stock[5]=5;
    f.ranch={version:1,revision:1,at:noon,pens:[
        {owned:true,readyAt:0,stock:0},{owned:false,readyAt:0,stock:0}]};
    f.ticket=legacy?issue(f.orders,f.level):newTicket(f,noon);
    act(f,{type:'enterTasks'},noon);
    assert.ok(validFarm(f));
    assert.deepEqual([order(f).i,order(f).qty,order(f).price],[5,5,325]);
    assert.equal(task(f).count,0);
    assert.equal(spareFeed(f,0,end),1);
    return f;
}
function denied(f,a,t) {
    const before=structuredClone(f);
    assert.throws(()=>act(f,a,t));
    assert.deepEqual(f,before);
}
for(const legacy of [true,false])for(const feedFirst of [false,true]){
    test((legacy?'1.1.18':'1.1.19')+' | '+(feedFirst?'feed then deliver':'deliver then feed')+
        ' protects the last daily ration and pays once',()=>{
        const f=fixture(legacy);
        const keys=board(f).map(t=>t.key), oldCoins=f.coins, oldTicket=ticket(f,end);
        // Ordinary rotation would reserve three radishes. Only one remains.
        assert.equal(issue(f.orders+1,f.level).i,0);
        if(feedFirst) {
            act(f,ration(f,end),end);
            if(!legacy)denied(f,oldTicket,end+1000);
            act(f,ticket(f,end+1000),end+1000);
            assert.equal(order(f).item,'radish');
            assert.equal(order(f).avoid,undefined);
        } else {
            act(f,oldTicket,end);
            assert.deepEqual(order(f).avoid,['radish']);
            assert.equal(order(f).item,'tomato');
            assert.equal(spareFeed(f,0,end+1000),1);
            act(f,ration(f,end+1000),end+1000);
        }
        denied(f,oldTicket,end+2000);
        assert.equal(f.coins,oldCoins+325);
        assert.equal(f.orders,6);
        assert.equal(f.stock[0]+f.stock[5],0);
        assert.equal(penOf(f,0).readyAt,(feedFirst?end:end+1000)+60000);
        assert.deepEqual(board(f).map(t=>t.key),keys);
        const goal=task(f);
        assert.equal(goal.count,goal.goal);
        const claim={type:'claimDaily',crop:dayOf(end),slot:goal.id,quote:goal.key};
        act(f,claim,end+3000);
        denied(f,claim,end+4000);
        assert.equal(diamonds(f),goal.gems);
        assert.ok(validFarm(f));
    });
}
test('rerouted ticket keeps its original quote across midnight and rejects tampering',()=>{
    const f=fixture(true);
    f.stock[1]=3;
    act(f,ticket(f,end),end);
    const pending=structuredClone(order(f));
    assert.deepEqual([pending.item,pending.qty,pending.price],['tomato',3,29]);
    for(const patch of [{price:30},{avoid:['tomato']},{avoid:undefined},{avoid:['radish','radish']}]){
        assert.equal(validFarm({...f,ticket:{...pending,...patch}}),false);
    }
    act(f,ration(f,end+1000),end+1000);
    const stale=ticket(f,midnight-1);
    const saved=JSON.parse(JSON.stringify(f));
    act(saved,{type:'enterTasks'},midnight);
    assert.equal(saved.tasks.day,dayOf(midnight));
    assert.deepEqual(order(saved),pending);
    assert.ok(validFarm(saved));
    denied(saved,stale,midnight);
    assert.ok(canDeliver(saved,'order',midnight));
    const coins=saved.coins, fresh=ticket(saved,midnight);
    act(saved,fresh,midnight);
    assert.equal(saved.coins,coins+29);
    assert.equal(saved.stock[1],0);
    assert.equal(saved.orders,7);
    denied(saved,fresh,midnight);
    assert.ok(validFarm(saved));
});
