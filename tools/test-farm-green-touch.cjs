'use strict';
// Usage: MEADOW_OUTPUT=<evidence> node tools/test-farm-green-touch.cjs build/farm-web run
// Complement the field/yard matrix with paired daylight, night and motion tests.
// All taps go through the exported Cocos game's Chromium touch dispatcher.
const {exercise,serve,save,epoch,key}=require('./test-farm-touch.cjs');
const {chromium}=require(process.env.V2_PLAYWRIGHT);
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=fs.realpathSync(process.argv[2]);
const out=process.env.FARM_SHOTS=path.resolve(process.env.MEADOW_OUTPUT||'screenshots/green',process.argv[3]||'run');
fs.mkdirSync(out,{recursive:true});
const views=[[390,844,47,80,34],[1024,768,38,68,20],[1280,800,38,68,20]];
const visits=[];
async function main(){
    assert.ok(!process.env.FARM_CASES,'run all paired touch checks');
    const browser=await chromium.launch({executablePath:process.env.V2_CHROME,headless:true,args:['--mute-audio']});
    const {server,origin}=await serve(root);
    try{
        for(const [w,h,top,capsule,bottom] of views)for(const night of [false,true]){
            // Both clocks fall on the same farm day. There are no automatic claims.
            const time=epoch-(night?0:8*3600000);
            const plots=Array(16).fill(null);
            plots[0]={crop:0,start:time,end:time+30000,wet:false,fed:false,trouble:'',cared:false,taken:[]};
            const raw=save(16,{level:20,coins:460,picked:90,orders:2,picnic:3,stock:[4,5,2,3,0,0],plots,
                ticket:{id:2,i:2,qty:5,price:75}});
            await exercise(browser,origin,w,h,raw,async function foreground(api){
                const {page,drag,hold,release,read,field,hit,camera,capture}=api;
                const start=await read();
                const disk=()=>page.evaluate(k=>localStorage.getItem(k),key);
                const original=await disk();
                assert.equal(start.plots.length,16);
                const label=night?'night':'day';
                await hit('lens-zoom');
                await drag([0,0],[44,99]);
                const lens=await camera();
                assert.ok(lens[0]>0&&lens[1]>0&&lens[2]>1);
                await capture(label+'-pan');
                await hold(await field(0));
                try{await page.waitForFunction(()=>farm().dialog==='detail',null,{timeout:3500});}
                finally{await release();}
                await hit('feed-cancel');assert.deepEqual(await camera(),lens);
                await hit('lens-reset');
                assert.deepEqual(await camera(),[0,0,1]);
                assert.deepEqual(await read(),start);
                for(const reduced of [false,true]){
                    if(reduced){
                        await hit('settings');await hit('audio-motion');await hit('close-settings');
                    }
                    await hit('sign-yard');
                    await page.waitForFunction(()=>farm().page==='yard'&&farm().yard.lighting.pool.node.activeInHierarchy);
                    await page.waitForTimeout(520);
                    const state=await page.evaluate(()=>{
                        const f=farm(),light=f.yard.lighting;
                        const grass=f.scene.world.getChildByPath('Landscape/YardGrass');
                        const mesh=grass?.getComponent(engine.Sprite).renderData;
                        const buffer=mesh?.chunk.meshBuffer;
                        const capacity=buffer?.iData.length;
                        const vertexLimit=buffer&&Math.floor(buffer.vData.length/mesh.floatStride);
                        // Measure offsets from the *visible* sides, even outside the portrait layout.
                        const center=screenPoint([0,0]),pitch=(screenPoint([100,0]).x-center.x)/100;
                        const points=[[46-center.x/pitch,-131],[(innerWidth-center.x)/pitch-35,-166],[0,-139]];
                        return {capacity,vertexLimit,night:light.night,style:light.lamp,glow:light.pool.node.activeInHierarchy,
                            fireflies:light.motes.some(n=>n.activeInHierarchy),points,
                            screen:points.map(screenPoint),friends:f.buttons.filter(b=>b.id.startsWith('yard-friend-')).length};
                    });
                    if(state.vertexLimit)assert.ok(state.capacity>=6*state.vertexLimit,'yard index capacity');
                    assert.equal(state.friends,3);
                    assert.equal(state.night,Number(night));
                    assert.equal(state.style,0);assert.ok(state.glow);
                    assert.equal(state.fireflies,!reduced);
                    const name=label+(reduced?'-reduced':'-normal');
                    await capture(name);
                    const [tree,bush,grass]=state.points;
                    for(const point of [tree,bush,grass]){
                        await hold(point);
                        assert.equal(await page.evaluate(()=>farm().pressed?.id),'modal-out');
                        await release();
                        assert.ok(await page.evaluate(()=>farm().page==='yard'&&farm().spot===-1&&!farm().blocking));
                    }
                    for(const [slot,point] of [[1,tree],[2,bush],[0,grass]]){
                        await hit('yard-object-'+slot);await hit('sample'+slot+'1');
                        assert.deepEqual(await page.evaluate(()=>[farm().spot,farm().sample]),[slot,1]);
                        await drag(point);
                        assert.equal(await page.evaluate(()=>farm().spot),-1,'tap on scenery closes the tray');
                        assert.deepEqual(await read(),start,'no purchase on preview or cancel');
                    }
                    await hit('yard-back');
                    assert.equal(await page.evaluate(()=>farm().page),'land');
                    assert.equal(await disk(),original,'no player-save rewrite during inspection');
                    visits.push({w,h,name,lens,...state});
                    fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(visits,null,2));
                }
            },{top,capsule,bottom},time);
        }
    }finally{server.close();await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
