'use strict';
// Exercise issuance via the real first two picnic deliveries. Synthetic memory only.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {load,memory,valid,fixture,T}=require('./test-farm-compat.cjs');
const crops=['wheat','potato','sunflower','grape','pineapple','hami-melon'];
const fibres=['wool','rabbit-fiber','alpaca-fiber'];
const recipes=[
    [9,'potato-duck','potato','duck-egg'],
    [10,'goat-porridge','wheat','goat-milk'],
    [11,'grape-honey','grape','honey'],
    [12,'melon-platter','hami-melon','pineapple']
];
function open(c,raw){
    const p=memory(raw);
    const b=new c.FarmBook(p,T);
    valid(b);
    function apply(a,allowed=true,target=-1){
        const before=p.raw,msg=b.play(a,T,target);
        const f=valid(b);
        if(allowed)assert.equal(JSON.parse(p.raw).revision,JSON.parse(before).revision+1,msg);
        else assert.ok(before===p.raw,'unexpected transaction '+a.type+' '+msg);
        return f;
    }
    return {apply,raw:()=>p.raw,read:()=>valid(b)};
}
async function setup(counts){
    const c=await load(20), prior=await load(18);
    const env=JSON.parse(fixture(prior)),f=env.data.self;
    delete f.tasks;
    f.level=18; f.xp=0; f.barn=3;
    // All owned pens are producing, so no daily objective needs an extra ration.
    f.ranch={version:2,collected:100,revision:250,at:T,pens:c.LIVESTOCK.map(a=>({
        owned:true,readyAt:T+a.time*1000,stock:counts[a.productId]??0
    }))};
    f.stock=c.CROPS.map(a=>counts[a.id]??0);
    f.stock[0]=3;f.stock[1]=4;
    const raw=JSON.stringify(env);
    valid(new prior.FarmBook(memory(raw),T));
    const session=open(c,raw);
    session.apply({type:'order',slot:0});
    return {c,session};
}
function entry(c,item){
    const crop=c.CROPS.find(k=>k.id===item);
    const spec=crop||c.LIVESTOCK.find(k=>k.productId===item),i=spec.slot;
    return {
        i,kind:crop?'crop':'product',value:spec.sell,
        count:f=>crop?f.stock[i]:c.penOf(f,i).stock,
        sale:(f,qty,extra)=>crop?
            {type:extra?'sellExtra':'sell',crop:i,quote:c.saleQuote(f,T)}:
            {type:'sellProduct',slot:i,cost:qty*spec.sell,qty,quote:c.ranchQuote(f,i,T)}
    };
}
const ticket=(c,f,type='order')=>({type,slot:f.orders,quote:c.saleQuote(f,T)});
for(const item of [...crops,...fibres])test('issue, sell out before switch, reserve, sell surplus and settle once: '+item,async()=>{
    const {c,session}=await setup({[item]:3});
    const e=entry(c,item),f=session.apply({type:'picnic',slot:1});
    const price=e.value+Math.min(18,Math.ceil(e.value/4)+4);
    assert.equal(f.ticket.id,2);
    assert.deepEqual(f.ticket.guest,{kind:e.kind,item,i:e.i,qty:1,price});
    assert.equal(e.count(f),3);
    const change=ticket(c,f,'switchOrder');
    const sold=open(c,session.raw());
    const depleted=sold.apply(e.sale(f,3,false));
    assert.equal(e.count(depleted),0);
    assert.equal(depleted.coins,f.coins+3*e.value);
    assert.equal(c.canSwitch(depleted,T),false);
    sold.apply(change,false);
    sold.apply(ticket(c,depleted,'switchOrder'),false);
    assert.equal(open(c,sold.raw()).read().ticket.route,'base');
    session.apply(change,false,0);
    const selected=session.apply(change);
    assert.equal(c.order(selected).item,item);
    assert.equal(selected.coins,f.coins);
    session.apply(e.sale(selected,3,false),false);
    const spare=session.apply(e.sale(selected,2,true));
    assert.equal(e.count(spare),1);
    assert.equal(spare.coins,f.coins+2*e.value);
    session.apply(e.sale(spare,1,true),false);
    const resumed=open(c,session.raw()), pay=ticket(c,resumed.read());
    resumed.apply(ticket(c,selected),false);
    resumed.apply(pay,false,1);
    const result=resumed.apply(pay);
    assert.equal(result.coins,spare.coins+price);
    assert.equal(e.count(result),0);
    assert.equal(result.orders,3);
    resumed.apply(pay,false);
    open(c,resumed.raw()).apply(pay,false);
});
for(const [id,recipeId,a,b] of recipes)test('accept, restart, reserve, serve once, reject impossible recipe: '+recipeId,async()=>{
    const {c,session}=await setup({[a]:2,[b]:2});
    const f=session.read(),dish=c.dailyMenu(f,T).choices[2];
    const parts=[entry(c,a),entry(c,b)];
    assert.equal(dish?.id,id);
    const take={type:'takeMeal',slot:c.dayOf(T),crop:id},serve={...take,type:'serveMeal'};
    session.apply(serve,false);
    session.apply(take,false,2);
    const accepted=session.apply(take);
    assert.equal(accepted.yard.recipeId,recipeId);
    assert.equal(accepted.coins,f.coins);
    const resumed=open(c,session.raw());
    assert.deepEqual(c.dailyMenu(resumed.read(),T).choices[2],dish);
    resumed.apply(take,false);
    for(const part of parts){
        resumed.apply(part.sale(resumed.read(),2,false),false);
        const extra=resumed.apply(part.sale(resumed.read(),1,true));
        assert.equal(part.count(extra),1);
    }
    const before=resumed.read();
    const result=resumed.apply(serve);
    for(const part of parts)assert.equal(part.count(result),0);
    assert.equal(result.coins,before.coins+dish.price);
    assert.equal(result.yard.made,(before.yard.made??0)+1);
    resumed.apply(serve,false);
    open(c,resumed.raw()).apply(serve,false);
    const empty=await setup({});
    assert.ok(!c.dailyMenu(empty.session.read(),T).choices.some(m=>m.id===id));
    empty.session.apply(take,false);
    // A source producing later may offer prep now, but cannot be cashed out early.
    const waiting=await setup({[a]:1});
    assert.equal(c.dailyMenu(waiting.session.read(),T).choices[2]?.id,id);
    waiting.session.apply(take);
    waiting.session.apply(serve,false);
    open(c,waiting.session.raw()).apply(serve,false);
});
