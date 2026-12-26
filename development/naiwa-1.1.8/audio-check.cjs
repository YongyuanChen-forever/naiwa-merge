'use strict';
const fs=require('fs'), path=require('path'), assert=require('node:assert/strict');
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const dir=path.resolve(process.env.NAIWA_UX_WORK||path.resolve(__dirname,'../..'),'artifacts/naiwa-1.1.8');
async function check(){
 const {server,url}=await serve(fs.realpathSync(process.argv[2]));
 const {chromium,executablePath}=findBrowser();
 const browser=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
 const report={browser:browser.version(),build:path.basename(process.argv[2]),tracks:[]};
 try{
  await page.goto(url);await page.waitForFunction(()=>!!window.System?.import);
  await page.evaluate(async()=>{window.ccLib=await System.import('cc');});
  await page.waitForFunction(()=>{
   const cc=window.ccLib, c=cc.director.getScene()?.getChildByName('Canvas');
   const app=c?.getComponent('NaiwaPreviewBootstrap');
   if(!app?.maps)return false;
   window.controller=app;
   window.playback=()=>{const m=app.audio.music;return {map:app.maps.current,name:m.clip?.name??null,playing:m.playing,time:m.currentTime,loop:m.loop};};
   window.toPoint=(x,y)=>{
      const s=app.maps.current==='classic'?app.maps.stage:app.maps.frame;
      const world=s.getComponent(cc.UITransform).convertToWorldSpaceAR(new cc.Vec3(x,y,0));
      const xy=c.getComponent(cc.Canvas).cameraComponent.worldToScreen(world,new cc.Vec3());
      return [xy.x/2,844-xy.y/2];
   };
   return true;
  });
  const tap=async (x,y)=>{const coords=await page.evaluate(([x,y])=>toPoint(x,y),[x,y]);await page.touchscreen.tap(...coords);};
  const read=()=>page.evaluate(()=>playback());
  const playing=async name=>{
   await page.waitForFunction(n=>playback().playing&&playback().name===n,name,{timeout:4500});
   const a=await read();await page.waitForTimeout(410);const b=await read();
   assert(b.loop&&b.playing&&b.time>a.time+.14);return {...b,start:a.time};
  };
  for(const [y,name] of [[236,'bgm'],[124,'sling'],[12,'pool'],[-100,'star'],[-212,'cue'],[-324,'farm']]){
    await tap(0,y);
    const sample=await playing(name);
    report.tracks.push(sample);console.log(name,sample.time);
    if(name==='pool'){
      await tap(92,356);await page.waitForTimeout(180);
      assert(!(await read()).playing);
      await tap(92,356);await playing(name);report.mute=true;
    }
    if(name==='star'){
      await page.evaluate(()=>ccLib.game.emit(ccLib.Game.EVENT_HIDE));
      await page.waitForTimeout(180);assert(!(await read()).playing);
      await page.evaluate(()=>ccLib.game.emit(ccLib.Game.EVENT_SHOW));
      await playing(name);report.resume=true;
    }
    if(y===-324){
      await page.waitForFunction(()=>['farm_seed','farm_water','farm_harvest'].every(k=>controller.audio.clips[k]?.getDuration()>0));
      report.farmSounds=[];
      const listen=async (x,y,cue)=>{
        // Navigation deliberately yields to an active crop sound.
        if(cue==='farm_nav')await page.waitForFunction(()=>!controller.audio.source.playing);
        await page.waitForTimeout(200);
        await tap(x,y);
        await page.waitForFunction(k=>controller.audio.source.clip===controller.audio.clips[k]&&controller.audio.source.playing,cue,{timeout:2600});
        const duration=await page.evaluate(k=>controller.audio.clips[k].getDuration(),cue);
        report.farmSounds.push({cue,duration});console.log(cue,duration);
      };
      await listen(0,64,'farm_seed');
      await listen(-112,-251,'farm_water');
      await listen(112,-251,'farm_feed');
      await listen(-61,26,'farm_seed');
      await listen(0,-251,'farm_bug');
      await listen(61,26,'farm_seed');
      await listen(0,-251,'farm_weed');
      await listen(-73,-337,'farm_nav');
      await listen(22,99,'farm_trade');
      await tap(146,-337);
      await listen(0,133,'farm_stamp');
      await tap(73,-337);await tap(102,96);
      await listen(0,64,'farm_harvest');
    }
    if(y===236)await tap(49,458);else await tap(-147,351);
    await page.waitForTimeout(90);
    const h=await read();assert.equal(h.map,'home');assert.equal(h.name,null);assert(!h.playing);
  }
  report.ok=true;
 } finally {
    fs.writeFileSync(path.join(dir,'audio.json'),JSON.stringify(report,null,2));
    await browser.close();server.close();
 }
}
check().catch(e=>{console.error(e);process.exitCode=1});
