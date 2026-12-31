'use strict';
// Real Cocos Web touch paths, disposable storage only. Pass --before for the 1.1.19 export.
const {serve, save, exercise, epoch, key} = require('./test-farm-touch.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const short=process.argv.includes('--short');
const record=process.argv.includes('--record')||short;
const before = process.argv.includes('--before');
const root = fs.realpathSync(process.argv[2]);
const dir = process.env.FARM_SHOTS = path.join(process.env.FARM_SHOTS || 'screenshots/yard-120', before ? 'before' : short?'short':'after');
fs.mkdirSync(dir, {recursive:true});
const sizes = [[390,844,47,80,34],[320,568,20,48,10],[430,932,59,92,34],[768,1024,38,68,20],[1024,768,38,68,20]];
const history = [];
const fixture = picnic => save(9,{level:7, orders:2, picnic, coins:460, stock:[14,14,14,14,14,14],
    ticket:{id:2,i:2,qty:5,price:75}});
async function main(){
    assert.ok(!process.env.FARM_CASES);
    const {chromium} = require(process.env.V2_PLAYWRIGHT);
    const {server,origin} = await serve(root);
    let browser;
    try{
        browser = await chromium.launch({executablePath:process.env.V2_CHROME,headless:true,args:['--mute-audio']});
        for(const [w,h,top,capsule,bottom] of sizes){
            if(short&&w!==390)continue;
            if(process.env.YARD_WIDTHS&&!process.env.YARD_WIDTHS.split(',').includes(String(w)))continue;
            for(const stage of short?[1]:[3,0,1]){
                const saved=fixture(stage),hash=createHash('sha256').update(saved).digest('hex');
                const log={w,h,stage,hash};history.push(log);
                await exercise(browser,origin,w,h,saved,async function riverside(api){
                    const {page,hit,capture,read}=api;
                    const start=await read();
                    assert.equal(start.picnic,stage);
                    await hit('sign-yard');
                    await page.waitForFunction(()=>farm().page==='yard');
                    await capture('arrival-'+stage);
                    assert.deepEqual(await read(),start);
                    if(!before)await inspect(api,log);
                    assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).data.self,key),await read());
                },{top,capsule,bottom},epoch);
                fs.writeFileSync(path.join(dir,'visits.json'),JSON.stringify(history,null,2));
            }
        }
    }finally{await browser?.close();server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});

async function startMovie(page){
    await page.evaluate(()=>{
        const chunks=[];
        const stream=engine.game.canvas.captureStream(24);
        const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:4500000});
        recorder.ondataavailable=e=>chunks.push(e.data);
        const done=new Promise(resolve=>recorder.onstop=async()=>{
            const blob=new Blob(chunks,{type:'video/webm'});
            const reader=new FileReader();
            reader.onload=()=>resolve(reader.result.split(',')[1]);
            reader.readAsDataURL(blob);
        });
        window.finishMovie=()=>{recorder.stop();stream.getTracks().forEach(t=>t.stop());return done;};
        recorder.start(500);
    });
}
async function stopMovie(page,name){
    const video=await page.evaluate(()=>finishMovie());
    const file=path.join(dir,name);
    fs.writeFileSync(file+'.webm',Buffer.from(video,'base64'));
    require('node:child_process').execFileSync('ffmpeg',['-loglevel','error','-y','-i',file+'.webm','-vf',
        'fps=24,scale=trunc(iw/2)*2:trunc(ih/2)*2','-c:v','libx264','-preset','veryfast','-crf','17','-movflags','+faststart','-pix_fmt','yuv420p',file+'.mp4']);
}
async function inspect(api,log){
    const {page,hit,capture,read,drag}=api;
    const {stage,w}=log;
    const ids=()=>page.evaluate(()=>farm().buttons.map(b=>b.id));
    const names=await ids();
    assert.equal(await page.evaluate(()=>farm().spot),-1);
    assert.equal(names.filter(id=>id.startsWith('yard-friend-')).length,stage);
    assert.ok(!names.some(id=>id.startsWith('sample')||id.startsWith('tab')));
    if(short){
        const start=await read();
        await startMovie(page);
        await page.waitForTimeout(2350);
        await hit('yard-friend-0');
        await page.waitForTimeout(550);
        await capture('hello');
        await page.waitForTimeout(840);
        await hit('yard-object-0');await hit('sample01');await capture('trial');
        await page.waitForTimeout(600);await drag([0,189]);
        await page.waitForTimeout(600);
        await stopMovie(page,'rabbit');
        assert.deepEqual(await read(),start);
        return;
    }
    await full(api,log);
}

