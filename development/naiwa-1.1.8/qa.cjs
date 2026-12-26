'use strict';
// node previews/naiwa-1.1.8/qa.cjs <Cocos Web Mobile export>
// All inputs traverse Chromium's touchscreen and the Cocos event dispatcher.
// Only this game's saved checkpoint is imported, before a fresh context starts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {findBrowser, serve} = require('../../tools/verify-physics-v22-balance.cjs');
const legacy = path.resolve(__dirname, '../naiwa-v353/build/web-mobile-naiwa-release-1-0-1-final');
const out = path.resolve(process.env.NAIWA_UX_WORK||path.resolve(__dirname,'../..'), 'artifacts/naiwa-1.1.8',process.env.CAPTURE||'qa');
const key = 'fruit-billion-physics-v3.naiwa-v35:save';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const mainHash = dir => sha(fs.readFileSync(path.join(dir, 'assets/main/index.js')));
const pictures = new Map();
const menu = {classic:[0,236], sling:[0,124], pool:[0,12], star:[0,-100], cue:[0,-212], farm:[0,-324]};
// Expected plot centers in IslandStage coordinates, with the camera at home.
const farmPlots = [
                      [0,64],
             [-62,26],       [62,26],
  [-124,-12],         [0,-12],        [124,-12],
             [-62,-50],      [62,-50],
                      [0,-88],
];
// A leftward bank shot now uses a rightward pull, then releases left.
const bank = [[-114,110],[-93,110],[-63,110]];
const flow = [[9,181],[12,130],[15,70],[21,13]];
const cells = (...indices) => indices.map(i=>[(i%5-2)*68,159-Math.floor(i/5)*68]);

// Read the scene without injecting test hooks into the build.
function inspect(saveKey) {
  const cc = window.engine;
  const canvas = cc.director.getScene().getChildByName('Canvas');
  const game = canvas.getComponent('NaiwaPreviewBootstrap');
  const stage = canvas.getChildByName('NaiwaPreviewStage');
  const islands = canvas.getChildByName('IslandStage');
  const active = node => node?.activeInHierarchy === true;
  const find = (name, node=canvas) => active(node) &&
    (node.name===name ? node : node.children.map(child=>find(name,child)).find(Boolean));
  function point(input) {
    const [x,y] = Array.isArray(input) ? input : [0,0];
    const node = typeof input==='string' ? find(input)
      : game.maps && game.maps.current!=='classic' ? islands : stage;
    if (!active(node)) throw Error('No visible touch space for '+input);
    const element = cc.game.canvas, rect = element.getBoundingClientRect();
    const world = node.getComponent(cc.UITransform).convertToWorldSpaceAR(new cc.Vec3(x,y,0));
    const pos = canvas.getComponent(cc.Canvas).cameraComponent.worldToScreen(world,new cc.Vec3());
    const px = rect.left+pos.x*rect.width/element.width;
    const py = rect.bottom-pos.y*rect.height/element.height;
    if (!(px>0 && px<innerWidth && py>0 && py<innerHeight))
      throw Error('Outside screen '+input+' -> '+[px,py]);
    return [px,py];
  }
  function classic() {
    const round = game.simulation?.captureRound();
    if (!round) return null;
    const {score,drops,waiting,queued,mergeCount,randomState,ended,bodies} = round;
    return {score,drops,waiting,queued,mergeCount,randomState,ended,
      pieces:bodies.map(b=>[b.id,b.rank]), id:game.round.id,
      props:game.roundProps.snapshot, best:game.saves.best, preferences:game.preferences,
      warning:game.saves.warning};
  }
  function pool() {
    const panel = game.maps?.pool, p = panel?.pool;
    if (!p) return null;
    const {shots,score,hearts,moving,chain,laughs,evo} = p;
    return {shots,score,hearts,moving,chain,laughs,mode:panel.mode,charge:evo.charge,
      owned:[...evo.owned], options:[...evo.options], picker:panel.panel.visible,
      board:p.balls.map(b=>[b.id,b.rank,b.x,b.y,b.vx,b.vy])};
  }
  function star() {
    const s = game.maps?.star?.state;
    if (!s) return null;
    return {level:s.level,board:[...s.board],stars:[...s.stars],ice:[...s.ice],comets:[...s.comets],moves:s.moves,score:s.score,status:s.status};
  }
  window.qa = {game, point, classic, pool, star, active, stage, find,
    raw:()=>localStorage.getItem(saveKey),
    bg:()=>cc.game.emit(cc.Game.EVENT_HIDE), fg:()=>cc.game.emit(cc.Game.EVENT_SHOW)};
  return {pixels:[cc.game.canvas.width,cc.game.canvas.height],dpr:devicePixelRatio,
    box2d:!!(cc.PhysicsSystem2D.PHYSICS_BOX2D || cc.PhysicsSystem2D.PHYSICS_BOX2D_WASM)};
}

