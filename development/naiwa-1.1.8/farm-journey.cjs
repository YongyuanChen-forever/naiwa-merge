'use strict';
// A new player, default seeds, actual play time. No inventory, save or clock injection.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
process.env.CAPTURE='journey';
const {open,menu,farmPlots}=require('./qa.cjs');
const out=path.resolve(__dirname,require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'artifacts/naiwa-1.1.8/journey'));
const row={width:390,height:844,errors:[],pictures:{},history:[],build:path.basename(process.argv[2]),started:Date.now()};
const run=async()=>{
 const {chromium,executablePath}=findBrowser(),browser=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
 const {server,url}=await serve(fs.realpathSync(process.argv[2]));
 fs.mkdirSync(out,{recursive:true});
 const g=await open(browser,url,row,null);
 const {tap,page,picture,wait,load,background}=g,field=i=>tap(farmPlots[i]);
 const me=()=>page.evaluate(()=>qa.game.maps.farm.me);
 async function enter(){await load();await tap(menu.farm);await wait(()=>qa.game.maps.farm.scene.ready);}
 async function ripe(i){await page.waitForFunction(k=>{const f=qa.game.maps.farm;return f.me.plots[k]?.end<=f.last;},i,{timeout:125000});}
 async function record(label){
   const f=await me();const d={label,t:(Date.now()-row.started)/1000,stage:f.picnic,orders:f.orders,coins:f.coins,stock:f.stock,lv:f.level};
   console.log(d);row.history.push(d);
 }
 async function card(){await tap([0,-157]);await wait(()=>qa.game.maps.farm.page==='picnic');}
 async function deliver(n){
    await card();await picture('delivery-'+n);await tap([0,-235]);
    await wait(()=>qa.game.maps.farm.touring&&qa.game.maps.farm.tourTime>.94);
    await picture('gather-'+n);await wait(()=>!qa.game.maps.farm.touring);
    assert.equal((await me()).picnic,n);await record('delivered '+n);
 }
 try{
   await enter();await record('initial');await card();await tap([0,-235]);
   await field(0);await field(1);await tap([-73,-337]);await tap([114,99]);await field(2);
   assert.deepEqual((await me()).plots.slice(0,3).map(p=>p.crop),[0,0,1]);
   await tap([-122,-157]);await field(2);await tap([0,-254]);
   assert((await me()).plots[2].fed);await picture('watered');
   await ripe(1);await tap([-122,-157]);await deliver(1);
   await ripe(2);await field(2);await deliver(2);
   await card();await picture('corn');await tap([0,-235]);await field(0);
   assert.equal((await me()).plots[0].crop,2);
   await tap([-111,-254]);await tap([-56,-254]);await tap([0,-254]);
   const c=(await me()).plots[0];assert(c.fed&&c.wet&&c.cared);
   await card();await picture('countdown');await background();await enter();
   assert.deepEqual((await me()).plots[0],c);
   await ripe(0);await field(0);await deliver(3);
   const final=await me();await enter();assert.deepEqual(await me(),final);
   await g.drag([[-100,75],[-100,216]]);await g.frames(6);await picture('party');
   assert.equal(final.orders,2);assert.deepEqual(row.errors,[]);row.passed=true;
 }catch(e){await picture('failure').catch(()=>{});row.failure=String(e);throw e;}
 finally{row.finished=Date.now();fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(row,null,2));await browser.close();server.close();}
};
run().catch(e=>{console.error(e);process.exitCode=1});