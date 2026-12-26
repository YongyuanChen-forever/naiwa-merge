'use strict';
// Real local save adapter. Isolated ports, no writes to disk or the host clock.
const test=require('node:test'),assert=require('node:assert/strict');
const {registerHooks}=require('node:module');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const staged=process.env.FARM_COMPILED==='1';
const assets=resolve(__dirname,staged?require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'temp/naiwa-1.1.8/assets'):'../naiwa-map2-animals/assets');
const source=staged?resolve(assets,'scripts/physics-v2'):__dirname;
const store=pathToFileURL(resolve(assets,'vendor/wechat-minigame-kit/src/store.js')).href;
registerHooks({resolve(id,context,next){
    if(id==='./FarmCore')return {shortCircuit:true,url:new URL('./FarmCore.ts',context.parentURL).href};
    if(id==='../../vendor/wechat-minigame-kit/src/store.js')return {shortCircuit:true,url:store};
    return next(id,context);
}});
const {FarmBook,teaOf,giftOf}=require(resolve(source,'FarmBook.ts'));
const {dayOf,reservedStock,dailyMenu}=require(resolve(source,'FarmCore.ts'));
const {FarmBook:Legacy}=require('../naiwa-1.1.6/FarmBook.ts');
const T=Date.UTC(2026,0,1,12),midnight=Date.UTC(2026,0,1,16),day=86400000;
const host=(now=T)=>({type:'tea',slot:dayOf(now)});
const gift=(crop,round=0,now=T)=>({type:'gift',slot:dayOf(now),round,crop});
const water={type:'water',slot:2};
function port(raw){
    return {raw,fault:'',writes:0,
        read(key){assert.equal(key,'naiwa.garden.local:save');return this.raw;},
        write(key,v){
            assert.equal(key,'naiwa.garden.local:save');this.writes++;
            if(this.fault==='reject')return false;
            this.raw=v;
            if(this.fault==='uncertain')throw Error('ack lost');
            return true;
        }
    };
}
function legacy(){
    const p=port(),old=new Legacy(p,T);
    old.play({type:'daily'},T);
    old.play({type:'plant',slot:0,crop:0},T);
    old.play({type:'water',slot:0},T);
    old.play({type:'harvest',slot:0},T+30000);
    old.play({type:'picnic',slot:0},T+30000);
    old.play({type:'buyStyle',slot:0,crop:1},T+30000);
    old.play({type:'plant',slot:4,crop:1},T+30000);
    old.play({type:'takeMeal',slot:dayOf(T),crop:dailyMenu(old.data.self,T).choices[1].id},T+30000);
    old.play(water,T+30000,0);
    assert(!old.issue);assert.equal(old.data.self.yard.styles[0],1);
    assert.equal(old.data.self.yard.pick,1);
    return p.raw;
}
function loaded(stock){
    const v=new Legacy(port(),T).data;
    v.self.stock.fill(stock);
    return port(JSON.stringify({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion:1,revision:3,appliedKeys:[],data:v}));
}
function deny(b,a,now,target,match){
    const before=structuredClone(b.data);
    assert.match(b.play(a,now,target),match);
    assert.deepEqual(b.data,before);assert(!b.issue);
}
function gather(b,now=T){
    for(let i=0;i<3;i++)b.play(water,now,i);
    assert.equal(teaOf(b.data).mask,7);
}

test('1.1.6 save keeps active crops, daily meal, owned styles and prior care; reading or rejecting writes nothing',()=>{
    const raw=legacy(),p=port(raw),b=new FarmBook(p,T+31000),before=JSON.parse(raw).data;
    assert.deepEqual(b.data,before);
    assert.deepEqual(teaOf(b.data),{mask:0,day:-1,rounds:0,events:[]});
    deny(b,water,T+31000,0,/浇过水/);deny(b,host(),T+31000,-1,/集齐/);
    assert.equal(p.writes,0);assert.equal(p.raw,raw);
    b.play(water,T+31000,2);
    const f=new FarmBook(p,T+32000);
    assert.equal(teaOf(f.data).mask,4);assert.deepEqual(f.data.self.yard,before.self.yard);
    for(const key of ['plots','ticket','stock','coins','seeds','day','picnic','picked'])assert.deepEqual(f.data.self[key],before.self[key]);
    assert.deepEqual(f.data.homes[0],before.homes[0]);assert.equal(p.writes,1);
});