async function open(browser,url,row,saved,farmCheckpoint) {
  // Seed a disposable browser context once. A subsequent reload must use what the game wrote.
  const localStorage=[];
  if(saved)localStorage.push({name:key,value:saved});
  if(farmCheckpoint)localStorage.push({name:'naiwa.garden.local:save',value:farmCheckpoint});
  const {width,height} = row;
  const context = await browser.newContext({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true,
    storageState:localStorage.length ? {cookies:[],origins:[{origin:url,localStorage}]} : undefined});
  const page = await context.newPage(), client = await context.newCDPSession(page);
  page.on('pageerror',e=>row.errors.push(e.message));
  page.on('response',r=>{
    if(r.status()>=400 && !r.url().endsWith('/favicon.ico'))row.errors.push(r.status()+' '+new URL(r.url()).pathname);
  });
  await page.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.abort());
  const wait = (fn,arg) => page.waitForFunction(fn,arg,{timeout:12000});
  const read = name => page.evaluate(name=>qa[name](),name);
  async function load() {
    await page.goto(url);
    await wait(()=>!!window.System?.import);
    await page.evaluate(async()=>{window.engine=await System.import('cc')});
    await wait(()=>{
      const app=engine.director.getScene()?.getChildByName('Canvas')?.getComponent('NaiwaPreviewBootstrap');
      return !!app?.simulation && !app.startup;
    });
    row.geometry=await page.evaluate(inspect,key);
    assert(row.geometry.box2d,'Expected real Box2D');
    await frames(2);
  }
  const frames = n => page.evaluate(async n=>{
    for(let i=0;i<n;i++)await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
  },n);
  const send=(type,pos)=>client.send('Input.dispatchTouchEvent',{type,
    touchPoints:pos?[{x:pos[0],y:pos[1],id:1}]:[]});
  async function hold(points) {
    const [first,...rest]=await page.evaluate(ps=>ps.map(qa.point),points);
    await send('touchStart',first);
    for(const point of rest)await send('touchMove',point);
    await frames(2);
  }
  async function release(cancel=false) {
    await send(cancel?'touchCancel':'touchEnd');
    await frames(2);
  }
  const drag=async ps=>{await hold(ps); await release()};
  const tap=p=>drag([p]);
  async function picture(tag) {
    const bytes=await page.screenshot();
    const hash=sha(bytes);
    const name=pictures.get(hash) || width+'-'+tag+'.png';
    if(!pictures.has(hash)) {
      pictures.set(hash,name);
      fs.writeFileSync(path.join(out,name),bytes);
    }
    row.pictures[tag]=name;
  }
  async function background() {
    await page.evaluate(()=>qa.bg());
    await frames(4);
    await page.evaluate(()=>qa.fg());
    await frames(2);
  }
  return {page,wait,read,load,frames,hold,release,drag,tap,picture,background,close:()=>context.close()};
}

function compareSave(state,raw) {
  const {data}=JSON.parse(raw), {round}=data, b=round.physics;
  assert.deepEqual(state,{
    score:b.score,drops:b.drops,waiting:b.waiting,queued:b.queued,mergeCount:b.mergeCount,
    randomState:b.randomState,ended:false,pieces:b.bodies.map(p=>[p.id,p.rank]),id:round.p2.id,
    props:round.props,best:data.best,preferences:data.preferences,warning:'',
  },'Restored checkpoint differs from stored game');
}

async function drop(game,x) {
  const before=await game.read('classic');
  assert(before.waiting,'Expected a ready character');
  const time=await game.page.evaluate(()=>qa.game.simulation.captureRound().elapsed);
  await game.drag([[0,100],[x/2,40],[x,10]]);
  await game.wait(({time,drops})=>{
    const s=qa.game.simulation.captureRound();
    return s && s.drops===drops+1 && s.waiting && s.elapsed>time+1.6 && s.bodies.every(b=>b.entered);
  },{time,drops:before.drops});
  const after=await game.read('classic');
  assert.equal(after.drops,before.drops+1);
  return after;
}

