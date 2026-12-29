'use strict';
// Node 24. Read the exact Git blobs, including each revision's own validator,
// rules and storage kit. No checkout, network access, files or platform storage.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {registerHooks} = require('node:module');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {execFileSync} = require('node:child_process');
const root = resolve(__dirname, '..'), src = 'assets/scripts/physics-v2/';
const dir = pathToFileURL(resolve(root, src)).href+'/';
const store = 'assets/vendor/wechat-minigame-kit/src/store.js';
const versions = {15:'d2ddcb8ef5082e514891af7352385d2f4c0333d5',16:'93b3a26fa6d58304984ed186faa100660018d0d7',
    17:'d489ec4293e9c03cc71684d2093c5cc97e169968',18:'7bca6ab470162651b209f9350a73647e802a16d0',
    19:'0cc38ee173714fdfb72b84bd8380b9daf4cba459'};
const T = Date.UTC(2026,0,1,1);
const KEY = 'naiwa.garden.local:save', BACK = 'naiwa.garden.local:before-120', BAD = 'naiwa.garden.local:damaged-120';
const parse = JSON.parse, serialize = JSON.stringify;
const seed = {type:'plant',crop:0,slot:0};
function source(v,file) {
    assert.ok(versions[v]);
    return execFileSync('git',['show',versions[v]+':'+file],{cwd:root,encoding:'utf8',windowsHide:true});
}
registerHooks({
    resolve(id,context,next) {
        if(id===dir+'FarmLab.ts?historic=17')return {shortCircuit:true,url:id};
        if(context.parentURL?.startsWith(dir)){
            const search=new URL(context.parentURL).search;
            if(/^\.\/Farm\w+$/.test(id))return {shortCircuit:true,url:new URL(id+'.ts'+search,dir).href};
            if(search&&id==='../../vendor/wechat-minigame-kit/src/store.js')
                return {shortCircuit:true,url:dir+'HistoricStore.js'+search};
        }
        return next(id,context);
    },
    load(url,context,next) {
        if(url.startsWith(dir)){
            const v=new URL(url).searchParams.get('historic');
            if(v){
                const file=url.slice(dir.length).split('?')[0];
                if(file==='HistoricStore.js')return {shortCircuit:true,format:'module',
                    source:'const module = {exports:{}};\n'+source(v,store)+'\nexport default module.exports;\n'};
                return {shortCircuit:true,format:'module-typescript',
                    source:source(v,file==='FarmLab.ts'?'tools/farm-lab/FarmLab.ts.in':src+file)};
            }
        }
        return next(url,context);
    }
});
const clients={};
async function load(v){
    if(clients[v])return clients[v];
    const get=name=>import(dir+'Farm'+name+'.ts'+(v===20?'':'?historic='+v));
    return clients[v]={...await get('Book'),...await get('Core'),...v===17?await get('Lab'):{}};
}
function memory(raw) {
    const data=new Map(), writes=[];
    if(raw!==undefined)data.set(KEY,raw);
    return {data,writes,read(key){return data.get(key);},write(key,bytes){writes.push(key);data.set(key,bytes);return true;},
        get raw(){return data.get(KEY);},set raw(s){data.set(KEY,s);}};
}
function valid(book){
    assert.equal(book.issue,undefined);
    return book.data.self;
}
function fixture(c) {
    // Seed a legal high-level farm, then serialize with the historic client’s own transaction.
    const data=new c.FarmBook(memory(),T).data;
    const f=data.self;
    f.level=7; f.coins=900; f.picked=48;
    f.ranch={version:2,collected:24,revision:56,at:T,pens:c.LIVESTOCK.slice(0,4).map(a=>({owned:true,readyAt:T+a.time*1000,stock:2}))};
    const raw=serialize({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion:1,revision:7,appliedKeys:['order:7'],data});
    const p=memory(raw),b=new c.FarmBook(p,T);
    valid(b);
    b.play({type:'plant',crop:0,slot:1},T);
    assert.equal(valid(b).tasks.version,c.CROPS.length===6?1:2);
    assert.equal(parse(p.raw).revision,8);
    return p.raw;
}
function step(c,p,mode){
    const b=new c.FarmBook(p,T);valid(b);
    b.refresh(T);valid(b); // FarmGame constructor calls refresh immediately
    if(mode==='plant'){
        b.play(seed,T);
        assert.equal(valid(b).plots[0].crop,0);
    }
    if(mode==='goat'){
        const slot=c.LIVESTOCK.find(a=>a.id==='goat').slot;
        b.play({type:'adopt',slot,cost:c.LIVESTOCK[slot].cost,quote:c.ranchQuote(valid(b),slot,T)},T);
        assert.equal(valid(b).ranch.pens[slot].owned,true);
    }
    return b;
}
function summary(raw) {
    const {revision,data:{self:f,homes}}=parse(raw);
    return [revision,f.tasks.version,f.seeds.length,homes.map(x=>x.seeds.length).join('/'),f.ranch.pens.length,f.coins].join(' ');
}
function refuses(old,p,code='invalid-save'){
    const before=p.raw,writes=p.writes.length;
    const b=new old.FarmBook(p,T);
    assert.equal(b.issue,code);
    b.retry();b.play(seed,T);b.refresh(T+86400000);
    assert.equal(b.issue,code);
    assert.equal(p.raw,before);assert.equal(p.writes.length,writes);
}
module.exports={load,memory,valid,versions,BACK,fixture,step,refuses,T,KEY};
if(require.main===module){
test('1.1.15 reader independently rejects task v2, widened player, neighbour, and six-pen ranch',async()=>{
    const old=await load(15), raw=fixture(old);
    for(const v of [16,17]){
        const c=await load(v);
        for(const mode of v===16?['enter','plant']:['enter','plant','goat']){
            const p=memory(raw);
            valid(new c.FarmBook(p,T));
            assert.equal(p.raw,raw); // Open alone before refresh
            step(c,p,mode);
            const {self,homes}=parse(p.raw).data, prior=parse(raw).data.self;
            console.log('15→'+v+'→15',mode,summary(raw),'→',summary(p.raw),'invalid-save');
            assert.equal(p.writes.length,mode==='enter'?1:2);
            refuses(old,p);
            assert.equal(old.validFarm({...prior,tasks:self.tasks}),false);
            assert.equal(old.validFarm({...prior,seeds:self.seeds,stock:self.stock}),v===16);
            assert.equal(old.validFarm(homes[0]),v===16);
            assert.equal(old.validRanch(self),mode!=='goat');
            if(v===17){
                const one=parse(raw);one.data.homes[0]=homes[0];
                refuses(old,memory(serialize(one)));
                const pet=parse(raw);pet.data.self.ranch=self.ranch;
                if(mode==='goat')refuses(old,memory(serialize(pet)));
            }
            valid(new c.FarmBook(p,T));
        }
    }
});
test('15→isolated historical lab→15 keeps exact player text across edits, backup, clock and reset',async()=>{
    const old=await load(15), raw=fixture(old), p=memory(raw);
    const {FarmLab}=await load(17);
    const lab=new FarmLab(p,()=>T);
    lab.preset('旧四只在产');lab.saveBackup();lab.adjust('金币',5);lab.advance('次日');
    lab.preset('未知版本');assert.equal(lab.open().issue,'future-schema');
    lab.restore();valid(lab.open());lab.reset();
    assert.ok(p.writes.length>0&&p.writes.every(k=>k.startsWith('naiwa.lab.117:')));
    assert.equal(p.raw,raw);valid(new old.FarmBook(p,T));
});
test('15→20, 15→16→20, 15→17→20, native 17→20 preserve original text, timers and rewards',async()=>{
    const c=await load(20), old=await load(15), hill=await load(17);
    const p15=memory(fixture(old)), f15=new old.FarmBook(p15,T);
    f15.play({type:'claimDaily',slot:0,crop:old.dayOf(T)},T);
    assert.equal(valid(f15).tasks.gems,1);
    for(const v of [15,16,17,117]){
        const native=v===117;
        const prior=await load(native?17:v);
        for(const mode of v<17?['enter','plant']:['enter','plant','goat']){
            const p=memory(native?fixture(hill):p15.raw);
            step(prior,p,mode);
            const before=p.raw, parsed=parse(before);
            const {self,homes}=parsed.data;
            p.writes.length=0;
            const b=new c.FarmBook(p,T);
            assert.equal(valid(b).houses.large,3); // no loss of prior eligibility, even before adopting
            assert.equal(p.raw,before);assert.equal(p.writes.length,0);
            for(const [i,h] of [self,...homes].entries()){
                const f=[b.data.self,...b.data.homes][i];
                const padded=Array(c.CROPS.length-h.seeds.length).fill(0);
                assert.deepEqual(f,{...h,seeds:[...h.seeds,...padded],stock:[...h.stock,...padded],
                    houses:i?c.makeFarm(T).houses:{version:1,small:3,large:3,grass:2,at:T,nextAt:T+c.GRASS_INTERVAL,revision:0}});
            }
            b.refresh(T);
            if(v>15){assert.equal(p.raw,before);assert.equal(p.writes.length,0);}
            b.play({type:'plant',slot:2,crop:0},T);
            assert.ok(valid(b).plots[2]);
            assert.deepEqual(p.writes,v===15?[BACK,KEY,KEY]:[BACK,KEY]);
            assert.equal(p.read(BACK),before);
            const reloaded=new c.FarmBook(p,T);
            assert.deepEqual(valid(reloaded).ranch,self.ranch);
            assert.deepEqual(parse(p.raw).appliedKeys,parsed.appliedKeys);
            if(!native){
                assert.equal(valid(reloaded).tasks.gems,1);
                const reward=c.farmTasks(valid(reloaded),T).daily[0];
                const paid=p.raw;
                assert.equal(reward.claimed,true);
                assert.match(reloaded.play({type:'claimDaily',slot:0,crop:c.dayOf(T),quote:reward.key},T),/已领取/);
                assert.equal(p.raw,paid);
            }
            console.log((native?'17':v===15?'15':'15→'+v)+'→20',mode,summary(before),'→',summary(p.raw));
            refuses(old,p,'future-schema');refuses(hill,p,'future-schema');
            reloaded.refresh(T+86400000);
            assert.equal(reloaded.issue,undefined);
            assert.equal(p.read(BACK),before);assert.equal(p.writes.filter(k=>k===BACK).length,1);
        }
    }
});
test('backup unavailable, capacity, false ack, thrown and interrupted writes never replace the only good text',async()=>{
    const c=await load(20),original=fixture(await load(15));
    for(const failure of ['read','quota','false','lost','discard','competing','different']){
        const p=memory(original), {read,write}=p;
        let readCount=0;
        const other=serialize({...parse(original),revision:2});
        if(failure==='different')p.data.set(BACK,other);
        p.read=k=>{
            if(k===BACK&&failure==='read'&&readCount++===0)throw Error('device unavailable');
            return read(k);
        };
        p.write=(k,s)=>{
            if(k!==BACK)return write(k,s);
            if(failure==='quota')throw Error('quota');
            if(failure==='false')return false;
            if(failure==='discard')return true;
            write(k,s);
            if(failure==='lost')throw Error('interrupted ack');
            if(failure==='competing')p.raw=serialize({...parse(original),revision:100});
            return true;
        };
        const b=new c.FarmBook(p,T);
        b.play(seed,T);
        if(failure==='competing'){
            assert.equal(b.issue,'save-failed');b.retry();
            assert.equal(b.issue,'conflict');
            assert.equal(parse(p.raw).revision,100);
            assert.equal(p.writes.includes(KEY),false);
            continue;
        }
        assert.equal(b.issue,'backup-failed');assert.equal(p.raw,original);
        assert.equal(p.writes.includes(KEY),false);
        if(failure==='different'){
            b.retry();
            assert.equal(b.issue,'backup-failed');assert.deepEqual(p.writes,[]);
            assert.equal(p.raw,original);assert.equal(p.read(BACK),other);
            continue;
        }
        p.write=write;
        b.retry();assert.ok(valid(b).plots[0]);assert.equal(p.read(BACK),original);
        assert.equal(parse(p.raw).revision,parse(original).revision+1);
        assert.ok(valid(new c.FarmBook(p,T)).plots[0]);
    }
});
test('only confirmed valid checkpoints may replace a known broken primary, and never grant a duplicate reward',async()=>{
    const c=await load(20), old=await load(15), p=memory(fixture(old));
    const prior=new old.FarmBook(p,T);
    prior.play({type:'claimDaily',slot:0,crop:old.dayOf(T)},T);
    assert.equal(valid(prior).tasks.gems,1);
    const original=p.raw,damaged='{"formatVersion":';
    const b=new c.FarmBook(p,T); b.refresh(T);
    assert.equal(p.read(BACK),original);
    assert.equal(b.canRestore,false);assert.equal(b.restoreBackup(),false);
    p.raw=damaged;
    const r=new c.FarmBook(p,T);
    r.retry();r.refresh(T);
    assert.equal(r.issue,'invalid-save');assert.equal(r.canRestore,true);assert.equal(p.raw,damaged);
    const write=p.write;
    p.write=(k,t)=>k===BAD?false:write(k,t);
    assert.equal(r.restoreBackup(),false);assert.equal(p.raw,damaged);
    p.write=(k,t)=>{ write(k,t); if(k===KEY)throw Error('ack lost');return true;};
    assert.equal(r.restoreBackup(),true);assert.equal(r.canRestore,false);
    assert.equal(p.read(BAD),damaged);assert.equal(p.read(BACK),original);
    assert.equal(valid(r).tasks.gems,1);assert.equal(valid(r).houses.small,3);
    p.write=write;
    r.refresh(T);
    const now=valid(r);
    assert.equal(now.tasks.version,2);assert.equal(now.tasks.daily[0].claimed,true);
    const reward=c.farmTasks(now,T).daily[0];
    const saved=p.raw;
    assert.match(r.play({type:'claimDaily',slot:0,crop:c.dayOf(T),quote:reward.key},T),/已领取/);
    assert.equal(r.restoreBackup(),false);assert.equal(p.raw,saved);
    assert.equal(valid(new c.FarmBook(p,T)).tasks.gems,1);
});
test('unknown or foreign snapshots, including future neighbours, never expose a rollback shortcut',async()=>{
    const c=await load(20), old=fixture(await load(15));
    for(const [mutate,code] of [
        [e=>e.schemaVersion=4,'future-schema'],[e=>e.namespace='other.game','namespace-mismatch'],
        [e=>e.formatVersion=3,'invalid-save'],[e=>e.data.homes[2].barn=4,'invalid-save'],
        [e=>e.data.self.tasks.version=5,'invalid-save'],[e=>e.data.self.ranch.version=7,'invalid-save'],
    ]){
        const e=parse(old);mutate(e);const raw=serialize(e),p=memory(raw);p.data.set(BACK,old);
        const b=new c.FarmBook(p,T);
        assert.equal(b.issue,code);assert.equal(b.canRestore,false);assert.equal(b.restoreBackup(),false);
        b.refresh(T);b.retry();assert.equal(p.raw,raw);assert.deepEqual(p.writes,[]);
    }
    for(const k of [KEY,BACK]){
        const p=memory('{');p.data.set(BACK,old);
        const b=new c.FarmBook(p,T);
        assert.equal(b.canRestore,true);
        p.data.set(k,k===KEY?old:'{');
        assert.equal(b.restoreBackup(),false);assert.deepEqual(p.writes,[]);
        const noBackup=new c.FarmBook(p,T);
        assert.equal(noBackup.canRestore,false);
    }
});

test('an existing backup and missing primary cannot become a free new farm, or overwrite a returned primary',async()=>{
    const c=await load(20), old=fixture(await load(15));
    for(const absent of [null,undefined,'']){
        const p=memory(absent);
        p.data.set(BACK,old);
        const b=new c.FarmBook(p,T);
        b.refresh(T);b.play(seed,T);
        assert.equal(b.issue,'read-failed');assert.ok(b.canRestore);
        assert.equal(p.writes.length,0);
        p.raw=old;
        assert.equal(b.restoreBackup(),false);assert.equal(p.writes.length,0);
        p.raw=absent;b.retry();
        assert.equal(b.restoreBackup(),true);
        assert.equal(valid(b).coins,900);
        assert.equal(p.read(BACK),old);
    }
});
}