test('only successful local watering, weeding and pest care stamp each neighbor; visits, theft and self care do not',()=>{
    const p=port(),b=new FarmBook(p,T);
    b.play({type:'plant',slot:2,crop:0},T);b.play(water,T);
    b.refresh(T,2);b.play({type:'steal',slot:0},T,2);
    assert.equal(teaOf(b.data).mask,0);
    deny(b,{type:'weed',slot:2},T,0,/无需处理/);
    deny(b,{type:'water',slot:0},T,1,/已成熟|已经成熟/);
    b.play({type:'bug',slot:2},T,0);assert.equal(teaOf(b.data).mask,1);
    const xp=b.data.self.xp;b.play(water,T,0);
    assert.equal(teaOf(b.data).mask,1);assert.equal(b.data.self.xp,xp+1);
    b.play({type:'weed',slot:2},T,1);assert.equal(teaOf(b.data).mask,3);
    b.play(water,T,2);assert.equal(teaOf(b.data).mask,7);
    deny(b,host(),T,2,/回家/);assert.equal(teaOf(new FarmBook(p,T).data).mask,7);
});

test('only the cheapest true surplus can be given, never a reserved daily, picnic or regular ingredient',()=>{
    const p=loaded(20),b=new FarmBook(p,T);
    b.play({type:'takeMeal',slot:dayOf(T),crop:dailyMenu(b.data.self,T).choices[1].id},T);
    const keep=reservedStock(b.data.self,T);
    assert.equal(giftOf(b.data.self,T),0);
    deny(b,gift(4),T,1,/变化/);deny(b,gift(0),T,-1,/选择/);
    deny(b,{...gift(0),round:undefined},T,1,/更新/);deny(b,gift(0),midnight,1,/换日/);
    const coins=b.data.self.coins;b.play(gift(0),T,1);
    assert.equal(b.data.self.stock[0],19);assert.equal(b.data.homes[1].stock[0],1);
    assert.equal(teaOf(b.data).mask,2);assert.equal(b.data.self.coins,coins);
    deny(b,gift(0),T,1,/已收下/);
    b.play({type:'sellExtra',slot:dayOf(T)},T);
    assert.deepEqual(b.data.self.stock,keep);assert.equal(giftOf(b.data.self,T),-1);
    deny(b,gift(1),T,0,/没有多余/);
    assert.deepEqual(new FarmBook(p,T).data,b.data);
    b.play({type:'steal',slot:1},T,0);
    assert.equal(giftOf(b.data.self,T),1);b.play(gift(1),T,0);assert.deepEqual(b.data.self.stock,keep);
});

test('one tea per Beijing day; new stamps may accrue immediately, survive midnight and cannot replay an old gift',()=>{
    const p=loaded(12),b=new FarmBook(p,T),bags=b.data.self.bags;
    deny(b,host(),T,-1,/集齐/);gather(b);deny(b,host(),midnight,-1,/换日/);
    b.play(host(),midnight-1);
    assert.deepEqual(teaOf(b.data),{mask:0,rounds:1,day:dayOf(T),events:[]});
    assert.equal(b.data.self.bags,bags+1);assert.match(b.data.self.log[0],/星灯茶会/);
    deny(b,host(),T,-1,/办过/);deny(b,gift(0,0),T,1,/更新/);
    for(let i=0;i<3;i++)b.play(gift(0,1),midnight-1,i);
    deny(b,host(),midnight-1,-1,/办过/);
    const after=new FarmBook(p,midnight);after.refresh(midnight);
    assert.equal(teaOf(after.data).mask,7);
    deny(after,host(),T,-1,/校准/);deny(after,host(),midnight,-1,/换日/);
    after.play(host(midnight),midnight);
    assert.equal(after.data.self.bags,bags+2);assert.equal(teaOf(after.data).rounds,2);
    deny(after,gift(0,2),T,1,/校准/);
    after.play(gift(0,2,midnight),midnight,2);
    after.refresh(midnight+7*day);assert.equal(teaOf(after.data).mask,4);
    assert.equal(new FarmBook(p,midnight+7*day).data.self.bags,bags+2);
});

