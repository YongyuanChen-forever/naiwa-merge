'use strict';
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const {open,menu,farmPlots}=require('./qa.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const build=fs.realpathSync(process.argv[2]);
const out=path.resolve(process.env.NAIWA_UX_WORK,'artifacts/naiwa-1.1.8');
(async()=>{
 const {chromium,executablePath}=findBrowser();
 const b=await chromium.launch({executablePath,headless:true,args:['--mute-audio','--disable-background-timer-throttling']});
 const {server,url}=await serve(build);
 const row={width:390,height:844,browser:b.version(),errors:[],pictures:{},events:[]};
 const g=await open(b,url,row,null);
 const {page,tap,wait}=g;
 const pause=t=>page.waitForTimeout(t);
 const act=async (label,xy,ms)=>{row.events.push([label,Date.now()-started]);await tap(xy);await pause(ms)};
 let started;
 try {
  // Isolated game tab only. Duplicate the final WebAudio mix, never any system sound.
  await page.addInitScript(()=>{
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(dest,...rest){
      const ctx=this.context;
      if(dest===ctx.destination&&ctx.createMediaStreamDestination){
        if(!window.farmTap)window.farmTap=ctx.createMediaStreamDestination();
        if(window.farmTap.context===ctx)connect.call(this,window.farmTap);
      }
      return connect.call(this,dest,...rest);
    };
  });
  await g.load();await tap(menu.farm);
  await wait(()=>qa.game.maps.farm.scene.ready&&qa.game.audio.music.playing&&qa.game.audio.clips.farm_water);
  await pause(360);
  row.stream=await page.evaluate(()=>{
    const canvas=engine.game.canvas,s=canvas.captureStream(30);
    if(window.farmTap)s.addTrack(window.farmTap.stream.getAudioTracks()[0]);
    window.parts=[];
    const r=window.rec=new MediaRecorder(s,{mimeType:window.farmTap?'video/webm;codecs=vp8,opus':'video/webm;codecs=vp8',videoBitsPerSecond:5100000,audioBitsPerSecond:160000});
    r.ondataavailable=e=>parts.push(e.data);r.start(500);
    return {width:canvas.width,height:canvas.height,tracks:s.getTracks().map(t=>t.kind)};
  });
  console.log(row.stream);
  started=Date.now();
  await pause(720);
  await act('问奶兔',[0,134],1660);
  await act('播种',farmPlots[1],1420);
  await act('浇水',[-112,-251],1290);
  await act('除虫',[0,-251],1240);
  await act('施肥',[112,-251],1340);
  await act('播种',farmPlots[2],1160);
  await act('除草',[0,-251],1200);
  await act('浇水',[-112,-251],1080);
  await act('找作物',[0,134],1440);
  await act('定位',[113,222],920);
  await act('选第二块地',farmPlots[2],650);
  await act('施肥',[112,-251],1150);
  await g.hold([[0,-92],[0,-82],[0,-69],[0,-51],[0,-27],[0,6],[0,43],[0,79],[0,100],[0,115]]);
  await g.release();await pause(1880);
  await act('回田地',[152,-157],840);
  await wait(()=>{const p=qa.game.maps.farm.me.plots[1];return p&&p.end<=Date.now()});
  await pause(500);
  await wait(()=>{const p=qa.game.maps.farm.me.plots[2];return p&&p.end<=Date.now()&&qa.game.maps.farm.buttons.some(b=>b.id==='quick-reap')});
  await pause(420);
  await act('批量收获',[-123,-157],2490);
  await act('问订单',[0,132],1360);
  await act('仓库',[113,222],1890);
  await act('交货',[104,155],3970);
  await act('回田地',[-146,-337],1610);
  row.bytes=await page.evaluate(async()=>{
    await new Promise(r=>{rec.onstop=r;rec.stop()});
    window.bytes=new Uint8Array(await new Blob(parts).arrayBuffer());return bytes.length;
  });
  const file=path.join(out,'farm-tour.webm'),fd=fs.openSync(file,'w');
  try{for(let i=0;i<row.bytes;i+=240000){
    const encoded=await page.evaluate(i=>{const a=bytes.subarray(i,i+240000);let s='';for(let j=0;j<a.length;j+=30000)s+=String.fromCharCode(...a.subarray(j,j+30000));return btoa(s)},i);
    fs.writeSync(fd,Buffer.from(encoded,'base64'));
  }}finally{fs.closeSync(fd)}
  row.orders=await page.evaluate(()=>qa.game.maps.farm.me.orders);
  assert.equal(await page.evaluate(()=>qa.game.maps.farm.me.picked),2);
  console.log(row.bytes,row.orders);assert.equal(row.orders,1);assert.deepEqual(row.errors,[]);
 }finally{await g.close();await b.close();server.close();fs.writeFileSync(path.join(out,'capture.json'),JSON.stringify(row,null,2))}
})().catch(e=>{console.error(e);process.exitCode=1});

