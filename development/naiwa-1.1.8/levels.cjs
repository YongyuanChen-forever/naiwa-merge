'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {findBrowser,serve}=require('../../tools/verify-physics-v22-balance.cjs');
const out=path.resolve(__dirname,require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'artifacts/naiwa-1.1.8'),'levels-final');
process.env.CAPTURE='levels-final';
const {open,menu}=require('./qa.cjs');
const xy=i=>[(i%4-1.5)*86,143-Math.floor(i/4)*71];
async function exercise(game,row){
 const {tap,drag,wait,page,picture,load}=game;
 const home=[-147,351];
 await load();await picture('home');
 for(const name of ['sling','star']){
  const mode=()=>page.evaluate(n=>{
    const g=qa.game.maps[n];
    return [g.atlas.visible,g.state.level,g.state.status];
  },name);
  await tap(menu[name]);await picture(name+'-atlas');
  const atlas=name==='sling'?[0,295]:[-125,-339];
  for(const level of row.width===390?[...Array(23)].map((_,i)=>i+1):[1,19,23]){
    assert.equal((await mode())[0],true);
    await tap(xy(level-1));assert.deepEqual(await mode(),[false,level,'play']);
    if(level<23)await tap(atlas);
  }
  await picture(name+'-23');await tap(home);await load();await tap(menu[name]);
  assert((await mode())[0]);await picture(name+'-resume');await tap([0,-327]);
  assert.deepEqual(await mode(),[false,23,'play']);
  if(row.width===390){
    const route=name==='sling'?require('./sling-routes.json')[22].shots:require('./star-routes.json')[22].map(chain=>chain.map(i=>[(i%5-2)*68,159-Math.floor(i/5)*68]));
    for(const move of route){await drag(move);await wait(n=>!qa.game.maps[n].busy,name);}
    assert.deepEqual(await mode(),[false,23,'won']);
    await picture(name+'-won');await tap([69,-90]);assert((await mode())[0]);
    const completion=await page.evaluate(n=>n==='star'?qa.game.maps.book.count:qa.game.maps.slingBook.won.filter(Boolean).length,name);
    assert.equal(completion,1);
    await picture(name+'-progress');
  }
  await tap(home);
 }
 assert.deepEqual(row.errors,[]);row.passed=true;
}
(async()=>{
 const {chromium,executablePath}=findBrowser(),b=await chromium.launch({executablePath,headless:true,args:['--mute-audio']});
 const {url,server}=await serve(fs.realpathSync(process.argv[2]));const rows=[];
 fs.mkdirSync(out,{recursive:true});
 try{
  for(const [width,height] of [[390,844],[320,568],[430,932]]){
    const row={width,height,pictures:{},errors:[]};rows.push(row);const g=await open(b,url,row,null);
    try{await exercise(g,row);console.log(width,'level selection PASS');}
    catch(e){await g.picture('failure');throw e;}
    finally{await g.close();}
  }
 }finally{fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(rows,null,2));await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});