test('NPC log records actual waters and picks by actor, newest first, six events at most and no replay on clock reversal',()=>{
    const p=port(),b=new FarmBook(p,T);
    b.refresh(T+120000);assert.deepEqual(teaOf(b.data).events,[]);
    b.play({type:'plant',crop:1,slot:0},T+220000);
    b.refresh(T+240000);const who=t=>Math.floor(t/120000)%3;
    assert.deepEqual(teaOf(b.data).events,[{who:who(T+240000),at:T+240000,kind:'water',crop:1}]);
    b.refresh(T+360000);assert.equal(teaOf(b.data).events[0].kind,'steal');
    b.refresh(T+360000);b.refresh(T);assert.equal(teaOf(b.data).events.length,2);
    b.play({type:'harvest',slot:0},T+360000);
    b.play({type:'sow',crop:0},T+360000);
    for(let i=4;i<=9;i++)b.refresh(T+i*120000);
    const next=new FarmBook(p,T+day),t=teaOf(next.data);
    assert.equal(t.mask,0);assert.equal(t.events.length,6);
    t.events.forEach((e,i)=>{
        const at=T+(9-i)*120000;assert.deepEqual(e,{who:who(at),at,kind:'steal',crop:0});
    });
    next.refresh(T+day);assert.deepEqual(teaOf(next.data).events,t.events);
});

test('opening visit history acknowledges only current visits and persists across restarts',()=>{
    const p=port(),b=new FarmBook(p,T);
    b.play({type:'plant',slot:0,crop:0},T);
    b.play({type:'plant',slot:1,crop:0},T);
    b.refresh(T+120000);
    assert.equal(b.unread.at,T+120000);
    const original=structuredClone(b.data);
    b.readVisits();
    assert.deepEqual(b.data,{...original,seenAt:T+120000});
    const next=new FarmBook(p,T+130000),writes=p.writes;
    assert(!next.unread);next.readVisits();assert.equal(p.writes,writes);
    next.refresh(T+240000);assert.equal(next.unread.at,T+240000);
    p.fault='reject';next.readVisits();assert(next.issue);
    p.fault='';next.retry();assert(!next.issue);
    assert(!new FarmBook(p,T+240000).unread);
});

for(const mode of ['reject','uncertain'])test('retry persists exactly one gift, party and inbound visit after '+mode,()=>{
    const p=loaded(20),b=new FarmBook(p,T);
    function retry(run){
        const prev=p.writes;
        p.fault=mode;run();assert.equal(b.issue,'save-failed');run();assert.equal(p.writes,prev+1);
        p.fault='';b.retry();assert(!b.issue);assert.deepEqual(new FarmBook(p,T).data,b.data);
        assert.equal(p.writes-prev,mode==='reject'?2:1);
    }
    retry(()=>b.play(gift(0),T,0));assert.equal(b.data.self.stock[0],19);assert.equal(b.data.homes[0].stock[0],1);
    gather(b);const bags=b.data.self.bags;
    retry(()=>b.play(host(),T));assert.equal(b.data.self.bags,bags+1);assert.equal(teaOf(b.data).rounds,1);
    b.play({type:'plant',slot:0,crop:0},T);
    retry(()=>b.refresh(T+120000));assert.equal(teaOf(b.data).events.length,1);
});

test('stale saves cannot issue a second tea and malformed tea records stay intact for recovery',()=>{
    const p=loaded(20),b=new FarmBook(p,T);gather(b);
    const other=new FarmBook(p,T);b.play(host(),T);other.play(host(),T);
    assert.equal(other.issue,'conflict');other.retry();assert.deepEqual(other.data,b.data);
    deny(other,host(),T,-1,/办过/);
    b.play({type:'plant',slot:0,crop:0},T);b.refresh(T+120000);
    for(const corrupt of [
        v=>v.tea=null,t=>t.tea.mask=8,t=>t.tea.mask=-1,t=>t.tea.rounds=0,t=>t.tea.day++,
        t=>t.tea.events[0].who=3,t=>t.tea.events[0].crop=6,t=>t.tea.events[0].kind='gift',
        t=>t.tea.events[0].at++,t=>t.tea.events.push({...t.tea.events[0]}),t=>t.tea.events=Array(7).fill(null)
    ]){
        const raw=JSON.parse(p.raw);corrupt(raw.data);
        const bad=port(JSON.stringify(raw)),book=new FarmBook(bad,T);
        assert.equal(book.issue,'invalid-save');book.refresh(T+day);book.play(host(),T);book.retry();
        assert.equal(bad.writes,0);
    }
});
