'use strict';
// Browser-local upgrade with a single deliberately rejected write. No revision edits or clock changes.
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
process.env.CAPTURE='handoff117';
const {open,menu,farmPlots}=require('./qa.cjs');
const dir=path.resolve(__dirname,require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'artifacts/naiwa-1.1.8/handoff117'));
fs.mkdirSync(dir,{recursive:true});
const report={source:'Cocos Web 1.1.7 and farm UX. Browser-created save, one simulated storage failure on opening tea.',runs:[]};
async function run(browser,folder,exercise,checkpoint){
  const service=await serve(fs.realpathSync(folder));
  const row={build:path.basename(folder),width:390,height:844,errors:[],pictures:{}};
  report.runs.push(row);
  const g=await open(browser,service.url,row,null,checkpoint);
  try{
    await g.load();await g.tap(menu.farm);await g.wait(()=>qa.game.maps.farm.scene.ready);
    const result=await exercise(g,row);
    assert.deepEqual(row.errors,[]);row.passed=true;return result;
  }catch(e){row.failure=String(e);await g.picture('failure').catch(()=>{});throw e;}
  finally{await g.close();service.server.close();}
}
const read=g=>g.page.evaluate(()=>{
 const f=qa.game.maps.farm;
 return {self:f.me,tea:f.local.data.tea,menu:f.menuState,issue:f.local.issue,page:f.page,neighbor:f.neighbor,notice:f.notice,art:f.teaCard?.root.activeInHierarchy};
});
const save=g=>g.page.evaluate(()=>localStorage.getItem('naiwa.garden.local:save'));
(async()=>{
 const {chromium,executablePath}=findBrowser(),browser=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
 try{
   const old=await run(browser,'../../temp/naiwa-1.1.7/build/naiwa-web-1-1-7-final',async g=>{
     await g.tap([146,-337]);await g.tap([0,133]);await g.tap([-146,-337]);
     await g.tap([35,302]);await g.tap([103,72]);await g.tap([145,351]);
     await g.tap([-73,-337]);await g.tap([114,99]);await g.tap(farmPlots[2]);
     const s=await read(g);assert(s.self.plots[2]);assert.equal(s.menu.pick,0);
     await g.tap([73,-337]);await g.picture('old-list');
     return {raw:await save(g),self:s.self,menu:s.menu};
   });
   await run(browser,process.argv[2],async(g,row)=>{
     const start=await read(g);assert.deepEqual(start.self,old.self);assert.deepEqual(start.menu,old.menu);
     assert.equal(await save(g),old.raw);row.intactBeforeAction=true;
     await g.tap([73,-337]);await g.picture('new-list');await g.tap([82,228]);await g.picture('empty-visits');
     await g.tap([0,-213]);await g.wait(()=>!!qa.game.maps.farm.teaCard.frame);
     await g.picture('empty-tea');
     await g.tap([-108,-61]);assert.equal((await read(g)).neighbor,0);
     for(let i=0;i<3;i++){
       assert.equal((await read(g)).neighbor,i);
       await g.tap([-128,-157]);
       const p=await g.page.evaluate(()=>{const f=qa.game.maps.farm;return f.farm.plots[f.slot];});
       assert(p&&!p.wet);await g.tap([-83,-251]);
       assert.equal((await read(g)).tea.mask,(2<<i)-1);
       if(i===1){await g.tap([-125,-157]);await g.picture('two-stamps');await g.tap([0,-61]);}
       else await g.tap([1,-157]);
     }
     const before=await read(g);assert.equal(before.page,'tea');assert.equal(before.tea.mask,7);
     const disk=await save(g);
     await g.page.evaluate(()=>{
       const orig=Storage.prototype.setItem;
       Storage.prototype.setItem=function(k,v){
         if(k==='naiwa.garden.local:save'){Storage.prototype.setItem=orig;return;}
         return orig.call(this,k,v);
       };
     });
     await g.tap([0,-155]);const fail=await read(g);
     assert(fail.issue);assert(!fail.notice);assert(!fail.art);assert.equal(await save(g),disk);
     await g.picture('save-retry');row.failureMode=fail.issue;
     await g.tap([0,-26]);const ok=await read(g);
     assert(!ok.issue);assert.equal(ok.tea.rounds,1);assert.equal(ok.tea.mask,0);
     assert.equal(ok.self.bags,before.self.bags+1);assert.deepEqual(ok.menu,old.menu);
     assert.equal(JSON.parse(await save(g)).data.self.bags,ok.self.bags);
     await g.tap([0,-155]);assert.deepEqual((await read(g)).self,ok.self);
     await g.picture('saved');await g.load();await g.tap(menu.farm);await g.wait(()=>qa.game.maps.farm.scene.ready);
     const after=await read(g);assert.deepEqual(after.tea,ok.tea);assert.deepEqual(after.self,ok.self);
     row.bags=[before.self.bags,after.self.bags];row.rounds=after.tea.rounds;
   },old.raw);
   report.passed=true;console.log('1.1.7 -> UX browser save, 3 guided visits, denied storage and retry PASS');
 }finally{fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(report,null,2));await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
