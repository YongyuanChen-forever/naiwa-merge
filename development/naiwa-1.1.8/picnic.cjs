'use strict';
// node picnic.cjs <1.1.8 web-mobile build>
// Real CDP touch dispatch. Test-only 1.1.4 inventory fixtures are confined to fresh browser contexts.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const old=require('../naiwa-1.1.4/FarmCore.ts');
const build=fs.realpathSync(process.argv[2]);
process.env.CAPTURE='picnic-'+path.basename(build);
const out=path.resolve(process.env.NAIWA_UX_WORK||path.resolve(__dirname,'../..'),'artifacts/naiwa-1.1.8',process.env.CAPTURE);
const {open,menu,farmPlots}=require('./qa.cjs');
const report={
  build:path.basename(build),source:'Headless Chromium, Cocos Web, CDP touch. No system input; no WeChat accounts.',
  fixtures:'No clock changes. Blank save for first entry. 1.1.4 schema fixtures with test inventory for the delivery sequence and the level-up regression. No fixture data is included in the game.',
  rows:[]
};
const basket=[-44,119],action=[0,-235],home=[-146,-337],warehouse=[0,-337],diary=[146,-337],reset=[152,-150];
function fixture(kind){
  const now=Date.now(),self=old.makeFarm(now),homes=[0,1,2].map(i=>({...old.makeFarm(now),level:i+3}));
  self.level=2;
  if(kind==='upgrade'){
    self.orders=3;self.xp=35;self.plots[0]=old.cropAt(self,1,now,0);
    self.stock=[6,0,0,0,0,0];
  }else{
    self.stock=[8,6,10,0,0,0];self.picked=6;
  }
  return JSON.stringify({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion:1,revision:8,appliedKeys:[],
      data:{self,homes,season:now,visit:now}});
}
async function enter(g){
  await g.load();await g.tap(menu.farm);
  await g.wait(()=>qa.game.maps.farm.scene.ready===true);
  await g.frames(2);
  assert(!await g.page.evaluate(()=>qa.game.maps.farm.local.issue),'Failed to load farm checkpoint');
}
const me=g=>g.page.evaluate(()=>qa.game.maps.farm.me);
const panel=g=>g.page.evaluate(()=>qa.game.maps.farm.page);
const lens=g=>g.page.evaluate(()=>{
  const w=qa.game.maps.farm.scene.world;
  return {x:w.position.x,y:w.position.y,scale:w.scale.x};
});
async function startTour(g,tag){
  assert(await g.page.evaluate(()=>!!qa.game.maps.farm.touring),'Delivery/replay did not start camera');
  await g.wait(()=>qa.game.maps.farm.touring&&qa.game.maps.farm.tourTime>1.1&&qa.game.maps.farm.scene.world.position.y>80);
  await g.frames(4);
  await g.picture(tag);
}
async function finishTour(g,target,previous,interrupt=false){
  if(interrupt){
    await g.tap(farmPlots[0]);
    assert(!await g.page.evaluate(()=>qa.game.maps.farm.touring),'A touch did not interrupt the camera');
  }else await g.wait(()=>!qa.game.maps.farm.touring);
  assert.equal(await panel(g),target,'Camera returned to wrong panel');
  assert.deepEqual(await lens(g),previous,'Camera did not restore the original scene transform');
}
async function onboarding(g){
  await enter(g);
  const before=await me(g);
  await g.tap([-73,-337]);await g.tap([114,99]); // select tomato, so guided selection is observable
  assert.equal(await g.page.evaluate(()=>qa.game.maps.farm.seed),1);
  await g.tap(basket);assert.equal(await panel(g),'picnic');
  await g.picture('missing');
  await g.hold([action]);await g.release(true);
  assert.equal(await panel(g),'picnic');assert.deepEqual(await me(g),before);
  await g.tap(action);
  assert.equal(await panel(g),'land');
  assert.equal(await g.page.evaluate(()=>qa.game.maps.farm.seed),0);
  assert.deepEqual(await me(g),before,'Go plant spent inventory, sent an order or planted automatically');
  await g.picture('choose-field');
  await g.tap(farmPlots[0]);assert.equal((await me(g)).plots[0].crop,0);
  await g.tap([73,-337]);await g.tap([102,96]);
  const atNeighbor=await me(g);
  assert(await g.page.evaluate(()=>!!qa.game.maps.farm.guest));
  await g.tap(basket);
  assert.equal(await panel(g),'land','Basket was available in neighbor mode');
  assert(await g.page.evaluate(()=>!!qa.game.maps.farm.guest));
  assert.deepEqual(await me(g),atNeighbor);
  await g.tap([0,-338]);
  await g.drag([[-100,55],[-100,225]]);
  assert((await lens(g)).y>145);await g.picture('river');
  await g.tap(reset);assert.equal((await lens(g)).y,0);
  assert.deepEqual(await me(g),atNeighbor);
}
async function levelUp(g){
  await enter(g);
  const prev=await me(g),expected={id:3,...old.order(prev)};
  assert.deepEqual(expected,{id:3,i:0,qty:3,price:17});
  await g.tap(farmPlots[0]);
  // Tomato on slot 0 has a pest, therefore there are three actions and water is leftmost.
  await g.tap([-111,-254]);
  const after=await me(g);
  assert.equal(after.level,3);assert.equal(after.orders,3);
  assert.equal(old.order(after).i,3,'Fixture must exercise old crop retargeting');
  assert.deepEqual(after.ticket,expected,'Level-up changed an accepted carrot order');
  assert.equal(after.picnic??0,0,'Existing regular orders unexpectedly unlocked the picnic');
  await enter(g);assert.deepEqual(await me(g),after);
  await g.tap(warehouse);await g.picture('pinned-order');
  await g.tap([104,155]);const done=await me(g);
  assert.equal(done.stock[0],3);assert.equal(done.orders,4);assert.equal(done.picnic??0,0);
  assert.equal(done.coins,after.coins+17);assert.equal(done.xp,after.xp+6);
}
async function deliveries(g,row){
  await enter(g);
  const original=await me(g),classic=await g.read('raw'),initialView=await lens(g);
  assert.equal(original.orders,0);assert.equal(original.picnic??0,0);
  const stages=[
    {stock:[5,6,10,0,0,0],coins:57,xp:6,orders:1},
    {stock:[5,2,10,0,0,0],coins:94,xp:12,orders:2},
    {stock:[0,0,5,0,0,0],coins:179,xp:24,orders:2}
  ];
  row.stages=[];
  for(let i=0;i<3;i++){
    if(i===2){
      await g.tap(warehouse);await g.tap([-82,-232]);
      const kept=await me(g);
      // A separate 5 corn order plus the picnic's 3 carrots and 3 corn must be protected.
      assert.deepEqual(kept.stock,[3,0,8,0,0,0]);assert.equal(kept.coins,94+2*2+2*4+2*7);
      await g.picture('extras');await g.tap([-82,-232]);assert.deepEqual(await me(g),kept);
      await g.tap([114,74]);assert.deepEqual(await me(g),kept,'Reserved ingredient sold without confirmation');
      await g.tap(home);
    }
    await g.tap(basket);assert.equal(await panel(g),'picnic');
    await g.picture('task-'+(i+1));
    const before=await me(g);
    await g.hold([action]);await g.release(true);assert.deepEqual(await me(g),before);
    await g.tap(action);
    const f=await me(g),actual={stock:f.stock,coins:f.coins,xp:f.xp,orders:f.orders};
    assert.equal(f.picnic,i+1);assert.deepEqual(actual,stages[i]);
    row.stages.push({...actual,picnic:f.picnic});
    await startTour(g,'tour-'+(i+1));
    await finishTour(g,'land',initialView,i===0);
    assert.deepEqual(await me(g),f,'Camera or skip gesture affected game state');
    if(i===0){await g.background();await enter(g);assert.deepEqual(await me(g),f);}
  }
  const completed=await me(g);
  assert.equal(await g.read('raw'),classic,'The picnic changed classic progress');
  await enter(g);assert.deepEqual(await me(g),completed);
  const afterReload=await g.read('raw');
  await g.picture('finished-garden');
  await g.drag([[-100,55],[-100,225]]);await g.frames(4);await g.picture('riverside');
  await g.tap([-54,0]);assert.equal(await panel(g),'picnic');
  await g.tap(home);
  await g.tap(diary);await g.picture('diary');await g.tap([0,78]);
  assert.equal(await panel(g),'picnic');await g.picture('photo');
  await g.tap(action);await startTour(g,'replay');await finishTour(g,'picnic',initialView);
  assert.deepEqual(await me(g),completed,'Photo replay changed farm rewards');
  assert.equal(await g.read('raw'),afterReload,'Photo replay changed classic progress');
  await enter(g);assert.deepEqual(await me(g),completed);
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const {chromium,executablePath}=findBrowser(),b=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
  report.browser=b.version();const {url,server}=await serve(build);
  try{
    for(const [width,height] of [[390,844],[320,568],[430,932]]){
      const cases=[['legacy-stock',deliveries]];
      if(width===390)cases.unshift(['blank',onboarding],['upgrade',levelUp]);
      for(const [kind,exercise] of cases){
        const row={width,height,kind,pictures:{},errors:[]};report.rows.push(row);
        const g=await open(b,url,row,null,kind==='blank'?null:fixture(kind));
        try{
          await exercise(g,row);assert.deepEqual(row.errors,[]);row.passed=true;
          console.log(width,kind,'PASS');
        }catch(e){
          await g.picture('failure').catch(()=>{});
          row.failure=await g.page.evaluate(()=>{const f=window.qa?.game.maps.farm;return f&&{
             page:f.page,tour:f.touring,notice:f.notice,seed:f.seed,slot:f.slot,me:f.me};}).catch(()=>null);
          row.message=String(e.stack||e).slice(0,1200);console.log(row.failure);throw e;
        }finally{await g.close();}
      }
    }
    report.passed=true;
  }finally{
    fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2)+'\n');
    await b.close();server.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
