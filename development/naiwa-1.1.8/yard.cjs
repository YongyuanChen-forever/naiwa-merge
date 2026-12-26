'use strict';
// node yard.cjs <1.1.8 Cocos Web build>. Only disposable Chromium contexts receive fixtures.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const old=require('../naiwa-1.1.5/FarmCore.ts');
const build=fs.realpathSync(process.argv[2]);
process.env.CAPTURE='yard-'+path.basename(build);
const out=path.resolve(process.env.NAIWA_UX_WORK||path.resolve(__dirname,'../..'),'artifacts/naiwa-1.1.8',process.env.CAPTURE);
const {open,menu}=require('./qa.cjs');
const report={build:path.basename(build),source:'Headless Chromium, Cocos Web, CDP touch, unmodified clock.',
  fixtures:'Blank first launch plus isolated 1.1.5 level 5, picnic 3/3 inventory fixtures. No phone, WeChat or cloud data.',rows:[]};
const daily=[35,302],mealsTab=[-82,230],yardTab=[82,230],quick=[103,72],prep=[103,-112];
const submit=[0,-226],apply=[0,-231],home=[-146,-337],warehouse=[0,-337];
const slot=i=>[(i-1)*109,-44],style=i=>[(i-1)*109,-121];
const prices=[[0,28,56],[0,38,76],[0,48,96]];

