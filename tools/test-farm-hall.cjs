'use strict';
// Run with the Cocos Web export. --before captures the 1.1.20 reference trio.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {session,fixture,out,epoch}=require('./farm-meadow-run.cjs');
async function enter({drag,page}){
    await drag([144,-255]);
    await page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.ready,null,{timeout:9000});
    await page.waitForTimeout(350);
}
async function snap({page},name){
    await page.screenshot({path:path.join(out,name+'.png')});
}
async function views(ctx,name){
    await enter(ctx);
    const {hit,page,read}=ctx,me=await read();
    await page.waitForTimeout(2100);
    const log=async tag=>{
        const camera=await page.evaluate(()=>({camera:{...farm().ranch.scene.camera},viewport:[innerWidth,innerHeight,devicePixelRatio],
            visible:farm().ranch.scene.animals.flatMap((a,i)=>a.active?[i]:[])}));
        fs.writeFileSync(path.join(out,name+'-'+tag+'.json'),JSON.stringify(camera));
        await snap(ctx,name+'-'+tag);
    };
    await log('full');
    if(!process.argv.includes('--before')){
        assert.deepEqual(await page.evaluate(()=>farm().ranch.scene.animals.flatMap((a,i)=>a.active?[i]:[])),[0,1,2,3,4,5,7]);
        assert.equal(await page.evaluate(()=>farm().buttons.some(b=>/^ranch-(pen|bubble)-6$/.test(b.id))),false);
    }
    for(const h of ['small','large']){
        await hit('barn-'+h);await page.waitForTimeout(420);
        assert.equal(await page.evaluate(()=>farm().ranch.room),h);
        await log(h);
        await hit('barn-home');await page.waitForTimeout(120);
        assert.equal(await page.evaluate(()=>farm().ranch.room),null);
    }
    assert.deepEqual(await read(),me);
    if(process.argv.includes('--before'))return;
    await hit('barn-door');await log('door');
    await ctx.drag([-155,-173]);
    assert.equal(await page.evaluate(()=>farm().ranch.door),false);
    await hit('barn-small');await hit('build-guest-0');
    assert.ok(await page.evaluate(()=>farm().ranch.scene.camera.zoom>1));
    // Drag the zoomed terrain. The next tap targets a measured straw bed
    // rather than the former screen coordinates of a room label.
    const origin=await page.evaluate(()=>farm().ranch.scene.camera.x);
    // Push toward the left bed even if the hen has already visited the
    // right bank. Split the distance horizontally if necessary.
    const shift=Math.min(240,Math.max(-225,110-origin));
    await ctx.drag([-shift/2,202],[0,20],[shift/2,-207]);
    const pt=await page.evaluate(()=>{
        const {camera}=farm().ranch.scene;
        return camera.project(-86,127);
    });
    assert.ok(Math.abs(pt.x)<=190&&pt.y>-270&&pt.y<240,JSON.stringify(pt));
    await ctx.drag([pt.x,pt.y]);
    assert.equal(await page.evaluate(()=>farm().ranch.room),'small');
    await hit('barn-home');
    assert.deepEqual(await read(),me);

}
const prices={small:[0,40,100,180],large:[0,65,140,250]};
function wire(small,large){
    const data=JSON.parse(fixture({owned:2}));delete data.data.self.barn;
    data.data.self.ranch.version=1;data.data.self.ranch.pens.length=2;
    data.schemaVersion=3;data.data.marketVersion=1;
    const initial={version:1,small:1,large:1,revision:0,at:0,grass:2,nextAt:0};
    for(const f of data.data.homes)f.houses={...initial};
    data.data.self.houses={...initial,small,large,at:epoch,revision:small+large-2,nextAt:large===1?0:epoch+7200000};
    return JSON.stringify(data);
}
async function matrix(ctx,small,large){
    const {page,read,drag,hit}=ctx;
    await enter(ctx);
    const snapshot=await read();
    const id=small+'-'+large,proof=[1,4].includes(small)&&[1,4].includes(large);
    assert.equal(snapshot.houses.small,small);assert.equal(snapshot.houses.large,large);
    const hall=await page.evaluate(()=>{
        const {ranch,buttons}=farm(),s=ranch.scene;
        const names=[];
        const scan=n=>{names.push(n.name);n.children.forEach(scan);};
        scan(s.root);
        const boxes=buttons.filter(b=>['barn-small','barn-large','barn-door'].includes(b.id))
            .map(({id,x,y,w,h})=>[id,x,y,w,h]);
        return {names,boxes,active:s.extensions.map(n=>n.active)};
    });
    assert.equal(hall.names.filter(n=>n==='CentralAisle').length,1);
    assert.equal(hall.names.some(n=>/BridgeLane|BarnExtension|Inside|HiveFlight|HiveRoof|BeeHouse|Forager/.test(n)),false);
    assert.deepEqual(hall.active,[small>=2,large>=2,small>=3,large>=3,small>=4,large>=4]);
    assert.equal(hall.boxes.length,3);
    if(proof)await snap(ctx,id+'-overview');
    for(const h of ['small','large']){
        const tier=snapshot.houses[h];
        // Absolute soles on each painted straw bed, not a label lookup.
        await drag([h==='small'?-86:86,127]);
        const room=await page.evaluate(()=>{
            const {ranch:r,buttons}=farm(),s=r.scene;
            return {name:r.room,zoom:s.camera.zoom,preview:s.samples.flatMap(n=>n.node.active?[n.node.name]:[]),
                art:s.extensions.map(n=>n.active),buy:buttons.some(b=>b.id==='build-confirm'),
                price:r.plan.cost};
        });
        assert.equal(room.name,h);assert.ok(room.zoom>1);
        assert.deepEqual(room.art,hall.active);
        assert.deepEqual(room.preview,[[['Nest','Grain','Flowers'],['Feeder','Straw','Wheat']][Number(h==='large')][Math.min(2,tier-1)]]);
        assert.equal(room.buy,tier<4);assert.equal(room.price,prices[h][tier]??0);
        if(proof)await snap(ctx,id+'-'+h);
        await drag([-153,162]);
        assert.deepEqual(await read(),snapshot);
        assert.equal(await page.evaluate(()=>farm().ranch.scene.camera.zoom),1);
        await drag([0,135]);
        assert.equal(await page.evaluate(()=>farm().ranch.door),true);
        if(proof&&h==='small')await snap(ctx,id+'-door');
        await hit('door-'+h);
        assert.equal(await page.evaluate(()=>farm().ranch.room),h);
        await hit('barn-home');
        assert.deepEqual(await read(),snapshot);
    }
    for(const h of ['small','large']){
        const old=await read(),tier=old.houses[h];
        if(tier===4)continue;
        await hit('barn-'+h);await page.waitForTimeout(350);await hit('build-confirm');
        const now=await read();
        assert.equal(now.coins,old.coins-prices[h][tier]);
        assert.equal(now.houses[h],tier+1);
        const other=h==='small'?'large':'small';
        assert.equal(now.houses[other],old.houses[other]);
        assert.deepEqual(now.ranch,old.ranch);
        if(proof){
            await snap(ctx,id+'-'+h+'-building');
            await page.waitForTimeout(770);await snap(ctx,id+'-'+h+'-built');
        }
    }
    fs.writeFileSync(path.join(out,id+'.json'),JSON.stringify({small,large,boxes:hall.boxes,visible:hall.active,after:(await read()).houses}));
    console.log('hall',id);
}
session(async run=>{
    if(!process.argv.includes('--matrix')){
        const tablet={top:24,capsule:54,bottom:14};
        const sizes=[[390,844],[320,568],[430,932,{top:59,capsule:93,bottom:34}],[768,1024,tablet],[1024,768,tablet]];
        for(const [w,h,inset] of sizes)await run(ctx=>views(ctx,String(w)),fixture(),w,h,inset);
    }
    if(process.argv.includes('--before')||process.argv.includes('--views'))return;
    for(let small=1;small<=4;small++)for(let large=1;large<=4;large++)
        await run(ctx=>matrix(ctx,small,large),wire(small,large));
}).catch(err=>{console.error(err);process.exitCode=1;});
