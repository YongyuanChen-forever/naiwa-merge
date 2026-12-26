'use strict';
// node tea.cjs <Cocos Web export>. Only disposable browser storage, no system or game clock changes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const old=require('../naiwa-1.1.6/FarmCore.ts');
const build=fs.realpathSync(process.argv[2]);
process.env.CAPTURE='tea-'+path.basename(build);
const out=path.resolve(__dirname,require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'artifacts/naiwa-1.1.8'),process.env.CAPTURE);
const {open,menu,farmPlots}=require('./qa.cjs');
const report={build:path.basename(build),source:'Cocos Web, headless Chromium, CDP touch and Cocos hide/show. Real clock.',
  fixtures:'New farms on three viewports. Separate 390px migration fixture with reserved inventory from 1.1.6. No player, phone or cloud data.',rows:[]};
const friends=[73,-337],visit=i=>[103,112-i*100],home=[0,-338],tea=[0,-211],host=[0,-155];
const give=[-10,-157],cancel=[-93,-250],confirm=[75,-250];
const read=g=>g.page.evaluate(()=>{
  const f=qa.game.maps.farm;
  return {page:f.page,neighbor:f.neighbor,me:f.me,homes:f.local.data.homes,tea:f.local.data.tea,issue:f.local.issue,
    confirming:!!f.confirm,frameWidth:f.teaCard?.frame?.texture?.width,showing:f.teaCard?.root?.activeInHierarchy,
    albumLit:f.album.portrait.lit,bankLit:f.album.small.lit,table:f.album.small.root.activeInHierarchy};
});
const page=async(g,name)=>{
  const s=await read(g);assert.equal(s.page,name);assert(!s.issue);
  return s;
};
const tap=async(g,point,name)=>{await g.tap(point);return page(g,name);};
const enter=async g=>{
  await g.load();await g.tap(menu.farm);await g.wait(()=>qa.game.maps.farm.scene.ready);await g.frames(3);
  return page(g,'land');
};
const waitTea=async g=>{
  await g.wait(()=>!!qa.game.maps.farm.teaCard.frame);await g.frames(4);
  const s=await read(g);assert(s.showing);assert.equal(s.frameWidth,720,'Expected packaged night background, not day fallback');
};
async function fresh(g,row){
  const start=await enter(g),classic=await g.read('raw');
  assert.equal(start.tea?.mask??0,0);assert(!start.bankLit);
  row.masks=[];
  for(let i=0;i<3;i++){
    await tap(g,friends,'friends');
    if(!i)await g.picture('neighbors');
    const guest=await tap(g,visit(i),'land');assert.equal(guest.neighbor,i);
    const p=guest.homes[i].plots[2];assert(!p.wet&&p.end>Date.now());
    await g.tap(farmPlots[2]);
    if(!i)await g.picture('care');
    const water=[-83,-251];
    await g.hold([water]);await g.release(true);
    assert.deepEqual((await read(g)).tea,guest.tea);
    const watered=await tap(g,water,'land');
    assert(watered.homes[i].plots[2].wet);assert.equal(watered.tea.mask,(2<<i)-1);
    row.masks.push(watered.tea.mask);
    if(!i)await g.picture('stamp');
    const back=await tap(g,home,'land');assert.equal(back.neighbor,-1);
    if(!i){
      assert.equal(await g.read('raw'),classic,'Neighbor care changed classic save');
      await g.background();
      const restored=await enter(g);assert.deepEqual(restored.tea,back.tea);assert.deepEqual(restored.me,back.me);
    }
  }
  const unchanged=await g.read('raw');
  await tap(g,friends,'friends');await g.picture('invited');
  const ready=await tap(g,tea,'tea');assert.equal(ready.tea.mask,7);assert.equal(ready.tea.rounds,0);
  await waitTea(g);await g.picture('ready');
  await g.hold([host]);await g.release(true);
  assert.deepEqual((await page(g,'tea')).me,ready.me);
  const done=await tap(g,host,'celebrate');
  assert.equal(done.tea.mask,0);assert.equal(done.tea.rounds,1);
  assert.equal(done.me.bags,ready.me.bags+1);assert.equal(done.me.coins,ready.me.coins);
  assert.equal(done.me.picnic,0);assert.deepEqual(done.me.stock,ready.me.stock);
  row.fertilizer=[ready.me.bags,done.me.bags];row.nightWidth=done.frameWidth;
  await g.frames(22);await g.picture('party');
  const yard=await tap(g,[-80,-226],'yard');assert(yard.albumLit&&!yard.showing);
  await g.frames(4);await g.picture('lanterns');
  assert.equal(await g.read('raw'),unchanged,'Tea changed classic save');
  await g.background();const restored=await enter(g);
  assert.deepEqual(restored.me,done.me);assert.deepEqual(restored.tea,done.tea);
  await g.drag([[-100,45],[-100,210]]);await g.frames(4);
  const river=await read(g);assert(river.bankLit&&river.table);await g.picture('river');
  await tap(g,[146,-337],'diary');await g.picture('diary');
  const replay=await tap(g,[108,78],'celebrate');await waitTea(g);
  assert.deepEqual(replay.tea,done.tea);assert.deepEqual(replay.me,done.me);
  row.replayFertilizer=replay.me.bags;row.replayRounds=replay.tea.rounds;
  await g.picture('replay');
}
function migrated(){
  const now=Date.now(),start=now-125000,self=old.makeFarm(start);
  self.level=5;self.picked=40;
  const quick=old.dailyMenu(self,now).choices[0];
  old.act(self,{type:'takeMeal',slot:old.dayOf(now),crop:quick.id},now);
  self.stock=old.reservedStock(self,now);self.stock[4]++;
  self.plots[0]=old.cropAt(self,5,start,0);
  const homes=[0,1,2].map(i=>{
    const h=old.makeFarm(start);h.level=i+3;
    h.plots=h.plots.map((_,j)=>old.cropAt(h,(i+j)%6,start,j));
    return h;
  });
  return JSON.stringify({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion:1,revision:19,appliedKeys:[],
    data:{self,homes,season:start,visit:start}});
}
async function gift(g,row){
  const first=await enter(g),classic=await g.read('raw');
  const event=first.tea.events[0];
  assert.equal(event.kind,'water');assert.equal(event.crop,5);assert(first.me.plots[0].wet);
  assert.equal(first.tea.mask,0);assert.equal(first.me.yard.pick,0);row.visit=event;
  const reserved=old.reservedStock(first.me,Date.now());assert.equal(first.me.stock[4],1);
  await tap(g,friends,'friends');await tap(g,[82,228],'visits');await g.picture('visits');
  const visitor=await tap(g,[118,124],'land');assert.equal(visitor.neighbor,event.who);
  row.returnedTo=visitor.neighbor;
  const intact=async()=>{
    const state=await read(g);assert.deepEqual(state.me,first.me);assert.deepEqual(state.tea,first.tea);
    assert(!state.confirming);
  };
  await g.tap(give);assert((await read(g)).confirming);await g.picture('offer');
  await g.tap(cancel);await intact();
  await g.tap(give);await g.hold([confirm]);await g.background();await g.release();
  await intact();
  await enter(g);await intact();await tap(g,friends,'friends');await tap(g,visit(event.who),'land');
  await g.tap(give);assert((await read(g)).confirming);
  const sent=await tap(g,confirm,'land');assert.equal(sent.tea.mask,1<<event.who);
  assert.deepEqual(sent.me.stock,reserved);assert.equal(sent.me.coins,first.me.coins);
  assert.deepEqual(sent.me.yard,first.me.yard);assert.deepEqual(sent.me.ticket,first.me.ticket);
  assert.equal(sent.homes[event.who].stock[4],1);
  await g.picture('delivered');await g.tap(confirm);
  assert.deepEqual((await read(g)).me,sent.me);assert.equal(await g.read('raw'),classic);
  const restored=await enter(g);assert.deepEqual(restored.me,sent.me);assert.deepEqual(restored.tea,sent.tea);
  row.keptStock=sent.me.stock;row.cancelAndBackgroundProtected=true;
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const {chromium,executablePath}=findBrowser();
  const browser=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
  report.browser=browser.version();const {url,server}=await serve(build);
  try{
    for(const [width,height,test] of [[390,844,fresh],[320,568,fresh],[430,932,fresh],[390,844,gift]]){
      const row={width,height,kind:test.name,pictures:{},errors:[]};report.rows.push(row);
      const g=await open(browser,url,row,null,test===gift?migrated():null);
      try{
        await test(g,row);assert.deepEqual(row.errors,[]);row.passed=true;console.log(width,row.kind,'PASS');
      }catch(e){
        await g.picture('failed-'+row.kind).catch(()=>{});
        row.failure=String(e.stack||e);row.state=await read(g).catch(()=>null);
        console.error(width,test.name,'failed on',row.state?.page,'neighbor',row.state?.neighbor);throw e;
      }finally{await g.close();}
    }
    report.passed=true;
  }finally{
    fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2)+'\n');
    await browser.close();server.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
