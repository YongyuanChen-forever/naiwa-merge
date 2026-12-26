'use strict';
// Disposable touch play on the real game clock. Read-only state observations.
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const build=fs.realpathSync(process.argv[2]);
process.env.CAPTURE='valley-'+path.basename(build);
const out=path.resolve(process.env.NAIWA_UX_WORK,'artifacts/naiwa-1.1.8',process.env.CAPTURE);
fs.mkdirSync(out,{recursive:true});
const {open,menu,farmPlots}=require('./qa.cjs');
async function test(g,row){
 const {page,tap,wait,picture,drag,background,hold,release}=g;
 const host=[0,132],action=[113,222],home=[-146,-337],shop=[-73,-337],tools=[145,351],quick=[-123,-157];
 const pause=t=>page.waitForTimeout(t);
 const inspect=()=>page.evaluate(()=>{
   const f=qa.game.maps.farm,h=f.harvest;
   return {data:f.me,page:f.page,notice:f.notice,chat:f.talking,slot:f.slot,
   badge:h.badge.activeInHierarchy,count:h.count.string,anim:h.total,hearts:f.scene.companion.love.activeInHierarchy,
   river:f.scene.breeze.stream.activeInHierarchy,fish:f.scene.breeze.fish.position.x,
   fly:h.flights.filter(v=>v?.face.node.activeInHierarchy).length};
 });
 const join=async()=>{await tap(menu.farm);await wait(()=>qa.game.maps.farm.scene.ready)};
 await g.load();await join();
 const first=await inspect();
 await hold([host]);await release(true);assert(!(await inspect()).chat);
 await drag([host,[30,119],host]);assert(!(await inspect()).chat);
 await tap(host);await pause(190);await picture('greet');
 let state=await inspect();assert(state.chat&&state.hearts);assert.deepEqual(state.data,first.data);
 await tap(action);assert.equal((await inspect()).page,'shop');
 assert.deepEqual((await inspect()).data,first.data);await tap(home);
 await tap(farmPlots[1]);await tap([-112,-251]);await tap([0,-251]);await tap([112,-251]);
 const planted=await inspect();await tap(host);await pause(240);await picture('find');
 await tap(action);state=await inspect();assert.equal(state.slot,1);assert.deepEqual(state.data,planted.data);
 await tap(farmPlots[0]);await tap([-112,-251]);await tap([112,-251]);
 await drag([[0,-100],[0,109]]);await pause(150);
 const landing=await inspect();assert(landing.river);await pause(650);
 assert.notEqual((await inspect()).fish,landing.fish);await picture('river');
 await tap([152,-157]);await tap([101,-157]);await tap([0,158]);await pause(220);
 await picture('zoom-chat');await background();assert(!(await inspect()).chat);
 await tap([152,-157]);
 await wait(()=>qa.game.maps.farm.me.plots[0].end<=Date.now());
 await pause(950);await tap(quick);await tap(quick);await pause(100);
 state=await inspect();assert.equal(state.page,'land');assert.equal(state.data.stock[0],11);
 assert.equal(state.data.picked,2);assert.equal(state.anim,11);
 await picture('batch');await wait(()=>qa.game.maps.farm.harvest.flights.filter(v=>v?.face.node.activeInHierarchy).length===2);
 await pause(90);await picture('fly');
 await wait(()=>qa.game.maps.farm.harvest.badge.activeInHierarchy);await pause(105);await picture('gain');
 assert.equal((await inspect()).count,'+11');
 await wait(()=>qa.game.maps.farm.harvest.total===0);assert(!(await inspect()).badge);
 await tap(host);await pause(280);await picture('stock-ready');await tap(action);
 assert.equal((await inspect()).page,'stock');assert.deepEqual((await inspect()).data,state.data);
 row.batch={collected:state.data.stock[0],plots:state.data.picked,notice:state.notice};
 if(row.width===390){
   await tap(home);await tap(tools);await tap([0,111]);
   // Four remaining carrot seeds cannot cover six fields. Confirm the disabled button does nothing.
   assert.equal((await inspect()).page,'tools');assert.deepEqual((await inspect()).data,state.data);
   await tap(tools);await tap(farmPlots[1]);await tap([-112,-251]);await tap([0,-251]);
   await tap(farmPlots[0]);await tap([-112,-251]);
   await page.waitForFunction(()=>qa.game.maps.farm.me.plots[0].end<=Date.now(),null,{timeout:32000});
   await tap(farmPlots[1]);await tap(farmPlots[1]);
   const after=await inspect();assert.equal(after.data.plots[1],null);assert.equal(after.data.picked,3);
   assert.equal(after.data.level,state.data.level+1);
   assert.equal(after.data.coins,state.data.coins+10,'Only the level-up reward, no accidental seed cost');
   assert.equal(after.data.seeds[0],2);
   await wait(()=>qa.game.maps.farm.harvest.flights.some(v=>v?.face.node.active));
   await background();assert.equal((await inspect()).anim,0);
   await tap(farmPlots[0]);
   await wait(()=>qa.game.maps.farm.harvest.flights[0].face.node.active);
   assert(await page.evaluate(()=>!qa.game.maps.farm.harvest.flights[1].face.node.active&&
      !Number.isFinite(qa.game.maps.farm.harvest.flights[1].age)),'A hidden flight resumed');
   await tap(shop);assert.equal((await inspect()).anim,0);await tap(home);
   row.after=(await inspect()).data;await tap([-147,351]);await g.load();await join();
   assert.deepEqual((await inspect()).data,row.after);assert.equal((await inspect()).anim,0);
 }
 assert.deepEqual(row.errors,[]);row.passed=true;
}
(async()=>{
 const {chromium,executablePath}=findBrowser(),browser=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
 const {server,url}=await serve(build);const report={build,browser:browser.version(),views:[]};
 try{
  for(const [width,height] of [[320,568],[430,932],[390,844]]){
   const row={width,height,errors:[],pictures:{}};report.views.push(row);
   const g=await open(browser,url,row,null);
   try{await test(g,row);console.log('valley',width,'PASS');}
   catch(e){row.failure=e.stack;await g.picture('failure');throw e}
   finally{await g.close();fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2))}
  }
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