async function oldCheckpoint(browser,row) {
  const service=await serve(legacy);
  const game=await open(browser,service.url,row);
  try {
    await game.load();
    await game.tap('SettingsButton');
    await game.tap('VibrationToggle');
    await game.wait(()=>!qa.game.preferences.vibration);
    await game.tap('CloseSettingsButton');
    let state=await game.read('classic');
    // Ranks 1, 2, 3 each have a lane. A matching pair must appear in four drops.
    while(!state.mergeCount && state.drops<4) {
      if(!state.props.swap.used && state.waiting!==state.queued) {
        await game.tap('SwapButton');
        await game.wait(()=>qa.game.roundProps.snapshot.swap.used===1);
        state=await game.read('classic');
      }
      state=await drop(game,[-120,-48,24][state.waiting-1]);
    }
    assert(state.mergeCount>0 && Number(state.score)>0 && state.pieces.length>0);
    await game.background();
    const raw=await game.read('raw');
    compareSave(state,raw);
    row.beforeImport=state;
    row.sha256=sha(raw);
    assert.deepEqual(row.errors,[]);
    return raw;
  } finally {
    await game.close();
    service.server.close();
  }
}

// Every visit checks the rendered roots as well as the controller and physics.
async function exercise(game,row,saved) {
  const {page,read,tap,hold,drag,release,wait,picture,frames,background}=game;
  let here='home';
  row.transitions=[];
  async function inspectMap(id) {
    const result=await page.evaluate(()=>{
      const m=qa.game.maps;
      return [m.current,m.mainOpacity.opacity,qa.active(m.islands.root),qa.active(m.beach),
        qa.active(m.sky),qa.active(m.billiards),qa.active(m.clouds),qa.active(m.garden),qa.active(m.altBack),qa.game.simulation.suspended,
        !!qa.find('FriendsButton'),!!qa.find('P2RewardOffer')];
    });
    assert.deepEqual(result,[id,id==='classic'?255:0,id==='home',id==='pool',id==='star',
      id==='cue',id==='sling',id==='farm',id!=='home'&&id!=='classic',id!=='classic',false,false],'Exclusive screen, physics and 1.1.8 feature flags');
  }
  async function visit(id) {
    assert.equal(here==='home',id!=='home');
    await tap(here==='home'?menu[id]:here==='classic'?[49,458]:[-147,here==='pool'?356:351]);
    await inspectMap(id);
    if(id==='home')assert.equal(await page.evaluate(()=>qa.game.audio.music.clip),null);
    else {
      await wait(n=>qa.game.audio.musicKey===n&&qa.game.audio.music.clip!==null,id);
      const track=await page.evaluate(()=>{const a=qa.game.audio;return {name:a.music.clip.name,duration:a.music.clip.getDuration(),loop:a.music.loop,requested:a.musicRequested,enabled:a.musicEnabled};});
      row.tracks=row.tracks||{};row.tracks[id]=track;
      assert(track.loop&&track.enabled===track.requested);
    }
    if(id==='star'||id==='sling'){
      assert(await page.evaluate(n=>qa.game.maps[n].atlas.visible,id));
      if(!row.transitions.includes(id))await picture(id+'-select');
      await tap([0,-327]);
      assert(!(await page.evaluate(n=>qa.game.maps[n].atlas.visible,id)));
    }
    row.transitions.push(id);
    here=id;
  }
  async function interrupted(points,kind) {
    await hold(points);
    assert(await page.evaluate(()=>!!(qa.game.maps.gesture||qa.game.maps.target)),'Gesture must start');
    if(kind==='hide')await background();
    await release(kind==='cancel');
    assert(await page.evaluate(()=>!qa.game.maps.gesture&&!qa.game.maps.target),'Gesture remains active');
    await inspectMap(here);
  }
  const frozen=()=>page.evaluate(()=>qa.game.simulation.captureRound());
  const audio=()=>page.evaluate(()=>[qa.game.audio.musicEnabled,qa.game.audio.effectsEnabled]);
  const settled=async n=>{
    await wait(n=>qa.pool().shots===n&&!qa.pool().moving,n);
    return read('pool');
  };
  async function linkRoute(paths,status) {
    const before=await read('star');
    for(const indices of paths) {
      await drag(cells(...indices));
      await wait(()=>!qa.game.maps.star.busy);
    }
    const after=await read('star');
    assert.equal(after.moves,before.moves-paths.length,'Each drag should use one turn');
    assert.equal(after.status,status);
    const actors=await page.evaluate(()=>{
      const star=qa.game.maps.star;
      return [star.theme.live.size,new Set(star.actors.map(a=>a.holder)).size,
        star.actors.every((a,i)=>a.rank===star.state.board[i] && qa.active(a.portrait))];
    });
    assert.deepEqual(actors,[30,30,true],'Star board leaked or duplicated a portrait');
    return after;
  }
  await game.load();
  await inspectMap('home');
  if(saved) {
    compareSave(await read('classic'),saved);
    assert.equal(await read('raw'),saved,'Menu rewrote old checkpoint');
    const oldBodies=JSON.parse(saved).data.round.physics.bodies;
    const restored=(await frozen()).bodies;
    row.maxRestoreDrift=Math.max(...oldBodies.map((b,i)=>Math.hypot(b.x-restored[i].x,b.y-restored[i].y)));
    assert(row.maxRestoreDrift<1,'Body coordinates changed during import');
  } else {
    assert.equal((await read('classic')).drops,0);
    assert.equal(await read('raw'),null);
  }
  await picture('home');
  await interrupted([menu.pool],'hide');
  await drag([menu.classic,menu.star]);
  await inspectMap('home');
  await visit('classic');
  const opening=row.opening=await read('classic');
  if(saved)compareSave(opening,saved);
  await interrupted([[-5,80],[35,80]],'cancel');
  await interrupted([[15,80],[80,80]],'hide');
  assert.deepEqual(await read('classic'),opening,'Cancelled classic drop');
  await tap('SettingsButton');
  assert(await page.evaluate(()=>qa.game.openDialog==='settings'&&!qa.active(qa.game.maps.classicBack)));
  await tap('CloseSettingsButton');
  await tap('AlbumButton');
  assert(await page.evaluate(()=>qa.game.openDialog==='album'&&!qa.active(qa.game.maps.classicBack)));
  await tap('CloseAlbumButton');
  assert.equal(await page.evaluate(()=>qa.game.openDialog),null);
  const played=row.classic=await drop(game,115);
  await picture('classic');
  await visit('home');
  const heldRound=await frozen(), heldRaw=await read('raw');
  compareSave(played,heldRaw);

  await visit('pool');
  const fresh=await read('pool');
  assert.deepEqual([fresh.shots,fresh.hearts,fresh.score,fresh.charge],[0,3,0,0]);
  await wait(()=>[...qa.game.maps.pool.hud.swimmers.values()].every(s=>s.fade.opacity===255&&s.birth>=.18));
  await frames(2);
  await picture('pool');
  await interrupted(bank,'hide');
  await interrupted(bank,'cancel');
  assert.deepEqual(await read('pool'),fresh,'Cancelled bank shot');
  await drag(bank);
  if(row.width===390) {
    await visit('home');
    const rolling=await read('pool');
    assert(rolling.moving,'Left pool before stopping');
    await frames(12);
    assert.deepEqual(await read('pool'),rolling,'Pool advanced under home');
    await visit('pool');
  }
  const charge=await settled(1);
  assert.deepEqual([charge.chain,charge.score,charge.charge,charge.hearts],[3,95,3,3]);
  await tap([90,-313]);
  assert.equal((await read('pool')).mode,1);
  await interrupted(flow,'hide');
  assert.equal((await read('pool')).charge,3,'Interrupted flow spent charge');
  if((await read('pool')).mode!==1)await tap([90,-313]);
  await drag(flow);
  const spent=await settled(2);
  assert.deepEqual([spent.mode,spent.charge,spent.hearts],[0,0,3]);
  assert(spent.score>charge.score);
  const [,,x,y]=spent.board.find(b=>b[1]===8);
  await drag([[x,y],[x+16,y-12]]);
  await settled(3);
  await wait(()=>qa.pool().picker);
  const offered=await read('pool');
  assert.equal(new Set(offered.options).size,3);
  if(row.width===390)await picture('pick');
  await interrupted([[0,101]],'hide');
  assert.deepEqual(await read('pool'),offered,'Interrupted skill choice changed pool');
  const choice={320:0,390:1,430:2}[row.width];
  await tap([0,101-choice*109]);
  const chosen=await read('pool');
  assert.deepEqual(chosen,{...offered,picker:false,options:[],owned:[offered.options[choice]]});
  row.pool={bankScore:charge.score,charge:charge.charge,flowScore:spent.score,shots:chosen.shots,
    options:offered.options,chosen:chosen.owned};
  await tap([36,356]);
  assert(await page.evaluate(()=>qa.game.maps.pool.theme.isOcean&&!qa.game.theme.isOcean),
    'Switching pool team changed classic team');
  await tap([92,356]);
  assert.deepEqual(await audio(),[false,false]);
  await visit('home');

  await visit('star');
  const start=await read('star');
  assert.deepEqual([start.level,start.moves,start.board.length,start.score,start.stars.length],[1,6,30,0,5]);
  await picture('star');
  await tap([-125,-339]);await picture('atlas');
  await tap([43,-212]);
  assert.equal((await read('star')).level,23);
  await tap([-125,-339]);await tap([-129,143]);
  await tap([117,-339]);
  assert.deepEqual(await read('star'),start,'Hint played a move');
  await interrupted(cells(6,7,13,18),'hide');
  await interrupted(cells(6,7,13),'cancel');
  await drag(cells(6,7,6));
  assert.deepEqual(await read('star'),start,'Cancelled or retracted path');
  await hold(cells(6,7,13,18));
  assert.deepEqual(await page.evaluate(()=>[...qa.game.maps.star.path]),[6,7,13,18]);
  await picture('star-link');
  await release();
  await wait(()=>!qa.game.maps.star.busy);
  const first=row.star=await read('star');
  assert.deepEqual([first.moves,first.stars,first.score,first.board[18]],[5,[8,12,21],340,4]);
  if(row.width===390)await picture('star-play');
  await visit('home');
  assert.deepEqual(await frozen(),heldRound,'Inactive Box2D changed');
  assert.equal(await read('raw'),heldRaw,'Other maps rewrote classic checkpoint');
  assert.deepEqual(await read('pool'),chosen,'Star input reached pool');

  // Once all three concrete controllers exist, revisit each and compare state.
  row.roundTrips=row.width===390?4:1;
  for(let i=0;i<row.roundTrips;i++){
    for(const [id,prior] of [['classic',played],['pool',chosen],['star',first]]){
      await visit(id);
      assert.deepEqual(await read(id),prior,id+' lost progress on revisit');
      if(id==='pool')assert.deepEqual(await audio(),[false,false],'Pool mute lost on revisit');
      if(id==='classic')assert.deepEqual(await audio(),[true,true],'Pool mute changed classic preferences');
      await visit('home');
    }
  }
  await visit('classic');
  row.continued=await drop(game,-5);
  assert.equal(row.continued.drops,played.drops+1);
  await visit('home');
  assert.deepEqual(await read('pool'),chosen);
  assert.deepEqual(await read('star'),first);
  const last=await read('raw');
  compareSave(row.continued,last);
  await visit('star');
  row.won=await linkRoute([[2,8,9,14],[2,6,11,17]],'won');
  assert.deepEqual([row.won.moves,row.won.stars,row.won.status],[3,[],'won']);
  if(row.width===390)await picture('star-won');
  await tap([69,-90]);
  await wait(()=>qa.star().level===2);

  const routes=require('./star-routes.json');
  const resume=async id=>{await game.load();here='home';await inspectMap('home');await visit(id);};
  const restarted=await linkRoute([routes[1][0]],'play');
  await resume('star');
  assert.deepEqual(await read('star'),restarted,'relaunch lost board');
  await tap([-125,-339]);await tap([-129,143]);assert.deepEqual(await read('star'),start);
  await tap([-125,-339]);await tap([-43,143]);assert.deepEqual(await read('star'),restarted);
  row.resume=true;
  const cueRoutes=require('./cue-routes.json');
  await visit('home');await visit('cue');await frames(8);await picture('hall');await tap([0,-240]);await frames(4);
  await picture('cue');
  await interrupted(cueRoutes[0].shots[0],'cancel');
  await interrupted(cueRoutes[0].shots[0],'hide');
  assert.equal(await page.evaluate(()=>qa.game.maps.cue.practice.state.shots),0);
  await hold(cueRoutes[0].shots[0]);await picture('cue-aim');await release();
  await hold([[155,85],[155,-115]]);await release();
  await wait(()=>qa.game.maps.cue.practice.dialog);
  await picture('cue-win');
  assert.equal(await page.evaluate(()=>qa.game.maps.cue.practice.state.status),'won');
  await resume('cue');await tap([0,-240]);
  assert.equal(await page.evaluate(()=>qa.game.maps.cue.practice.state.level),2);
  if(row.width===390){
    row.racks=[100];
    for(const r of cueRoutes.slice(1)){
      for(const shot of r.shots){
        await hold(shot);
        if([3,4].includes(r.level))await picture('cue-'+r.level);
        await release();
        await hold([[155,85],[155,-115]]);await release();
        await wait(()=>!qa.game.maps.cue.practice.busy);
      }
      const result=await page.evaluate(()=>{const c=qa.game.maps.cue.practice;return [c.state.status,c.state.score,c.state.shots,c.state.best];});
      assert.equal(result[0],'won','missed cue rack '+r.level);
      assert.equal(result[2],r.shots.length);row.racks.push(result[1]);
      if(r.level===4)await picture('double');
      if(r.level<5)await tap([69,-90]);
    }
  }
  await visit('home');await visit('star');assert.deepEqual(await read('star'),restarted);
  if(row.width===390){
    row.nextLevels=[];
    for(let level=2;level<=23;level++){
      const moves=routes[level-1].slice(level===2?1:0);
      if([7,13,16,18].includes(level)){
        await picture('level-'+level);
        const path=moves.shift();await hold(cells(...path));await picture('chain-'+level);
        await release();await wait(()=>!qa.game.maps.star.busy);
        const gameState=await read('star');
        if(level===7)assert(!gameState.ice.includes(7));
        if(level===13)assert([5,7,9].every(i=>!gameState.stars.includes(i)));
        await resume('star');assert.deepEqual(await read('star'),gameState);
      }
      const win=await linkRoute(moves,'won');assert.equal(win.level,level);
      row.nextLevels.push({level,score:win.score,moves:win.moves});
      if(level===23)await picture('star-final');
      await tap([69,-90]);
      if(level<23)await wait(n=>qa.star().level===n,level+1);
    }
    assert.equal(await page.evaluate(()=>qa.game.maps.book.count),23);
    await picture('all-stars');
    await tap([-129,143]);assert.deepEqual(await read('star'),start);
    const loss=await linkRoute([[0,5],[1,5],[0,5],[3,9],[4,9],[5,10]],'lost');
    row.loss={moves:loss.moves,status:loss.status,stars:loss.stars};
    await tap([0,-90]);assert.deepEqual(await read('star'),start);
    await resume('star');assert.equal(await page.evaluate(()=>qa.game.maps.book.count),23);
  }
  await visit('home');await visit('sling');
  await tap([0,295]);await tap([43,-212]);
  assert.equal(await page.evaluate(()=>qa.game.maps.sling.state.level),23);
  await tap([0,295]);await tap([-129,143]);
  const sky=require('./sling-routes.json');
  await interrupted(sky[0].shots[0],'cancel');
  await interrupted(sky[0].shots[0],'hide');
  assert.equal(await page.evaluate(()=>qa.game.maps.sling.state.shots),0);
  row.sky=[];
  for(const level of sky){
    const i=level.level;
    if(i===1||i===4||i===6||i>=13)await picture('sky-'+i);
    for(const [k,coords] of level.shots.entries()){
      await hold(coords);if(k===0&&(i===1||i===4))await picture('pull-'+i);
      await release();
      await wait(()=>!qa.game.maps.sling.busy);
    }
    const s=await page.evaluate(()=>{const g=qa.game.maps.sling;return [g.state.level,g.state.status,g.state.shots,g.dialog]});
    row.sky.push(s);
    assert.deepEqual(s,[i,'won',level.shots.length,true]);
    if(i===1){await resume('sling');assert.equal(await page.evaluate(()=>qa.game.maps.sling.state.level),2);}
    else if(i<sky.length)await tap([69,-90]);else await picture('sky-final');
  }
  assert.equal(await page.evaluate(()=>qa.game.maps.slingBook.won.filter(Boolean).length),23);
  await visit('home');await visit('farm');await wait(()=>qa.game.maps.farm.scene.ready);await picture('garden');
  const local=()=>page.evaluate(()=>qa.game.maps.farm.local.data.self);
  const planted=await local();assert.equal(planted.plots[0],null);
  await interrupted([farmPlots[0]],'cancel');assert.deepEqual(await local(),planted);
  await interrupted([farmPlots[0]],'hide');assert.deepEqual(await local(),planted);
  await tap(farmPlots[0]);await tap(farmPlots[0]);await picture('tend');
  await tap([-112,-251]);assert((await local()).plots[0].wet);
  await tap([-73,-337]);await picture('shop');await tap([114,99]);
  await tap(farmPlots[1]);assert.equal((await local()).plots[1].crop,1);
  await tap([73,-337]);await picture('neighbors');await tap([102,96]);await picture('visit');
  await tap(farmPlots[0]);await tap(farmPlots[0]);assert.equal((await local()).stock[0],1);
  await tap([0,-338]);await tap([0,-337]);await picture('stock');await tap([114,74]);
  assert.equal((await local()).stock[0],1,'First touch must protect reserved carrots');
  await tap([114,74]);
  const sold=await local();assert.equal(sold.stock[0],0);assert.equal(sold.coins,42);
  await tap([146,-337]);await tap([0,133]);await picture('diary');
  const savedFarm=await local();
  await resume('farm');assert.deepEqual(await local(),savedFarm);row.farm=savedFarm;
  assert.equal(new Set(Object.values(row.tracks).map(t=>t.name)).size,6,'six tracks');
  await visit('home');
  assert.equal(await read('raw'),last);
  await game.load();
  await inspectMap('home');
  await visit('classic');
  row.reloaded=await read('classic');
  assert.deepEqual(row.reloaded,row.continued,'Reload did not preserve the resumed session');
  assert.deepEqual(row.errors,[]);
}