async function full({page,hit,capture,read,drag,button},log){
    const {w,stage}=log,film=record&&w===390&&stage===3;
    const start=await read();
    const baseline=path.join(dir,'../before/visits.json');
    if(fs.existsSync(baseline)){
        const pair=JSON.parse(fs.readFileSync(baseline,'utf8')).find(b=>b.stage===stage&&b.w===w);
        assert.equal(pair?.hash,log.hash,'matched 1.1.19 fixture');
    }
    const backup=await page.evaluate(()=>localStorage.getItem('naiwa.garden.local:before-120'));
    assert.equal(createHash('sha256').update(backup).digest('hex'),log.hash);
    const last=()=>page.evaluate(()=>[farm().spot,farm().album.small.cloth,...farm().album.worldDecor.last]);
    const view=()=>page.evaluate(()=>farm().page);
    const verify=()=>page.evaluate(()=>farm().buttons.filter(b=>b.id.startsWith('yard-')).map(b=>({
        id:b.id,x:b.x,y:b.y,w:b.w,h:b.h,active:farm().buttons.find(q=>Math.abs(b.x-q.x)<=q.w/2&&Math.abs(b.y-q.y)<=q.h/2).id
    })));
    log.targets=await verify();
    for(const b of log.targets)assert.equal(b.id,b.active);
    const wait=ms=>page.waitForTimeout(ms);
    const pose=()=>page.evaluate(()=>farm().album.small.walkers.map(w=>({
        x:w.root.position.x,y:w.root.position.y,jump:w.jump,dip:w.dip,moving:w.moving,
        tail:w.rig.tail.s,head:w.rig.head.s,ear:w.rig.l.s,foot:w.rig.legs[0].s,reaction:w.reaction,
        paw:w.rig.paw.s,visible:w.root.activeInHierarchy,ring:!!w.ripple?.active})));
    assert.deepEqual(await last(),[-1,...[0,1,2].map(i=>i<stage?0:-1)]);
    assert.deepEqual((await pose()).map(a=>a.visible),[stage>=1,stage>=2,stage>=3]);
    if(stage<3){
        if(!stage){
            await hit('yard-invite');assert.equal(await view(),'picnic');
            await hit('tab0');await hit('sign-yard');
            assert.equal(await view(),'yard');
        }
        await hit('yard-object-2');await hit('sample22');
        assert.equal((await last())[3],2);
        await capture('locked-'+stage);
        assert.ok(await page.evaluate(n=>farm().labels.some(l=>l.node.active&&l.string==='再做 '+n+' 道菜'),3-stage));
        await drag([0,210]);assert.equal((await last())[3],-1);
        assert.deepEqual(await read(),start);
        return;
    }
    if(film){
        await startMovie(page);
        const began=Date.now(),track=[];
        for(let i=0;i<61;i++){
            await wait(Math.max(0,began+250*i-Date.now()));
            track.push({t:Date.now()-began,poses:await pose()});
        }
        fs.writeFileSync(path.join(dir,'walk.json'),JSON.stringify(track,null,2));
        log.travel=track[0].poses.map((_,i)=>{
            const route=track.map(s=>s.poses[i]);
            const range=field=>Math.max(...route.map(p=>p[field]))-Math.min(...route.map(p=>p[field]));
            return {dx:range('x'),dy:range('y'),head:range('head'),feet:range('foot'),tail:range('tail'),jump:range('jump')};
        });
        assert.ok(log.travel.every(a=>a.dx>25));
        assert.ok(log.travel[0].feet>.1&&log.travel[1].tail>.2&&log.travel[2].jump>5);
    }
    for(let i=0;i<3;i++){
        await hit('yard-friend-'+i);
        assert.ok((await pose())[i].reaction>=0,'did not respond '+i);
        if(film)await wait(880);
    }
    await hit('yard-meals');
    assert.equal(await view(),'meals');
    await hit('meals-take-0');
    const accepted=await read();
    assert.equal(accepted.yard.done,false);
    await hit('meals-serve');
    const served=await read();
    assert.equal(served.yard.done,true);
    assert.equal(served.yard.made,1);
    assert.ok(served.coins>start.coins);
    log.meal=[start.coins,served.coins];
    await page.waitForFunction(()=>farm().album.small.toast>=1.9,null,{timeout:7500});
    await capture('supper');
    assert.ok((await pose()).every(p=>p.visible));
    await page.waitForFunction(()=>farm().album.small.toast<0,null,{timeout:8000});
    if(film)await wait(850);
    await hit('meal-toast');
    assert.ok(await page.evaluate(()=>farm().album.small.toast>=0));
    if(film){await wait(1450);await stopMovie(page,'friends');}
    assert.deepEqual(await read(),served);
    await drag([146,175]);
    assert.ok(await page.evaluate(()=>farm().album.small.toast<0));
    for(let i=0;i<3;i++){
        await hit('yard-friend-'+i);
        assert.ok((await pose())[i].reaction>=0);
    }
    await hit('meals-yard');
    assert.equal(await view(),'yard');
    assert.deepEqual(await last(),[-1,0,0,0]);
    if(film)await startMovie(page);
    const costs=[28,38,48];
    log.transactions=[];
    for(let i=0;i<3;i++){
        const prev=await read();
        await hit('yard-object-'+i);
        await hit('sample'+i+'1');
        assert.equal((await last())[i+1],1);
        await capture('trial-'+i);
        await drag([0,217]);
        assert.equal((await last())[i+1],0);
        assert.deepEqual(await read(),prev);
        await hit('yard-object-'+i);
        await hit('sample'+i+'1');
        const buy=await button('preview-style-'+i+'-1');
        await drag(buy);await drag(buy);
        assert.deepEqual(await read(),prev);
        const pay=await button('buy-style-'+i+'-1');
        assert.ok(Math.abs(pay[1]-buy[1])>60);
        await capture('confirm-'+i);
        await hit('cancel-style');
        await wait(350);
        await drag(buy);
        await drag(pay);await drag(pay);
        const next=await read();
        assert.equal(next.coins,prev.coins-costs[i]);
        assert.equal(next.yard.styles[i],1);
        await wait(350);
        await hit('sample'+i+'0');await hit('wear-'+i+'-0');
        const swapped=await read();
        assert.equal(swapped.coins,next.coins);
        assert.equal(swapped.yard.styles[i],0);
        log.transactions.push({i,before:prev.coins,after:next.coins,mask:swapped.yard.owned[i]});
        await drag([0,217]);
    }
    if(film)await stopMovie(page,'try-on');
    await hit('yard-plate');assert.equal(await view(),'yard');
    // The old [0,181] tap crosses the walking frog on the new bridge.
    // Verify a real tap on unoccupied lawn, outside the picnic and the three actors.
    const clear=await page.evaluate(()=>{
        const f=farm(),point=f.hive?[0,-242]:[0,181];
        const hit=f.buttons.find(b=>Math.abs(b.x-point[0])<=b.w/2&&Math.abs(b.y-point[1])<=b.h/2);
        return {point,id:hit?.id};
    });
    assert.equal(clear.id,'modal-out');
    assert.ok(await page.evaluate(()=>farm().album.small.toast>=0));
    await drag(clear.point);assert.ok(await page.evaluate(()=>farm().album.small.toast<0));
    await hit('yard-basket');assert.equal(await view(),'picnic');
    await hit('album-play');
    await page.waitForFunction(()=>farm().album.overlay.active&&farm().touring);
    await capture('album');
    await drag([0,0]);
    assert.equal(await view(),'picnic');
    await hit('tab0');
    await hit('settings');await hit('audio-motion');await hit('close-settings');await hit('sign-yard');
    await hit('yard-friend-2');await wait(400);
    const gentle=(await pose())[2];
    assert.ok(gentle.reaction>0&&gentle.jump<14);
    await hit('yard-back');
    assert.equal(await view(),'land');
    assert.ok(await page.evaluate(()=>!farm().buttons.some(b=>b.id.startsWith('yard-'))));
}