function legacy(){
  const now=Date.now(),self=old.makeFarm(now);
  Object.assign(self,{orders:2,picnic:3,level:5,coins:500,stock:[15,15,15,15,15,15],picked:24});
  delete self.ticket;self.ticket=old.order(self);assert(old.validOrders(self));
  const homes=[0,1,2].map(i=>({...old.makeFarm(now),level:i+3}));
  return JSON.stringify({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion:1,revision:25,appliedKeys:[],
    data:{self,homes,season:now,visit:now}});
}
const read=g=>g.page.evaluate(()=>{
  const f=qa.game.maps.farm;
  return {me:f.me,menu:f.menuState,yard:f.yardState,page:f.page,seed:f.seed,guide:f.guide,issue:f.local.issue};
});
const openPage=async(g,point,name)=>{
  await g.tap(point);
  const s=await read(g);assert.equal(s.page,name);assert(!s.issue);return s;
};
const unchanged=async(g,me)=>assert.deepEqual((await read(g)).me,me);
async function enter(g){
  await g.load();await g.tap(menu.farm);
  await g.wait(()=>qa.game.maps.farm.scene.ready);
  await g.frames(3);
  const s=await read(g);assert.equal(s.page,'land');assert(!s.issue);
  return s;
}
async function blank(g){
  const first=await enter(g),classic=await g.read('raw');
  assert.deepEqual(first.yard.owned,[0,0,0]);
  await g.picture('new-farm');
  const board=await openPage(g,daily,'meals');
  assert.equal(board.menu.pick,-1);assert.equal(board.menu.choices.length,2);
  await g.picture('new-menu');
  await openPage(g,yardTab,'yard');await g.tap(slot(2));await g.tap(style(1));
  await g.picture('locked');await g.tap(apply);await g.tap(apply);
  await unchanged(g,first.me);
  await openPage(g,mealsTab,'meals');
  await g.hold([quick]);await g.release(true);await unchanged(g,first.me);
  await g.tap(quick);
  const accepted=await read(g);
  assert.equal(accepted.menu.pick,0);assert.equal(accepted.menu.done,false);
  assert.equal(accepted.me.coins,first.me.coins);assert.deepEqual(accepted.me.stock,first.me.stock);
  await g.picture('quick-short');
  const guided=await openPage(g,submit,'land');
  assert(guided.guide);assert.equal(guided.seed,accepted.menu.choices[0].needs[0].i);
  assert.deepEqual(guided.me,accepted.me,'Go plant must not spend inventory or sow');
  await g.picture('seed-guide');
  assert.equal(await g.read('raw'),classic,'New order modified classic save');
  await g.background();
  assert.deepEqual((await enter(g)).me,accepted.me);
}
async function decorate(g,row){
  const first=await enter(g);
  assert.equal(first.me.level,5);assert.equal(first.me.picnic,3);assert.equal(first.me.coins,500);
  assert.deepEqual(first.yard.owned,[1,1,1]);assert.deepEqual(first.yard.styles,[0,0,0]);
  const board=await openPage(g,daily,'meals');
  assert(!board.menu.blocked&&!board.menu.done);assert.equal(board.menu.pick,-1);
  row.recipe=board.menu.choices[1];await g.picture('menu');
  await g.tap(prep);
  const accepted=await read(g);
  assert.equal(accepted.menu.pick,1);assert.deepEqual(accepted.me.stock,first.me.stock);
  assert.equal(accepted.me.coins,500);
  await g.tap(quick);await unchanged(g,accepted.me);
  await g.background();
  const saved=await enter(g);
  assert.deepEqual(saved.me,accepted.me);assert.deepEqual(saved.menu,accepted.menu);
  const classic=await g.read('raw');
  await openPage(g,warehouse,'stock');await g.tap([-82,-232]);
  const kept=old.reservedStock(first.me);
  for(const {i,qty} of row.recipe.needs)kept[i]+=qty;
  assert.deepEqual((await read(g)).me.stock,kept,'Expected both the daily and regular reserves');
  await g.picture('reserved');await g.tap(home);
  const before=await openPage(g,daily,'meals');
  await g.picture('accepted');await g.hold([submit]);await g.release(true);
  await unchanged(g,before.me);
  const done=await openPage(g,submit,'meals');
  assert(done.menu.done);assert.equal(done.yard.made,1);
  assert.deepEqual(done.me.stock,old.reservedStock(first.me));
  assert.equal(done.me.coins,before.me.coins+row.recipe.price);
  assert.equal(done.me.xp,before.me.xp+row.recipe.xp);
  assert.deepEqual(done.me.ticket,first.me.ticket);
  await g.picture('served');await g.tap(submit);await unchanged(g,done.me);
  await g.tap(home);await openPage(g,daily,'meals');await openPage(g,yardTab,'yard');
  await g.picture('original');
  // A pending purchase and its preview must both be forgotten when leaving this page.
  await g.tap(slot(0));await g.tap(style(2));await g.tap(apply);
  await unchanged(g,done.me);await g.picture('confirm');
  await openPage(g,mealsTab,'meals');await openPage(g,yardTab,'yard');
  await g.tap(apply);await g.tap(apply);await unchanged(g,done.me);

  let balance=done.me.coins;
  const equipped=[0,0,0],owned=[1,1,1];
  for(const variant of (row.width===390?[1,2]:[2])){
    for(let i=0;i<3;i++){
      const base=(await read(g)).me;
      await g.tap(slot(i));await g.tap(style(variant));await unchanged(g,base);
      await g.tap(apply);await unchanged(g,base);
      await g.tap(apply);const after=await read(g);
      balance-=prices[i][variant];equipped[i]=variant;owned[i]|=1<<variant;
      assert.equal(after.me.coins,balance);assert.deepEqual(after.yard.styles,equipped);
      assert.deepEqual(after.yard.owned,owned);
      await g.tap(apply);await unchanged(g,after.me);
    }
    await g.picture('theme-'+variant);
  }
  await g.tap(slot(0));await g.tap(style(0));await g.tap(apply);
  assert.deepEqual((await read(g)).yard.styles,[0,2,2]);
  await g.tap(style(2));await g.tap(apply);
  const final=await read(g);
  assert.equal(final.me.coins,balance);assert.deepEqual(final.yard.styles,[2,2,2]);
  assert.equal(await g.read('raw'),classic,'Daily orders or purchases changed classic progress');
  const restored=await enter(g);
  assert.deepEqual(restored.me,final.me);assert.deepEqual(restored.yard,final.yard);assert(restored.menu.done);
  row.equipped=restored.yard;row.amountSpent=done.me.coins-balance;
  await g.picture('decorated');await g.drag([[-100,45],[-100,210]]);await g.frames(5);
  await g.picture('riverside');
  await openPage(g,daily,'meals');await openPage(g,yardTab,'yard');await g.frames(3);
  await g.picture('restored-yard');await openPage(g,[145,351],'land');
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const {chromium,executablePath}=findBrowser();
  const b=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
  report.browser=b.version();const {url,server}=await serve(build);
  try{
    for(const [width,height] of [[390,844],[320,568],[430,932]]){
      for(const test of (width===390?[blank,decorate]:[decorate])){
        const row={width,height,kind:test.name,pictures:{},errors:[]};report.rows.push(row);
        const g=await open(b,url,row,null,test===blank?null:legacy());
        try{
          await test(g,row);assert.deepEqual(row.errors,[]);row.passed=true;
          console.log(width,row.kind,'PASS');
        }catch(e){
          await g.picture('failure').catch(()=>{});
          row.message=String(e.stack||e).slice(0,1200);row.failure=await read(g).catch(()=>null);
          console.log(row.failure);throw e;
        }finally{await g.close();}
      }
    }
    report.passed=true;
  }finally{
    fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2)+'\n');
    await b.close();server.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
