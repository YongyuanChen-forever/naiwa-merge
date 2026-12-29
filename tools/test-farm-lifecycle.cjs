// Supplement the 20-minute timing run. Force GC only in this separate test
// to count retained DOM listeners rather than measuring a collection pause.
'use strict';
const {session,fixture,out}=require('./farm-meadow-run.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');

async function revisit({page,hit,drag,read}){
    const cdp=await page.context().newCDPSession(page);
    const wait=ms=>page.waitForTimeout(ms);
    const tap=async id=>{await wait(350);await hit(id);};
    const before=await read();
    const snapshots=[];
    async function checkHome(){
        await page.waitForFunction(()=>farm().page==='land'&&!farm().blocking);
        await wait(360);
        const board=await page.evaluate(()=>{
            function count(n){return 1+n.children.reduce((total,c)=>total+count(c),0);}
            return {sceneNodes:count(engine.director.getScene()),
                buttons:farm().buttons.map(b=>b.id).sort(),pressed:!!farm().pressed};
        });
        assert.equal(board.pressed,false);
        assert.ok(!board.buttons.some(id=>/^(yard-|ranch-|barn-)/.test(id)));
        assert.deepEqual(await read(),before);
        await cdp.send('HeapProfiler.collectGarbage');
        const counters=await cdp.send('Memory.getDOMCounters');
        const {usedSize}=await cdp.send('Runtime.getHeapUsage');
        snapshots.push({...board,...counters,usedSize});
        fs.writeFileSync(path.join(out,'cycles.json'),JSON.stringify(snapshots,null,2));
        console.log(snapshots.length,board.sceneNodes,counters.jsEventListeners,usedSize);
    }
    async function toggle(){
        await tap('settings');
        await tap('audio-motion');
        await tap('close-settings');
    }
    await toggle();
    for(let k=0;k<18;k++){
        if(k===3)await toggle();
        await tap('sign-yard');
        await page.waitForFunction(()=>farm().page==='yard'&&farm().spot<0);
        await tap('yard-friend-'+k%3);
        await tap('yard-back');
        await wait(360);
        await drag([144,-255]);
        await page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.ready,null,{timeout:8000});
        await wait(260);
        const ready=await page.evaluate(()=>farm().buttons.filter(b=>/^ranch-bubble-/.test(b.id)&&Math.abs(b.x)<500).length);
        assert.ok(ready>0);
        await tap('tab0');
        await checkHome();
    }
    // Compare like-for-like after both modes have visited the meadow.
    const warm=snapshots[3];
    for(const row of snapshots.slice(4)){
        assert.deepEqual(row.buttons,warm.buttons);
        assert.equal(row.sceneNodes,warm.sceneNodes);
        assert.equal(row.jsEventListeners,warm.jsEventListeners);
        assert.equal(row.documents,warm.documents);
    }
}
session(run=>run(revisit,fixture({ready:[0,1,2,3,4,5,6,7]}))).catch(error=>{
    console.error(error);
    process.exitCode=1;
});
