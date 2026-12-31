'use strict';
// Real touch dispatcher + recorded compositor frames on isolated, dated schema 3 copies.
const {session,fixture,out}=require('./farm-meadow-run.cjs');
const {hivePoint,key}=require('./test-farm-touch.cjs');
const {record}=require('./test-farm-meadow-touch.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ids=['hen','cow','duck','sheep','angora-rabbit','goat','bee','alpaca'];
const slots=ids.map((_,i)=>i),log=[];
const tier=n=>n>=10?2:n>=3?1:0;
session(async run=>{
 let initial;
 const sample=fixture({ready:slots});
 await run(async function baseline({page}){initial=await page.evaluate(()=>farm().local.data);},sample);
 for(const [count,low] of [[9,false],[2,false],[0,false],[10,false],[9,true]]){
  const save=JSON.parse(sample);save.data=structuredClone(initial);const f=save.data.self;
  save.schemaVersion=3;f.ranch.collected=96;f.ranch.revision=256;
  for(const id of ids)f.tasks.herd[id]={feedAnimal:{count:count+1,paid:0},collectAnimal:{count,paid:0}};
  const name='bond-'+count+(low?'-low':'');
  await run(async function familiar({page,read,drag,hit,hold,button,release}){
   const wait=ms=>page.waitForTimeout(ms),shot=tag=>page.screenshot({path:path.join(out,name+'-'+tag+'.png')});
   const cues=()=>page.evaluate(()=>farm().ranch.scene.listening.map((q,i)=>i===6?farm().hive.cue:q));
   await page.waitForFunction(()=>farm().hive.root.active,null,{timeout:6000});
   if(low)for(const id of ['settings','audio-motion','close-settings']){await wait(370);await hit(id);}
   assert.deepEqual(await read(),f);
   const finish=count===9||count===2?await record(page,name):async()=>{};
   try{
    await wait(420);
    for(const slot of [6,0,1,2,3,4,5,7]){
     const id=ids[slot],before=await read(),first=(await cues())[slot];
     assert.equal(first.left,0);
     const point=slot===6?await hivePoint(page):await button('ranch-bubble-'+slot);
     await hold(point);
     assert.deepEqual(await read(),before);
     if(slot!==6){
      const lock=await page.evaluate(i=>({id:farm().pressed?.id,now:farm().buttons.find(b=>b.id==='ranch-bubble-'+i)}),slot);
      if(lock.id!=='ranch-bubble-'+slot)await shot('miss-'+id);
      assert.equal(lock.id,'ranch-bubble-'+slot,JSON.stringify({point,lock}));
     }
     await release();
     const state=(await cues())[slot],after=await read();
     assert.equal(after.ranch.pens[slot].stock,before.ranch.pens[slot].stock+1,id);
     assert.equal(after.ranch.pens[slot].readyAt,0);assert.equal(after.coins,before.coins);
     assert.equal(after.tasks.herd[id].collectAnimal.count,count+1);
     for(const other of slots)if(other!==slot){
      assert.deepEqual(before.ranch.pens[other],after.ranch.pens[other]);
      assert.deepEqual(before.tasks.herd[ids[other]],after.tasks.herd[ids[other]]);
     }
     assert.equal(state.rank,tier(count+1));assert.ok(state.left>0&&state.left<=.8,JSON.stringify(state));
     assert.equal(state.milestone,tier(count)!==tier(count+1));
     log.push({name,id,state});
     if(slot===6)await drag(point);
     assert.deepEqual(await read(),after,'duplicate or accidental debit');
     await wait(210);
     if(count===9||count===2)await shot(id);
     await wait(1170);
     assert.equal((await cues())[slot].left,0);
     if(slot===6){
      await drag([144,-255]);await page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.ready);
      await wait(low?200:2500);
     }
    }
    await hit('tab0');await wait(505);
    assert.ok((await cues()).every(q=>q.left===0&&!q.milestone));
    const disk=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    assert.deepEqual(disk.data.self,await read());
    fs.writeFileSync(path.join(out,'responses.json'),JSON.stringify(log,null,2));
   }finally{await finish();}
  },JSON.stringify(save),390,844,{top:47,capsule:80,bottom:34});
 }
 assert.equal(log.length,40);
}).catch(e=>{console.error(e);process.exitCode=1;});
