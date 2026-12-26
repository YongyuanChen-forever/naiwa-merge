'use strict';
const fs=require('fs'),assert=require('node:assert/strict'),path=require('node:path');
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const folder=process.env.CAPTURE='match-'+path.basename(process.argv[2]);
const out=path.resolve(__dirname,require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'artifacts/naiwa-1.1.8'),folder);
const {open,menu}=require('./qa.cjs');
const {chromium,executablePath}=findBrowser();
async function verify(g,row){
 const {page,tap,drag,hold,release,wait,picture,frames,background}=g;
 const back=[-147,351], open=[0,-68], dual=[0,-154], go=[144,351], shot=[[0,-75],[0,52]];
 const draw=p=>[[155,85],[155,85-2*p]];
 const place=([x,y])=>[x*.85-28,y*.85];
 const read=()=>page.evaluate(()=>{
   const room=qa.game.maps.cue,s=room.active?.state;
   return {mode:room.mode,shots:s?.shots,moving:s?.moving,turn:s?.turn,hand:s?.hand,
       wins:room.active?.wins,winner:s?.winner,last:s?.last,groups:s?.groups,balls:s?.balls.map(b=>[b.x,b.y,b.potted])};
 });
 const aim=()=>page.evaluate(()=>{
   const a=qa.game.maps.cue.active;
   return {visible:qa.active(a.dial.fine.node),shots:a.state.shots,
     angle:a.locked?Math.atan2(a.locked.dx,a.locked.dy)*180/Math.PI:null};
 });
 async function ready(){
   const a=await aim();
   assert.ok(a.visible&&Number.isFinite(a.angle),'Fine control and a default shot should appear on turn start');
   return a.angle;
 }
 await g.load();await frames(2);await picture('home');
 await tap(menu.sling);await frames(5);await picture('cloud-atlas');
 assert.ok(await page.evaluate(()=>qa.game.maps.sling.atlas.visible));
 await tap([0,-327]);await picture('cloud');
 assert.ok(await page.evaluate(()=>!qa.game.maps.sling.atlas.visible&&qa.game.maps.sling.state.level===1));
 await hold([[0,-167],[0,-279]]);await picture('stretch');await release(true);
 assert.equal(await page.evaluate(()=>qa.game.maps.sling.state.shots),0);
 await tap([0,295]);assert.ok(await page.evaluate(()=>qa.game.maps.sling.atlas.visible));
 await tap(back);
 await tap(menu.cue);await picture('lobby');
 await tap([0,-304]);await picture('rules');await tap([0,-276]);await tap(dual);
 assert.equal((await read()).mode,'local');await picture('rack');
 const initial=await ready();
 const fine=async expected=>{
   const angle=await ready();
   assert.ok(Math.abs(angle-initial-expected)<1e-5,'Unexpected fine adjustment '+(angle-initial));
   assert.equal((await aim()).shots,0);
   return angle;
 };
 await tap([148,-244]);row.nudge=await fine(.1);
 await tap([-148,-244]);await fine(0);
 await drag([[0,-244],[40,-244],[80,-244]]);row.slide=await fine(1.6);
 await picture('fine-aim');
 await hold([[0,-244],[-80,-244]]);await background();await release();await fine(1.6);
 await drag([[0,-244],[-80,-244]]);await fine(0);
 await hold(shot);await background();await release();assert.equal((await read()).shots,0);
 await drag([...shot,shot[0]]);assert.equal((await read()).shots,0);
 await hold(shot);await picture('break');await release();await frames(7);
 assert.equal((await read()).shots,0);
 await tap([155,184]); await picture('spin');
 await drag([[0,4],[-21,-41]]);
 const hit=await page.evaluate(()=>qa.game.maps.cue.active.dial.spin);
 assert(hit.side<-.2&&hit.top<-.45);await picture('low');
 await tap([155,184]);await tap([-72,-155]);
 await hold(draw(80)); await picture('power');await background();await release();assert.equal((await read()).shots,0);
 await drag([...draw(60),[155,85]]);assert.equal((await read()).shots,0);
 await hold(draw(100));await release(true);assert.equal((await read()).shots,0);
 await drag(draw(100));await frames(7);
 assert.deepEqual(await aim(),{visible:false,shots:1,angle:null});
 await tap(go);const prev=await page.evaluate(()=>qa.game.maps.cue.local.state.shots);
 await frames(6);await tap(dual);assert.equal((await read()).shots,prev);
 await wait(()=>!qa.game.maps.cue.local.state.moving);await picture('scattered');
 row.opening=await read();
 assert.equal(row.opening.shots,1);assert.deepEqual(row.opening.groups,['open','open']);
 await ready();
 await drag([[0,-36],[-35,-54.3]]);await drag(draw(35));await wait(()=>!qa.game.maps.cue.local.state.moving);
 row.second=await read();await picture('groups');
 await tap(go);await tap(open);assert.equal((await read()).mode,'cpu');
 // With no touch on the cloth, the automatic direction must be usable immediately.
 await ready();await drag(draw(18));assert.equal((await read()).shots,1);
 await wait(()=>qa.game.maps.cue.cpu.state.turn===1);await picture('computer');
 await wait(()=>qa.game.maps.cue.cpu.state.shots>=2);
 await tap(back);await frames(9);await tap(menu.cue);await tap(dual);assert.deepEqual(await read(),row.second);
 await drag([[0,0],[17,0]]);await drag(draw(14));await wait(()=>!qa.game.maps.cue.local.state.moving);
 const foul=await read();row.foul=foul.last;assert.equal(foul.hand,'any');
 await tap([126,-345]);await picture('free');await tap(place([29,-172]));const pos=await read();
 await ready();
 assert(Math.hypot(pos.balls[0][0]-29,pos.balls[0][1]+172)<3);

 await tap([-142,-345]);await tap([-77,-49]);assert.equal((await read()).shots,pos.shots);
 await tap(go);await tap([0,-240]);await picture('practice');assert.equal((await read()).mode,'practice');
 await ready();await drag(draw(27));assert.equal((await aim()).shots,1);

 if(row.width===390){
   await g.load();await tap(menu.cue);await tap(dual);
   const route=require('./eight-route.json');
   row.complete=[];
   for(const action of route.shots){
     if(action.place){await tap([126,-345]);await tap(place(action.place));}
     await ready();
     const b=await read();assert.equal(b.turn,action.turn);
     await drag(action.drag);assert.equal((await read()).shots,b.shots);
     await drag(draw(action.pull));
     await wait(()=>!qa.game.maps.cue.local.state.moving);
     const z=await read();
     row.complete.push([z.last.first,z.last.pots,z.last.foul,z.turn]);
     assert.equal(z.shots,b.shots+1);
     assert.deepEqual([z.last.first,z.last.pots,z.last.foul],[action.first,action.pots,action.foul]);
     if(z.shots===route.shots.length-1)await picture('on-eight');
   }
   assert.equal((await read()).winner,route.winner);await picture('victory');
   await tap([76,-96]);const again=await read();assert.equal(again.shots,0);assert.equal(again.wins[route.winner],1);await picture('again');
   await ready();
 }
 assert.deepEqual(row.errors,[]);row.ok=true;
}
async function main(){
 const web=fs.realpathSync(process.argv[2]),{server,url}=await serve(web);
 const b=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
 fs.mkdirSync(out,{recursive:true});const rows=[];
 try{
   for(const [width,height] of [[390,844],[320,568],[430,932]]){
      const row={width,height,errors:[],pictures:{}};rows.push(row);
      const g=await open(b,url,row,null);
      try{await verify(g,row);console.log(width,'pass',row.second.groups)}
      catch(e){await g.picture('failure');throw e}
      finally{await g.close()}
   }
 }finally{fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(rows,null,2));await b.close();server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1});
