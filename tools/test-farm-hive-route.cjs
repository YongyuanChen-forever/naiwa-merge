'use strict';
const {session,fixture,out}=require('./farm-meadow-run.cjs');
const {hivePoint,key}=require('./test-farm-touch.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const uuid=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/naiwa-orchard/meadow-friends.png.meta'))).uuid;
const file=(name,object)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(object,null,2));
const area={top:47,capsule:80,bottom:34};
let denied=false,failures=0;
async function beforeLoad(page){
 if(!denied)return;
 await page.route('**/*'+uuid+'*.png*',route=>{
  if(denied){failures++;return route.abort('failed');}
  return route.continue();
 });
}
const hub=()=>engine.director.getScene().getChildByName('Canvas').getComponent('NaiwaPreviewBootstrap').maps.current;
const pause=page=>page.evaluate(()=>{
 engine.game.emit(engine.Game.EVENT_HIDE);
 engine.game.emit(engine.Game.EVENT_SHOW);
});
session(async run=>{
 denied=true;
 await run(async function textureFailure({page,read,drag,hit}){
  const before=await read();
  await page.waitForFunction(()=>farm().hive.retry>0,null,{timeout:12000});
  assert.ok(failures>0);
  assert.equal(await page.evaluate(()=>farm().hive.root.active),true);
  denied=false;
  await page.screenshot({path:path.join(out,'fallback.png')});
  await page.waitForFunction(()=>farm().hive.swarm.length===3,null,{timeout:11000});
  assert.deepEqual(await read(),before);
  await page.screenshot({path:path.join(out,'recovered.png')});
  await drag(await hivePoint(page));
  assert.ok(await page.evaluate(()=>!!farm().ranch.offer));
  await hit('ranch-cancel');assert.deepEqual(await read(),before);
 },fixture(),390,844,area);
 let raw;
 await run(async function crossDay({page,read,drag,hold,release,hit}){
  const before=await read(),point=await hivePoint(page);
  await hold(point, [point[0]+20,point[1]+32]);await release();
  assert.ok(!await page.evaluate(()=>farm().blocking));
  assert.deepEqual(await read(),before);
  await hit('lens-reset');await page.waitForTimeout(420);
  await hold(await hivePoint(page));await page.evaluate(()=>advance(86400000));await release();
  assert.equal((await read()).ranch.pens[6].stock,0,'a held press cannot become a purchase or harvest');
  await page.waitForFunction(()=>farm().hive.state===2,null,{timeout:4000});
  const p=await hivePoint(page);
  await drag(p);await drag(p);
  const picked=await read();
  assert.equal(picked.ranch.pens[6].stock,1);assert.equal(picked.ranch.pens[6].readyAt,0);
  assert.equal(picked.ranch.collected,before.ranch.collected+1);
  assert.equal(picked.coins,before.coins);
  await pause(page);
  assert.equal(await page.evaluate(()=>farm().hive.cue.left),0);
  raw=await page.evaluate(k=>localStorage.getItem(k),key);
  assert.deepEqual(JSON.parse(raw).data.self,picked);
 },fixture({feed:60000}),390,844,area);
 await run(async function restart({read,page}){
  await page.evaluate(()=>advance(86400000));
  await page.waitForTimeout(1120);
  const restored=await read();
  assert.deepEqual(restored.ranch,JSON.parse(raw).data.self.ranch);
  assert.equal(restored.tasks.herd.bee.collectAnimal.count,1);
  assert.equal(await page.evaluate(()=>farm().hive.cue.left),0);
 },raw,390,844,area);
 for(const low of [false,true])await run(async function crossings({page,drag,hit,read}){
  const wait=ms=>page.waitForTimeout(ms);
  const before=await read();
  if(low)for(const id of ['settings','audio-motion','close-settings']){await wait(400);await hit(id);}
  await wait(430);
  const enter=async()=>{await drag([144,-255]);};
  const atRanch=()=>page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.ready);
  const home=async()=>{await hit('tab0');await wait(420);await hivePoint(page);};
  if(!low){
   await enter();await wait(380);
   await drag([-147,351]);await wait(380);
   assert.equal(await page.evaluate(hub),'home');
   await drag([0,-324]);await wait(490);await hivePoint(page);
   await enter();await wait(340);await pause(page);await wait(390);await hivePoint(page);
   await enter();await wait(350);await drag([0,-74]);await atRanch();
   await home();
  }
  await page.evaluate(()=>{
   window.steps=[];window.recording=true;
   const sample=()=>{
    const f=farm(),t=f.trail,w=t.walker,s=f.scene.world;
    const field=w.parent===s,k=field?s.scale.x:1;
    steps.push({time:performance.now(),page:f.page,walker:w.activeInHierarchy,bridge:t.walking,
     frog:s.getChildByName('BridgeFrog')?.activeInHierarchy,apiary:f.hive.root.activeInHierarchy,
     x:w.position.x*k+(field?s.position.x:0),y:w.position.y*k+(field?s.position.y:0),size:k*w.scale.x});
    if(recording)requestAnimationFrame(sample);
   };
   requestAnimationFrame(sample);
  });
  await enter();await atRanch();await wait(low?410:2660);
  const positions=await page.evaluate(()=>{recording=false;return steps;});
  file(low?'reduced':'normal',positions);
  const moving=positions.filter(q=>q.walker);
  assert.ok(moving.every(q=>!q.frog&&!q.apiary));
  if(low)assert.equal(moving.length,0);
  else{
   const last=moving.filter(q=>q.page==='land').at(-1),entry=moving.find(q=>q.page==='ranch');
   assert.ok(last&&entry);
   const distance=Math.hypot(last.x-entry.x,last.y-entry.y);
   file('handoff',{last,entry,distance});
   assert.ok(distance<26&&Math.abs(entry.size-last.size)<.04);
   assert.ok(moving.some(q=>q.page==='ranch'&&q.y>=125&&q.x===0));
  }
  await home();await hit('sign-yard');await wait(450);
  assert.equal(await page.evaluate(()=>farm().hive.root.active),false);
  await hit('yard-back');await wait(400);
  await hit('tab2');await wait(400);await hit('stock-products');await wait(410);await hit('stock-barn');
  await atRanch();assert.equal(await page.evaluate(()=>farm().trail.walker.activeInHierarchy),false);
  assert.deepEqual((await read()).ranch,before.ranch);
 },fixture(),390,844,area);
},beforeLoad).catch(e=>{console.error(e);process.exitCode=1;});
