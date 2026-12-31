'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { registerHooks } = require('node:module');
const root = path.resolve(__dirname,'../../assets/scripts/physics-v2');
const labURL = pathToFileURL(path.join(root,'FarmLab.ts')).href;
registerHooks({
    resolve(id,ctx,next){
        if(id==='farm-lab')return {shortCircuit:true,url:labURL};
        if(/^\.\/Farm\w+$/.test(id))return {shortCircuit:true,url:new URL(id+'.ts',ctx.parentURL).href};
        return next(id,ctx);
    },
    load(url,ctx,next){
        if(url===labURL)return {shortCircuit:true,format:'module-typescript',source:fs.readFileSync(path.join(__dirname,'FarmLab.ts.in'),'utf8')};
        return next(url,ctx);
    },
});
const { FarmLab, presets } = require('farm-lab');
const { FarmBook, validFarm } = require(path.join(root,'FarmBook.ts'));
const { CROPS, LIVESTOCK, dayOf, farmTasks, ranchOpen, husbandry, upgradeAction, grassState } = require(path.join(root,'FarmCore.ts'));
const farm='naiwa.garden.local:save';
function fixture(){
    const protectedKeys=[farm,'naiwa.classic:save','naiwa.garden.local:before-118','naiwa.garden.local:damaged-118',
        'naiwa.lab.117:active','naiwa.lab.117:backup',
        'naiwa.garden.local:before-119','naiwa.garden.local:damaged-119','naiwa.lab.118:active','naiwa.lab.118:backup',
        'naiwa.garden.local:before-120','naiwa.garden.local:damaged-120','naiwa.lab.119:active','naiwa.lab.119:backup','naiwa.lab.120:active','naiwa.lab.120:backup',
        'naiwa.lab.121:active','naiwa.lab.121:backup'];
    const database=new Map(protectedKeys.map((k,i)=>[k,'private fixture '+i]));
    const touched=[];
    let wall=12345;
    const backing={
        read(k){touched.push(k);if(this.readError)throw Error('disk');return database.get(k)??null;},
        write(k,v){touched.push(k);if(this.reject)return false;database.set(k,v);return true;},
    };
    const start=()=>new FarmLab(backing,()=>wall);
    return {lab:start(),database,backing,start,tick:ms=>wall+=ms,check(){
        assert.ok(touched.length&&touched.every(k=>k.startsWith('naiwa.lab.123:')));
        protectedKeys.forEach((k,i)=>assert.equal(database.get(k),'private fixture '+i));
    }};
}
test('startup, play, edit, backup, reboot, advance day, restore and reset stay in test storage',()=>{
    const {lab,check,start,tick}=fixture();
    const b=lab.open();
    b.refresh(lab.now());
    lab.storage.write('naiwa.classic:save','test');
    assert.equal(lab.storage.read('naiwa.classic:save'),'test');
    lab.preset('草莓 2/3');
    const h=lab.open(),f=h.data.self;
    assert.equal(farmTasks(f,lab.now()).main.count,2);
    assert.equal(ranchOpen(f),false);
    h.play({type:'harvest',slot:2},lab.now());
    assert.equal(ranchOpen(h.data.self),true);
    assert.equal(h.data.self.tasks.id,8);
    lab.saveBackup();
    const saved=lab.now();
    lab.edit(f=>f.coins=777);
    assert.equal(start().open().data.self.coins,777);
    lab.advance('次日');
    tick(123);
    const second=start(),next=second.open();
    next.refresh(second.now());
    assert.equal(next.data.self.tasks.day,dayOf(saved)+1);
    second.restore();
    assert.equal(second.now(),saved);
    assert.deepEqual(second.open().data,h.data);
    second.reset();
    assert.equal(start().open().data.self.level,1);
    check();
});
test('all normal presets load through FarmBook for '+CROPS.length+'/'+LIVESTOCK.length,()=> {
    const {lab,check}=fixture();
    for(const name of presets.slice(0,-2)){
        lab.preset(name);
        const b=lab.open();
        b.refresh(lab.now());
        assert.equal(b.issue,undefined,name);
        const f=b.data.self;
        assert.ok(validFarm(f));
        if(name==='新品刚解锁'||name==='旧四只在产'){
            assert.equal(f.level,name==='旧四只在产'?7:15);
            assert.equal(husbandry(f).level,name==='旧四只在产'?5:8);
            assert.ok(f.coins>=1000);
            assert.equal(f.ranch.pens.length,4);
            assert.ok(f.ranch.pens.every(p=>p.owned&&p.readyAt>lab.now()));
            assert.ok(f.stock.slice(6).concat(f.seeds.slice(6)).every(v=>v===0));
            lab.advance('产出');
            assert.ok(f.ranch.pens.every(p=>p.readyAt<=lab.now()));
            assert.deepEqual([f.houses.small,f.houses.large],name==='旧四只在产'?[3,3]:[2,2]);
        }else if(name==='旧山羊在产'){
            assert.deepEqual([f.houses.small,f.houses.large],[3,3]);
            assert.ok(f.ranch.pens[LIVESTOCK.find(a=>a.id==='goat').slot].readyAt>lab.now());
        }else if(name==='三位到齐'){
            assert.deepEqual([f.picnic,f.yard.pick,f.yard.owned],[3,-1,[1,1,1]]);
            assert.equal(b.data.tea,undefined);
        }else if(name==='全解锁'||name==='全动物'||name==='缺粮零金币'){
            assert.deepEqual([f.houses.small,f.houses.large],[4,4]);
            assert.equal(grassState(f,lab.now()).count,name==='缺粮零金币'?0:6);
            assert.equal(f.ranch.pens.length,LIVESTOCK.length);
            assert.ok(f.ranch.pens.every(p=>p.owned));
        }
    }
    check();
});
test('failed load or save never opens a real key and recovery can replace a broken test record',()=>{
    const {lab,check,backing,database,start}=fixture();
    lab.preset('牧场刚开');lab.saveBackup();
    for(const [name,code] of [['损坏档','invalid-save'],['未知版本','future-schema']]){
        lab.preset(name);
        const old=new Map(database),b=start().open();
        assert.equal(b.issue,code);
        b.refresh(lab.now());b.retry();
        assert.throws(()=>lab.saveBackup());
        assert.deepEqual(database,old);
        lab.restore();
        assert.ok(ranchOpen(lab.open().data.self));
    }
    backing.readError=true;
    assert.equal(start().open().issue,'read-failed');
    backing.readError=false;
    backing.reject=true;
    const b=start().open(),old=new Map(database);
    b.play({type:'daily'},lab.now());
    assert.equal(b.issue,'save-failed');
    assert.throws(()=>lab.reset(),/save-failed/);
    assert.deepEqual(database,old);
    backing.reject=false;b.retry();
    assert.equal(b.issue,undefined);
    database.set('naiwa.lab.123:active','{bad clock');
    assert.equal(start().open().issue,'read-failed');
    lab.restore();
    assert.equal(start().open().issue,undefined);
    check();
});
test('real adapter with synthetic production errors does not overwrite unsupported saves',()=>{
    const {lab}=fixture();
    for(const [name,code] of [['损坏档','invalid-save'],['未知版本','future-schema']]){
        lab.preset(name);
        const b=new FarmBook({read:()=>lab.storage.read(farm),write:()=>assert.fail('unexpected write')},lab.now());
        assert.equal(b.issue,code);
        b.refresh(lab.now());b.retry();b.play({type:'daily'},lab.now());
        assert.equal(b.issue,code);
    }
});
test('controlled stage replaces the startup adapter and only the farm simulation clock',()=>{
    const {sources}=require('./stage.cjs');
    const generated=sources();
    const from=file=>generated.get('assets/scripts/'+file);
    const storage=from('platform/CocosStorage.ts');
    assert.match(storage,/createCocosStorage\(\): StoragePort \{ return farmLab\.storage;/);
    assert.match(from('physics-v2/MapHub.ts'),/this.lab=new FarmLabPanel/);
    assert.match(from('physics-v2/NaiwaPreviewBootstrap.ts'),/farmLab.shareDetails/);
    assert.match(from('physics-v2/FarmTabletLab.ts'),/TabletHitAreas/);
    assert.match(from('physics-v2/FarmGame.ts'),/private local=farmLab.open\(\)/);
    assert.doesNotMatch(from('physics-v2/FarmGame.ts'),/refresh\(Date.now|new FarmBook|this.net.now\(\):Date.now/);
    assert.ok(!fs.existsSync(path.join(root,'FarmLab.ts')));
    assert.doesNotMatch(fs.readFileSync(path.join(root,'MapHub.ts'),'utf8'),/FarmLabPanel/);
    const child=require('node:child_process').spawnSync(process.execPath,[path.join(__dirname,'stage.cjs')]);
    assert.equal(child.status,2);
    assert.equal(child.stdout.length,0);
});
test('all editor mutations are validated, levels respect existing ownership and tasks',()=>{
    const {lab,check}=fixture();
    lab.preset('牧场刚开');
    lab.adjust('畜牧',1);
    assert.equal(husbandry(lab.open().data.self).level,2);
    lab.preset('新品刚解锁');
    for(const [k,n] of [['金币',100],['钻石',1],['种植',1],['畜牧',1],['种子',3],['饲料',5]])lab.adjust(k,n);
    const f=lab.open().data.self;
    assert.deepEqual([f.coins,f.tasks.gems,f.level,husbandry(f).level,f.seeds[0],f.stock[0]],[3100,1,16,9,9,30]);
    const upgrade=lab.open();
    const last=LIVESTOCK.length-1;
    assert.throws(()=>lab.animal(last,'待喂'),/先扩建/);
    for(let i=2;i<=3;i++)upgrade.play(upgradeAction(upgrade.data.self,'large'),lab.now());
    assert.deepEqual([upgrade.data.self.houses.small,upgrade.data.self.houses.large,upgrade.data.self.coins],[2,4,3100-140-250]);
    lab.animal(last,'未养');
    assert.ok(!lab.open().data.self.ranch.pens[last]?.owned);
    lab.animal(last,'待喂');
    assert.equal(lab.open().data.self.ranch.pens[last].readyAt,0);
    lab.animal(last,'在产');
    assert.ok(lab.open().data.self.ranch.pens[last].readyAt>lab.now());
    lab.animal(last,'可收');
    assert.equal(lab.open().data.self.ranch.pens[last].readyAt,lab.now());
    const old=lab.storage.read(farm);
    assert.throws(()=>lab.adjust('畜牧',-5),/与已有进度冲突/);
    assert.equal(old,lab.storage.read(farm));
    check();
});
test('clock jumps do not harvest, change inventory or pay rewards and survive restart',()=>{
    const {lab,start,check}=fixture();
    lab.preset('旧四只在产');
    const i=CROPS.find(c=>c.id==='wheat')?.slot??0;
    lab.adjust('种子',1,i);
    const book=lab.open();
    book.play({type:'plant',slot:0,crop:i},lab.now());
    const after=book.data.self;
    assert.equal(after.plots[0].crop,i);
    lab.advance('成熟');
    assert.equal(start().now(),after.plots[0].end);
    assert.deepEqual(start().open().data.self,after);
    lab.advance('午夜前');
    assert.equal((lab.now()+28800000)%86400000,86400000-30000);
    assert.deepEqual(start().open().data.self,after);
    check();
});

test('migration checkpoint and quarantine follow the active test farm without crossing presets',()=>{
    const {lab,check,start}=fixture(),before='naiwa.garden.local:before-120',damaged='naiwa.garden.local:damaged-120';
    lab.preset('旧山羊在产');
    const original=lab.storage.read(farm);
    assert.equal(lab.storage.read(before),null);
    const book=lab.open();
    assert.equal(book.data.self.houses.large,3);
    assert.equal(lab.storage.read(before),null);
    book.play({type:'buy',crop:0,qty:1,cost:CROPS[0].cost},lab.now());
    assert.equal(book.issue,undefined);
    assert.equal(lab.storage.read(before),original);
    const old='naiwa.garden.local:before-118',brokenOld='naiwa.garden.local:damaged-118';
    lab.storage.write(old,'old checkpoint');
    lab.storage.write(brokenOld,'old damaged');
    lab.saveBackup();
    lab.preset('损坏档');
    assert.equal(lab.storage.read(old),null);
    assert.equal(lab.storage.read(brokenOld),null);
    assert.equal(lab.storage.read(before),null);
    assert.ok(!lab.open().canRestore);
    lab.restore();
    assert.equal(lab.storage.read(before),original);
    lab.storage.write(farm,'{bad');
    const broken=start().open();
    assert.equal(broken.issue,'invalid-save');
    assert.ok(broken.canRestore&&broken.restoreBackup());
    assert.equal(lab.storage.read(damaged),'{bad');
    assert.equal(lab.storage.read(before),original);
    assert.equal(lab.storage.read(old),'old checkpoint');
    assert.equal(lab.storage.read(brokenOld),'old damaged');
    lab.reset();
    assert.equal(lab.storage.read(damaged),null);
    assert.equal(lab.storage.read(before),null);
    check();
});
test('final seed, feed and animal slots remain available after edits and session restart',()=>{
    const {lab,check,start}=fixture();
    lab.preset('全解锁');
    const crop=CROPS.length-1,pen=LIVESTOCK.length-1;
    lab.adjust('种子',3,crop);
    lab.adjust('饲料',5,crop);
    lab.animal(pen,'在产');
    const f=start().open().data.self;
    assert.deepEqual([f.seeds[crop],f.stock[crop]],[21,30]);
    assert.ok(f.ranch.pens[pen].readyAt>lab.now());
    check();
});
