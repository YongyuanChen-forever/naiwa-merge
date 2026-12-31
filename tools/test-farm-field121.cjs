'use strict';
const {session,fixture,out}=require('./farm-meadow-run.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const before=process.argv.includes('--baseline');
const wide={top:24,capsule:54,bottom:14};
const sizes=[[390,844,{top:47,capsule:80,bottom:34}],[320,568],[430,932,{top:59,capsule:93,bottom:34}],[768,1024,wide],[1024,768,wide]];
const records=[];
session(async run=>{
 for(const [w,h,inset] of sizes)for(const count of [25,6,9,16]){
  if(process.env.FIELD_QUICK&&w!==390)continue;
  await run(async function flowerStrip({page,hit,read,drag}){
   const wait=ms=>page.waitForTimeout(ms), shot=n=>page.screenshot({path:path.join(out,w+'-'+count+'-'+n+'.png')});
   await wait(480);
   const start=await read();assert.equal(start.plots.length,count);
   await shot('field');
   const camera=await page.evaluate(()=>{const l=farm().scene.lens;return [l.zoom,l.x,l.y]});
   const sample={w,h,count,camera};records.push(sample);
   if(count===25&&w===390){
    await drag([144,-255]);await wait(850);await shot('bridge');
    await page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.ready);
    await wait(810);await shot('trail');await wait(1700);await shot('ranch');
    await hit('tab0');await wait(480);
   }
   if(!before){
    await page.waitForFunction(()=>farm().hive.root.active);
    for(const zoom of [false,true]){
     if(zoom){await hit('lens-zoom');await wait(380);if(count===25)await shot('zoom');}
     const pt=await page.evaluate(()=>{
      const f=farm(),l=f.scene.lens,q=f.hive.root.position;
      const p={x:q.x*l.zoom+l.x,y:(q.y+20)*l.zoom+l.y};
      return [p.x,p.y,l.zoom,f.targetAt(p),f.hit(p)?.id,f.scene.at(p)];
     });
     sample[zoom?'zoom':'base']=pt;
     assert.equal(pt[3],'hive');assert.ok(!pt[4]&&pt[5]===null,JSON.stringify(pt));
     await drag(pt.slice(0,2));await wait(115);
     assert.ok(await page.evaluate(()=>farm().buttons.some(b=>b.id==='ranch-confirm')),JSON.stringify(pt));
     if(!zoom&&count===25)await shot('feed');
     await wait(330);await hit('ranch-cancel');await wait(380);
     assert.deepEqual((await read()).ranch,start.ranch);
    }
   }
   fs.writeFileSync(path.join(out,'fields.json'),JSON.stringify(records,null,2));
  },fixture({level:20,plots:Array(count).fill(null)}),w,h,inset);
 }
}).catch(e=>{console.error(e);process.exitCode=1});