async function main() {
  assert(process.argv[2],'node qa.cjs <Cocos Web build>');
  const build=fs.realpathSync(process.argv[2]);
  fs.mkdirSync(out,{recursive:true});
  const {chromium,executablePath}=findBrowser();
  const browser=await chromium.launch({executablePath,headless:true,
    args:['--mute-audio','--disable-background-networking','--disable-background-timer-throttling']});
  const report={started:new Date().toISOString(),browser:'Chromium '+browser.version(),node:process.version,
    scriptHash:sha(fs.readFileSync(__filename)),legacy:{width:390,height:844,pictures:{},errors:[]},
    command:'node previews/naiwa-1.1.8/qa.cjs '+path.relative(path.resolve(__dirname,'../..'),build),
    build:path.basename(build),views:[],source:'Headless Cocos Web, CDP touch input, Cocos hide/show events'};
  let service;
  try {
    report.mainHash=mainHash(build);
    report.legacy.mainHash=mainHash(legacy);
    const saved=await oldCheckpoint(browser,report.legacy);
    service=await serve(build);
    for(const [width,height] of [[390,844],[320,568],[430,932]]){
      const row={width,height,errors:[],pictures:{},imported:width===390};
      report.views.push(row);
      const game=await open(browser,service.url,row,row.imported?saved:null);
      try {
        await exercise(game,row,row.imported?saved:null);
        row.passed=true;
        console.log(width,height,'PASS',row.transitions.length,'transitions, drops',row.reloaded.drops,
          'skill',row.pool.chosen,'star',row.won.status);
      } catch(e) {
        await game.picture('failed').catch(()=>{});
        row.failure=await game.page.evaluate(()=>({map:qa.game.maps.current,classic:qa.classic(),
          pool:qa.pool(),star:qa.star()})).catch(()=>null);
        throw e;
      } finally {
        await game.close();
      }
    }
    assert.equal(mainHash(build),report.mainHash,'Build changed during tests');
    assert.equal(sha(fs.readFileSync(__filename)),report.scriptHash,'Test changed while running');
    report.passed=true;
  } catch(e) {
    report.error=String(e.stack||e).slice(0,1600);
    throw e;
  } finally {
    report.finished=new Date().toISOString();
    report.screenshots=Object.fromEntries([...pictures].map(([hash,name])=>[name,hash]));
    fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(report,null,2)+'\n');
    await browser.close();
    service?.server.close();
  }
}
module.exports={open,menu,farmPlots};
if(require.main===module)main().catch(e=>{console.error(e.stack||e);process.exitCode=1});
