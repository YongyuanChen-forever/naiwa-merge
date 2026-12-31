// Physical Chromium touch events against the exported game. No test entry
// points or callback injection. Samples use isolated legacy player fixtures.
'use strict';
const {session,fixture,out}=require('./farm-meadow-run.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const [width,height]=(process.env.HERD_VIEWPORT||'390x844').split('x').map(Number);
assert.ok(width>=320&&height>=568);
const {oldApiary,hivePoint}=require('./test-farm-touch.cjs');
const actions=[];
function log(row){
    actions.push(row);
    fs.writeFileSync(path.join(out,'actions.json'),JSON.stringify(actions,null,2));
    console.log(row);
}
const wait=(ui,ms=380)=>ui.page.waitForTimeout(ms);
const capture=(ui,name)=>ui.page.screenshot({path:path.join(out,name+'.png')});
const has=(ui,id)=>ui.page.evaluate(id=>farm().buttons.some(b=>b.id===id),id);
const tap=async(ui,id)=>{await wait(ui);await ui.hit(id);};
async function pasture(ui){
    await ui.drag([144,-255]);
    await ui.page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.ready,null,{timeout:9000});
}
async function tasks(ui){
    const {page,read}=ui;
    await pasture(ui);
    const initial=await read();
    // The near-camera view always retains an entry to an off-screen harvest.
    if(oldApiary)await tap(ui,'barn-small');
    else{
        await tap(ui,'barn-door');await tap(ui,'door-small');
        assert.ok(await has(ui,'build-guest-6'));
    }
    await tap(ui,'build-guest-0');
    await wait(ui);
    const remote=await page.evaluate(()=>farm().ranch.away);
    assert.ok(remote>=0);
    await ui.hit('barn-ready');
    assert.equal(await page.evaluate(()=>farm().ranch.focusSlot),remote);
    log({offscreen:remote,spent:false});
    assert.deepEqual(await read(),initial);
    await tap(ui,'sign-tasks');
    for(let i=0;i<8;i++){
        if(!await has(ui,'task-animal-'+i))await tap(ui,'task-next-group');
        await tap(ui,'task-animal-'+i);
        await tap(ui,'task-herd');
        if(!oldApiary&&i===6){
            const pt=await hivePoint(page,38,25);
            assert.equal(await page.evaluate(()=>farm().hive.state),2);
            const focus=await page.evaluate(()=>farm().hive.marked>0?farm().taskView.animal:-1);
            assert.equal(focus,i);
            const before=(await read()).ranch;
            await capture(ui,'task-'+i);
            await ui.drag(pt);
            const after=(await read()).ranch;
            const changed=after.pens.findIndex((a,j)=>a.stock!==before.pens[j].stock);
            log({i,focus,target:'field-honey',pt,changed});
            assert.equal(changed,i);
            assert.equal(after.pens[i].stock,before.pens[i].stock+1);
            assert.equal(after.revision,before.revision+1);
            await tap(ui,'sign-tasks');
            assert.equal(await page.evaluate(()=>farm().taskView.animal),i);
            continue;
        }
        const focus=await page.evaluate(i=>{
            const r=farm().ranch,s=r.scene,c=s.camera,a=s.hitCenter(i),p=s.bounds(i);
            return {i,focus:r.focusSlot,x:a.x,y:a.y,zoom:c.zoom,center:[p.x,p.y],held:a.hold};
        },i);
        assert.equal(focus.focus,i);
        assert.ok(focus.held>1&&focus.zoom>1&&Math.abs(focus.center[0])<130&&Math.abs(focus.center[1])<155);
        await capture(ui,'task-'+i);
        const before=(await read()).ranch;
        const target=(i%2?'ranch-pen-':'ranch-bubble-')+i;
        await tap(ui,target);
        const after=(await read()).ranch;
        log({...focus,target,changed:after.pens.findIndex((a,j)=>a.stock!==before.pens[j].stock)});
        assert.equal(after.pens[i].stock,before.pens[i].stock+1);
        assert.equal(after.revision,before.revision+1);
        await tap(ui,'sign-tasks');
        assert.equal(await page.evaluate(()=>farm().taskView.animal),i);
    }
}
async function moving(ui){
    const {page,button,read,hold,release,drag}=ui;
    await pasture(ui);
    const before=await read();
    if(!oldApiary){
        assert.equal(await has(ui,'ranch-pen-6'),false);
        assert.equal(await has(ui,'ranch-bubble-6'),false);
        assert.equal(await page.evaluate(()=>farm().hive.root.activeInHierarchy),false);
    }
    const actual=async(i,kind,where)=>{
        const id='ranch-'+kind+'-'+i;
        const pt=where??await button(id);
        await hold(pt);
        const start=await page.evaluate(i=>{
            const a=farm().ranch.scene.hitCenter(i);
            const near=farm().buttons.filter(b=>b.id.startsWith('ranch-bubble-')).map(b=>[b.id,b.x,b.y]);
            return {x:a.x,y:a.y,id:farm().pressed?.id,near};
        },i);
        await wait(ui,130);
        const end=await page.evaluate(i=>{const a=farm().ranch.scene.hitCenter(i);return [a.x,a.y];},i);
        await release();
        const received=await page.evaluate(()=>farm().ranch.offer?.i??-1);
        log({i,id,pt,start,end,received,zoom:await page.evaluate(()=>farm().ranch.scene.camera.zoom)});
        assert.deepEqual(end,[start.x,start.y]);
        if(received!==i)await capture(ui,'mismatch-'+id);
        assert.equal(received,i);
        await tap(ui,'ranch-cancel');
    };
    // Measure a pass where physical body rectangles overlap and neither
    // animal is entirely occluded. Resolve the foreground by foot position.
    const pair=await (await page.waitForFunction(()=>{
        const s=farm().ranch.scene;
        const list=s.walkers.flatMap((a,i)=>farm().buttons.some(b=>b.id==='ranch-pen-'+i)?[{...s.bounds(i),i,feet:a.y,moving:a.walking}]:[]);
        for(const a of list)for(const b of list)if(a.feet<b.feet&&a.moving&&Math.hypot(a.x-b.x,a.y-b.y)<49){
            const x=.65*a.x+.35*b.x,y=.65*a.y+.35*b.y;
            if(list.every(q=>Math.hypot(q.bx-x,q.by-y)>26))return {front:a.i,back:b.i,pt:[x,y]};
        }
    },null,{timeout:25000})).jsonValue();
    assert.ok(pair);log(pair);
    await actual(pair.front,'pen',pair.pt);
    await wait(ui);
    // Tap an overlapping bubble, not the adjacent body. Discover the overlap
    // from live screen projections rather than moving the game sprites.
    const overlap=await (await page.waitForFunction(()=>{
        const all=farm().buttons;
        for(const b of all)if(b.id.startsWith('ranch-bubble-')){
            for(const q of all)if(q.id.startsWith('ranch-pen-')&&b.id.at(-1)!==q.id.at(-1)){
                if(Math.abs(b.x-q.x)<(b.w+q.w)/2-3&&Math.abs(b.y-q.y)<(b.h+q.h)/2-3)
                    return {bubble:Number(b.id.at(-1)),body:Number(q.id.at(-1)),pt:[b.x,b.y]};
            }
        }
    },null,{timeout:16000})).jsonValue();
    log(overlap);await actual(overlap.bubble,'bubble',overlap.pt);
    for(const slot of (oldApiary?[0,1,2,3,4,5,6,7]:[0,1,2,3,4,5,7])){
        await wait(ui,370);
        await actual(slot,'pen');
        await wait(ui,370);
        await actual(slot,'bubble');
    }
    await tap(ui,'barn-small');await tap(ui,'build-guest-2');
    assert.ok(await has(ui,'barn-home'));
    const pos=await button('ranch-pen-2');
    const lens=()=>page.evaluate(()=>{const c=farm().ranch.scene.camera;return [c.x,c.y,c.zoom];});
    const from=await lens(),to=[pos[0]+(from[0]>0?-90:90),pos[1]+58];
    await drag(pos,to);
    const next=await lens();
    assert.notDeepEqual(next,from);assert.equal(await page.evaluate(()=>farm().blocking),false);
    await drag(to,pos,to);
    assert.equal(await page.evaluate(()=>farm().blocking),false);
    log({pan:[from,next],spent:false});
    await capture(ui,'pan');
    await wait(ui,400);
    await actual(2,'pen');
    await tap(ui,'barn-home');
    await capture(ui,'overview');
    if(!oldApiary){
        await tap(ui,'tab0');
        for(const [kind,dx,dy] of [['body',0,21],['flower',38,25]]){
            await wait(ui);
            const pt=await hivePoint(page,dx,dy);
            await hold(pt);await wait(ui,130);await release();
            const received=await page.evaluate(()=>farm().ranch.offer?.i??-1);
            log({i:6,id:'field-hive-'+kind,pt,received});
            assert.equal(received,6);
            await tap(ui,'ranch-cancel');
            assert.deepEqual(await read(),before);
        }
    }
    assert.deepEqual(await read(),before);
}
session(async run=>{
    const mode=process.argv[4]||'both';
    assert.ok(['both','moving','tasks'].includes(mode));
    if(mode!=='moving')await run(tasks,fixture({ready:[0,1,2,3,4,5,6,7]}),width,height);
    if(mode!=='tasks')await run(moving,fixture(),width,height);
    const summary={width,height,build:path.basename(process.argv[2]),mode,
        taskHits:actions.filter(a=>a.changed===a.i&&a.focus===a.i&&a.i!==undefined).length,
        movingHits:actions.filter(a=>a.received===a.i&&a.id).length,
        wrongSlots:actions.filter(a=>a.i!==undefined&&(a.received??a.changed)!==a.i).length};
    fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(summary,null,2));
}).catch(e=>{console.error(e);process.exitCode=1;});
