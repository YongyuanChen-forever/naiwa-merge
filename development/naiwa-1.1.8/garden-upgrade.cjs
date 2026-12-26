'use strict';
// Move only the isolated 1.1.4 browser's farm checkpoint across builds.
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
process.env.CAPTURE='upgrade';
const {open,menu,farmPlots}=require('./qa.cjs');
const dir=path.resolve(__dirname,require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'artifacts/naiwa-1.1.8/upgrade'));
fs.mkdirSync(dir,{recursive:true});
const key='naiwa.garden.local:save';
const report={source:'Headless Cocos Web, isolated 1.1.4 checkpoint, unmodified clock',runs:[]};
const previous=require('../naiwa-1.1.4/FarmCore.ts');
function unchanged(before,after){
  for(const [k,v] of Object.entries(before))assert.deepEqual(after[k],v,'Old farm field changed on upgrade: '+k);
  assert.equal(after.picnic??0,0,'Migration awarded picnic progress');
}
async function version(browser,version,exercise,checkpoint){
  const folder=version===7&&process.argv[2]?process.argv[2]:'../../temp/naiwa-1.1.'+version+'/build/naiwa-web-1-1-'+version+'-final';
  const service=await serve(fs.realpathSync(folder));
  const row={version:'1.1.'+version,width:390,height:844,errors:[],pictures:{}};
  report.runs.push(row);
  const g=await open(browser,service.url,row,null,checkpoint);
  try {
    const result=await exercise(g,row);
    assert.deepEqual(row.errors,[]);row.passed=true;return result;
  }finally {await g.close();service.server.close();}
}
const field=async g=>g.page.evaluate(()=>qa.game.maps.farm.me);
(async()=>{
  const {chromium,executablePath}=findBrowser();
  const browser=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
  try {
    const original=await version(browser,4,async g=>{
      await g.load();await g.tap(menu.farm);
      await g.tap([-73,-337]);await g.tap([114,99]);
      await g.tap(farmPlots[0]);await g.tap(farmPlots[5]);
      await g.tap([146,-337]);await g.tap([0,133]);await g.tap([-146,-337]);
      await g.picture('old');
      const self=await field(g);
      assert.equal(self.plots[0].crop,1);assert.equal(self.plots[5].crop,1);assert(self.day>=0);
      const raw=await g.page.evaluate(k=>localStorage.getItem(k),key);assert(raw);
      return {self,raw};
    });
    await version(browser,7,async(g,row)=>{
      const {tap,hold,release,background,page,picture,wait}=g;
      await g.load();await tap(menu.farm);await wait(()=>qa.game.maps.farm.scene.ready);
      unchanged(original.self,await field(g));
      assert(!await page.evaluate(()=>qa.game.maps.farm.local.issue));
      row.previousFieldsPreserved=true;await picture('upgraded');
      await hold([farmPlots[1]]);await release(true);
      await hold([farmPlots[1],[42,46]]);await background();await release();await tap([152,-150]);
      unchanged(original.self,await field(g));
      await tap([-122,-157]);
      const watered=await field(g);
      assert(watered.plots[0].wet&&watered.plots[5].wet);
      const expected={id:original.self.orders,...previous.order(original.self)};
      assert.deepEqual(watered.ticket,expected,'First action lost the order visible on 1.1.4');
      row.carriedOrder=expected;
      await tap([0,132]);await picture('order-info');await tap([-147,351]);
      row.maps=[];
      for(const id of ['classic','sling','pool','star','cue','farm']){
        await tap(menu[id]);await wait(id=>qa.game.maps.current===id,id);
        if(id==='farm')assert.deepEqual(await field(g),watered);
        row.maps.push(id);
        await tap(id==='classic'?[49,458]:[-147,351]);await wait(()=>qa.game.maps.current==='home');
      }
      await g.load();await tap(menu.farm);assert.deepEqual(await field(g),watered);
    },original.raw);
    report.passed=true;console.log('Farm upgrade, bulk watering, cancellation, background and all six map transitions PASS');
  }finally{fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(report,null,2));await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});