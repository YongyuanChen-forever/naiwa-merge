'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const folder=process.env.CAPTURE='garden-'+path.basename(process.argv[2]);
const out=path.resolve(process.env.NAIWA_UX_WORK||path.resolve(__dirname,'../..'),'artifacts/naiwa-1.1.8',folder);
const {open,menu,farmPlots}=require('./qa.cjs');
async function exercise(g,row){
 const {tap,drag,background,picture,page,frames,wait}=g;
 const me=()=>page.evaluate(()=>qa.game.maps.farm.me);
 const slot=()=>page.evaluate(()=>qa.game.maps.farm.slot);
 const panel=()=>page.evaluate(()=>qa.game.maps.farm.page);
 async function enter(){
  await tap(menu.farm);
  await wait(()=>qa.game.maps.farm.scene.ready===true);
  await frames(2);
 }
 async function ripe(count,tag){
  // Wait for all crops and the next farm redraw without changing the game clock.
  await page.waitForFunction(n=>{
   const farm=qa.game.maps.farm,planted=farm.me.plots.filter(Boolean);
   return planted.length===n&&planted.every(p=>p.end<=farm.last&&p.end<=Date.now());
  },count,{timeout:35000});
  await frames(2);await picture(tag);
 }
 await g.load();await enter();await picture('welcome');
 const first=await me();
 await tap([0,132]);await picture('gardener');
 assert.match(await page.evaluate(()=>qa.game.maps.farm.notice),/订单/);
 assert.deepEqual(await me(),first,'Consulting the gardener changed the farm');
 const [top,left,right]=farmPlots,reset=[152,-150];
 for(const [building,point] of [['stock',[-107,165]],['shop',[118,165]]]){
  await tap(point);assert.equal(await panel(),building,'Building did not open '+building);
  await tap([-146,-337]);assert.equal(await panel(),'land','Field tab did not return from '+building);
 }
 assert.deepEqual(await me(),first,'Opening a farm building changed the save');
 await tap([31,45]); // Inside two bounding boxes but between their diamond edges.
 assert.deepEqual(await me(),first,'Gap between plots planted a seed');
 await drag([top,[26,64],top]);
 assert.deepEqual(await me(),first,'Returning from a drag planted a seed');
 await drag([top,right]);
 assert.deepEqual(await me(),first,'Dragging across plots planted a seed');
 await tap(reset);
 await drag([[-100,85],[-40,85]]);
 await picture('panned');
 await tap(top);
 assert.deepEqual(await me(),first,'Old plot location still responds after panning');
 await tap([60,64]);
 assert.deepEqual((await me()).plots.map(p=>p?.crop??null),[0,null,null,null,null,null],
   'Touch at panned plot did not seed the first field');
 await tap(reset);await tap(left);await tap(right);
 assert.deepEqual((await me()).plots.map(p=>p?.crop??null),[0,0,0,null,null,null],
   'Reset did not restore the plot touch positions');
 const water=[-112,-251],clear=[0,-251],feed=[112,-251];
 await tap(top);await picture('care');await tap(water);await tap(feed);
 await tap(left);await tap(clear);await tap(water);await tap(feed);
 await tap(right);await tap(clear);await tap(water);
 await frames(2);
 const tended=await me();
 assert(tended.plots.slice(0,3).every(p=>p.wet&&!p.trouble));assert.equal(tended.bags,0);
 await background();await tap([-147,351]);await enter();
 assert.deepEqual((await me()).plots,tended.plots);
 await tap([-73,-337]);await picture('store');await tap([22,99]);
 await tap([-82,-229]);await tap([-146,-337]);await tap(right);await tap(feed);
 await tap([73,-337]);await picture('friends');await tap([102,96]);await picture('neighbor');
 await tap(top);await tap(top);assert.equal((await me()).stock[0],1);
 await tap(right);await picture('help');await tap([-56,-254]);await tap([0,-338]);await picture('growing');
 await ripe(3,'ripe');
 for(const center of [top,left,right])await tap(center);
 const harvested=await me();assert.equal(harvested.stock[0],18);
 await tap([0,-337]);await picture('order');await tap([104,155]);
 const firstOrder=await me();
 assert.equal(firstOrder.picnic,1);assert.equal(firstOrder.orders,1);
 assert.equal(firstOrder.stock[0],harvested.stock[0]-3);
 assert.equal(firstOrder.coins,harvested.coins+17);
 assert.equal(firstOrder.xp,harvested.xp+6);
 await wait(()=>!qa.game.maps.farm.touring&&qa.game.maps.farm.page==='stock');
 await tap([104,155]);assert.deepEqual(await me(),firstOrder,'Re-submitting the shared order paid again');
 await tap([82,-232]);assert.deepEqual(await me(),firstOrder,'Sell all skipped confirmation');
 await tap([82,-232]);await tap([146,-337]);await tap([0,133]);await picture('diary');
 const saved=await me();assert.equal(saved.orders,1);assert.equal(saved.stock[0],0);assert(saved.coins>first.coins);
 await g.load();await enter();assert.deepEqual(await me(),saved);await tap(farmPlots[6]);
 assert.equal((await me()).plots.length,6);
 await tap([-80,-254]);assert.deepEqual(await me(),saved);
 await tap(farmPlots[6]);await picture('buy-field');await tap([80,-254]);
 assert.equal((await me()).plots.length,7);await picture('expanded');
 await tap([-73,-337]);await tap([22,163]);await tap([114,163]);
 await tap([145,351]);await picture('tools');await tap(top);
 assert((await me()).plots.every(p=>p===null),'Farm received a touch through the tools panel');
 await tap([0,111]);
 assert((await me()).plots.every(p=>p?.crop===0));
 await tap([145,351]);await tap([0,10]);assert((await me()).plots.every(p=>p?.wet));
 await picture('planted');
 await tap([101,-150]);await tap([0,64*1.2]);assert.equal(await slot(),0);
 await picture('zoomed');
 // The zoomed and original centers overlap. This point is inside only at 1.2x.
 await tap(left);assert.equal(await slot(),1);
 await tap([0,107]);assert.equal(await slot(),0,'Zoom did not expand the plot touch area');
 await tap(reset);await tap(left);assert.equal(await slot(),1);
 await tap([0,107]);assert.notEqual(await slot(),0,'Zoomed hit area remained active after reset');
 for(let i=0;i<7;i++){
  await tap(farmPlots[i]);
  assert.equal(await slot(),i,'Wrong plot at '+farmPlots[i]);
 }
 await tap([-146,-337]);await ripe(7,'all-ripe');
 await tap([145,351]);await tap([0,-91]);
 const reaped=await me();
 assert(reaped.plots.every(p=>p===null));assert.equal(reaped.picked,harvested.picked+7);
 assert(reaped.stock[0]>0);
 assert.deepEqual(row.errors,[]);row.passed=true;
}
(async()=>{
 const {chromium,executablePath}=findBrowser(),b=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
 const {url,server}=await serve(fs.realpathSync(process.argv[2]));const rows=[];
 fs.mkdirSync(out,{recursive:true});
 try{
 for(const [width,height] of [[390,844],[320,568],[430,932]]){
  const row={width,height,pictures:{},errors:[]};rows.push(row);const g=await open(b,url,row,null);
  try{await exercise(g,row);console.log(width,'farm PASS');}
  catch(e){await g.picture('failure');console.log(await g.page.evaluate(()=>qa.game.maps.farm?.me));throw e;}
  finally{await g.close();}
 }
 }finally{fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(rows,null,2));await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
