'use strict';
// Isolated Cocos Web regression with only the browser Date.now advanced. Never sets OS time.
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
process.env.CAPTURE='days116';
const {open,menu}=require('./qa.cjs');
const old=require('../naiwa-1.1.5/FarmCore.ts');
const out=path.resolve(__dirname,require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'artifacts/naiwa-1.1.8/days116'));
fs.mkdirSync(out,{recursive:true});
const origin=Date.UTC(2026,11,26,15,59,59,850);
const self=old.makeFarm(origin);self.level=5;self.stock.fill(28);self.picked=44;
const homes=[0,1,2].map(i=>({...old.makeFarm(origin),level:i+3}));
const checkpoint=JSON.stringify({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion:1,revision:23,appliedKeys:[],
   data:{self,homes,season:origin,visit:origin}});
const row={source:'Isolated Chromium, legacy stock fixture with simulated clock only inside browser',width:390,height:844,errors:[],pictures:{},dishes:[]};
(async()=>{
 const {chromium,executablePath}=findBrowser(),browser=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
 const {server,url}=await serve(fs.realpathSync(process.argv[2]));
 try{
   const g=await open(browser,url,row,null,checkpoint);
   await g.page.addInitScript(now=>{window.testTime=now;Date.now=()=>window.testTime;},origin);
   const read=()=>g.page.evaluate(()=>{const f=qa.game.maps.farm;return {self:f.me,menu:f.menuState,yard:f.yardState,notice:f.notice,page:f.page,issue:f.local.issue};});
   const clock=async t=>{await g.page.evaluate(now=>{window.testTime=now;},t);await g.frames(3);};
   await g.load();await g.tap(menu.farm);await g.wait(()=>qa.game.maps.farm.scene.ready);
   await g.tap([35,302]);await g.tap([103,72]);assert.equal((await read()).menu.pick,0);
   await g.tap([0,-337]);const before=await read();assert.equal(before.page,'stock');
   await g.hold([[-82,-232]]);await clock(origin+200);await g.release();
   const after=await read();assert.match(after.notice,/换日/);assert.deepEqual(after.self.stock,before.self.stock);
   assert.equal(after.self.coins,before.self.coins);await g.picture('midnight');
   row.noStaleDebit=true;
   for(let d=0;d<3;d++){
      await clock(origin+6000+d*86400000);await g.tap([35,302]);
      const fresh=await read();assert(!fresh.issue);assert.equal(fresh.menu.pick,-1);
      const meal=fresh.menu.choices[1];row.dishes.push(meal.name);
      await g.tap([103,-112]);const selected=await read();assert.equal(selected.menu.pick,1);
      await g.picture('meal-'+meal.id);await g.tap([0,-226]);
      const done=await read();assert(done.menu.done);assert.equal(done.yard.made,d+1);
      assert.equal(done.yard.owned.filter(Boolean).length,d+1);
      for(const n of meal.needs)assert.equal(done.self.stock[n.i],selected.self.stock[n.i]-n.qty);
      await g.tap([0,-226]);await g.picture('table-'+meal.id);await g.tap([145,351]);
   }
   assert.equal(new Set(row.dishes).size,3);assert.deepEqual(row.errors,[]);row.passed=true;
   console.log('Midnight release and three daily specialties PASS',row.dishes);
 }finally{fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(row,null,2));await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
