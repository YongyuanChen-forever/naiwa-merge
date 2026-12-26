'use strict';
// Run a real-time 1.1.5 -> 1.1.8 upgrade using only a session created by this test.
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
process.env.CAPTURE='journey116';
const {open,menu,farmPlots}=require('./qa.cjs');
const dir=path.resolve(__dirname,require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'artifacts/naiwa-1.1.8/journey116'));
fs.mkdirSync(dir,{recursive:true});
const report={source:'Cocos Web, headless Chromium, CDP touch. Original 1.1.5 browser save. No time or inventory edits.',runs:[]};
const read=g=>g.page.evaluate(()=>{
  const f=qa.game.maps.farm;
  return {self:f.me,menu:f.menuState,yard:f.yardState,issue:f.local.issue,page:f.page};
});
async function enter(g){
  await g.load();await g.tap(menu.farm);await g.wait(()=>qa.game.maps.farm.scene.ready);await g.frames(4);
  const s=await read(g);assert(!s.issue);assert.equal(s.page,'land');return s;
}
async function run(browser,folder,exercise,checkpoint){
  const service=await serve(fs.realpathSync(folder));
  const row={build:path.basename(folder),width:390,height:844,errors:[],pictures:{}};
  report.runs.push(row);
  const g=await open(browser,service.url,row,null,checkpoint);
  try{
    const result=await exercise(g,row);
    assert.deepEqual(row.errors,[]);row.passed=true;return result;
  }catch(e){row.failure=String(e);await g.picture('failure').catch(()=>{});throw e;}
  finally{await g.close();service.server.close();}
}
(async()=>{
 const {chromium,executablePath}=findBrowser();
 const browser=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
 try{
   const old=await run(browser,'../../temp/naiwa-1.1.5/build/naiwa-web-1-1-5-final',async g=>{
     await enter(g);
     for(const [i,y] of [[2,99],[0,163]]){
       await g.tap([-73,-337]);await g.tap([114,y]);await g.tap(farmPlots[i]);
       await g.tap([-56,-254]);await g.tap([0,-254]);
       const p=(await read(g)).self.plots[i];assert(p?.fed&&p.wet&&p.crop===i/2);
     }
     await g.picture('old-planted');
     const raw=await g.page.evaluate(()=>localStorage.getItem('naiwa.garden.local:save'));assert(raw);
     return {raw,self:(await read(g)).self};
   });
   await run(browser,process.argv[2],async(g,row)=>{
     const start=await enter(g);
     for(const [k,v] of Object.entries(old.self))assert.deepEqual(start.self[k],v,k);
     row.existingFields=Object.keys(old.self);
     await g.tap([35,302]);await g.tap([103,72]);
     const s=await read(g);assert.equal(s.menu.pick,0);assert(!s.menu.done);
     row.meal=s.menu.choices[0];await g.picture('order');
     await g.background();const resumed=await enter(g);
     assert.deepEqual(resumed.menu,s.menu);assert.deepEqual(resumed.self.plots,s.self.plots);
     await g.page.waitForFunction(()=>{const f=qa.game.maps.farm;return f.me.plots[2]?.end<=f.last&&f.me.plots[0]?.end<=f.last;},null,{timeout:65000});
     await g.picture('ripe');await g.tap([-122,-157]);await g.tap([35,302]);
     const ready=await read(g);assert.equal(ready.page,'meals');assert(ready.self.stock[row.meal.id]>=3);
     await g.picture('ready');await g.tap([0,-226]);
     const served=await read(g);assert(served.menu.done&&served.yard.made===1);
     assert.equal(served.self.stock[row.meal.id],ready.self.stock[row.meal.id]-3);
     assert.deepEqual(served.yard.owned,[1,0,0]);await g.picture('served');
     await g.tap([0,-226]);assert.equal((await read(g)).page,'yard');await g.picture('cloth');
     await g.tap([0,-117]);await g.tap([0,-231]);
     assert.deepEqual((await read(g)).self,served.self);await g.picture('try');
     await g.tap([0,-231]);const bought=await read(g);
     assert.equal(bought.yard.styles[0],1);assert.equal(bought.self.coins,served.self.coins-28);
     await g.picture('bought');await g.background();const reloaded=await enter(g);
     assert.deepEqual(reloaded.self,bought.self);assert(reloaded.menu.done);
     row.coins=[ready.self.coins,served.self.coins,bought.self.coins];row.restored=bought.yard;
     await g.drag([[-100,55],[-100,225]]);await g.frames(5);await g.picture('table');
   },old.raw);
   report.passed=true;console.log('Real-time 1.1.5 planting, daily acceptance, harvest, meal, purchase and persistence PASS');
 } finally {fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(report,null,2));await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
