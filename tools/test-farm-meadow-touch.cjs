// Chromium mobile touch input on an actual Web Mobile export. No live storage.
'use strict';
const {session,fixture,epoch,out}=require('./farm-meadow-run.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const wait=ms=>new Promise(done=>setTimeout(done,ms));
const write=(name,data)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(data,null,2));
const has=(page,id)=>page.evaluate(id=>farm().buttons.some(b=>b.id===id),id);
const tap=async(ui,id)=>{await wait(340);await ui.hit(id);};
async function enter({page,drag}){
    await drag([144,-255]);
    await page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.ready,null,{timeout:9000});
}
async function shot(page,file){
    await page.screenshot({path:path.join(out,file+'.png')});
}
// Capture timestamps from the compositor. Keep real inter-frame durations
// when the browser or the encoder cannot deliver the requested frame rate.
async function record(page,name){
    if(process.env.SKIP_MOVIE)return async()=>{};
    const client=await page.context().newCDPSession(page);
    const dir=path.join(out,name+'-frames');
    fs.mkdirSync(dir,{recursive:true});
    const ts=[];
    client.on('Page.screencastFrame',ev=>{
        client.send('Page.screencastFrameAck',{sessionId:ev.sessionId}).catch(()=>{});
        const t=ev.metadata.timestamp;
        if(t-ts.at(-1)<.038)return;
        fs.writeFileSync(path.join(dir,ts.length+'.jpg'),Buffer.from(ev.data,'base64'));
        ts.push(t);
    });
    await client.send('Page.startScreencast',{format:'jpeg',quality:94,maxWidth:900,maxHeight:2000,everyNthFrame:1});
    return async()=>{
        await client.send('Page.stopScreencast');await client.detach();
        assert.ok(ts.length>10);
        write(name+'-time',ts.map(t=>+(t-ts[0]).toFixed(4)));
        fs.writeFileSync(path.join(dir,'frames.txt'),ts.map((t,i)=>"file '"+i+".jpg'\nduration "+((ts[i+1]??(t+.05))-t)).join('\n'));
        const enc=spawnSync('ffmpeg',['-loglevel','error','-y','-f','concat','-i','frames.txt','-vf','fps=25,scale=trunc(iw/2)*2:trunc(ih/2)*2',
            '-c:v','libx264','-preset','veryfast','-threads','3','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',path.join(out,name+'.mp4')],{cwd:dir,windowsHide:true});
        assert.equal(enc.status,0,String(enc.stderr));
    };
}
async function grazing(ui){
    const {page,read}=ui,short=process.argv.includes('--short');
    const before=await read();
    assert.equal(before.houses.large,4);
    const end=await record(page,'bridge-meadow');
    const log=[];
    try {
        await shot(page,'farm');await enter(ui);
        await page.evaluate(()=>{
            window.track=[];
            window.observe=setInterval(()=>{
                const r=farm().ranch.scene;
                track.push({ms:Math.round(performance.now()),animals:r.walkers.map(a=>[+a.x.toFixed(1),+a.y.toFixed(1),a.grazing,a.bite>0]),grass:farm().me.houses.grass});
            },120);
        });
        await wait(short?450:2600);await shot(page,'ranch');
        await tap(ui,'ranch-pen-3');
        await shot(page,'select');
        assert.ok(await has(page,'ranch-grass'));
        await tap(ui,'ranch-confirm');
        const fed=await read();
        assert.equal(fed.houses.grass,before.houses.grass-1);
        assert.ok(fed.ranch.pens[3].readyAt>epoch);
        assert.deepEqual(fed.stock,before.stock);
        await wait(3500);await shot(page,'grass');
        if(!short)await wait(process.argv.includes('--baseline')?25800:60400);
        assert.deepEqual((await read()).houses,fed.houses);
        log.push(...await page.evaluate(()=>{clearInterval(observe);return track;}));
        write('movement',log);
        if(!short&&!process.argv.includes('--baseline'))assert.ok(log.at(-1).ms-log[0].ms>=60000);
        assert.ok(log.some(s=>s.animals[3][2]));
        if(!short)for(let i=0;i<8;i++)if(i!==6){
            const x=log.map(s=>s.animals[i][0]),y=log.map(s=>s.animals[i][1]);
            assert.ok(Math.max(...x)-Math.min(...x)>32||Math.max(...y)-Math.min(...y)>35,'stride '+i);
        }
    } finally{await end();}
}
async function adoption(ui){
    const {page,read,drag,button}=ui;
    const width=page.viewportSize().width;
    const rich=(await read()).coins===325,tag=(rich?'paid':'only-build')+(width===390?'':'-'+width);
    const end=rich&&width===390?await record(page,'build-adopt'):async()=>{};
    try{
        await enter(ui);await wait(rich?2800:360);
        const before=await read();
        assert.equal(before.houses.small,2);assert.equal(before.houses.large,2);
        await shot(page,tag+'-before');
        await tap(ui,'barn-small');await shot(page,tag+'-quote');
        const at=await button('build-confirm');
        await wait(900);await drag(at);await drag(at);
        const built=await read();
        assert.equal(built.coins,rich?225:0);
        assert.equal(built.houses.small,3);assert.equal(built.houses.large,2);
        assert.deepEqual(built.ranch,before.ranch);
        assert.deepEqual(built.tasks.daily,before.tasks.daily);
        await wait(1700);await shot(page,tag+'-unlocked');
        await tap(ui,'build-shop');
        assert.ok(await has(page,'market-animal-4'));
        await shot(page,tag+'-shop');await tap(ui,'market-animal-4');
        await shot(page,tag+'-cost');
        assert.deepEqual(await read(),built);
        if(rich){
            const pt=await button('ranch-confirm');
            await wait(900);await drag(pt);await drag(pt);
            const bought=await read();
            assert.equal(bought.coins,0);
            assert.deepEqual(bought.houses,built.houses);
            assert.deepEqual(bought.ranch.pens.flatMap((p,i)=>p.owned?[i]:[]),[0,4]);
            await wait(520);await shot(page,tag+'-door');
            await wait(4100);await shot(page,tag+'-home');
            write('payments-'+width,{before:before.coins,build:built.coins,buy:bought.coins,levels:bought.houses,owned:bought.ranch.pens.map(p=>p.owned)});
        }else{
            assert.ok(!await has(page,'ranch-confirm'));
            await tap(ui,'ranch-cancel');
            assert.deepEqual(await read(),built);
        }
    }finally{await end();}
}
async function alternateFeed(ui){
    const {page,read}=ui;
    await enter(ui);
    const start=await read();
    await tap(ui,'barn-grass');
    assert.deepEqual(await page.evaluate(()=>farm().ranch.scene.marks.flatMap((m,i)=>m.active?[i]:[])),[1,3,5,7]);
    await shot(page,'grazers');
    await tap(ui,'ranch-pen-3');await tap(ui,'ranch-crop');
    assert.deepEqual(await read(),start);
    await tap(ui,'ranch-grass');await tap(ui,'ranch-cancel');
    assert.deepEqual(await read(),start);
    await tap(ui,'ranch-pen-3');await tap(ui,'ranch-crop');
    await shot(page,'strawberry');
    await tap(ui,'ranch-confirm');
    const fed=await read();
    assert.deepEqual(fed.houses,start.houses);
    assert.equal(fed.stock[3],start.stock[3]-1);
    assert.ok(fed.ranch.pens[3].readyAt>epoch);
    for(const i of [1,5]){
        await tap(ui,'ranch-pen-'+i);await tap(ui,'ranch-confirm');
    }
    const empty=await read();
    assert.equal(empty.houses.grass,0);
    assert.deepEqual(empty.stock,fed.stock);
    await tap(ui,'tab0');await tap(ui,'tab2');await tap(ui,'stock-products');await tap(ui,'stock-barn');
    assert.deepEqual(await read(),empty,'re-entering cannot undo feed or give new grass');
    await tap(ui,'ranch-pen-7');
    assert.ok(await has(page,'ranch-crop'));
    await shot(page,'no-grass');
    await tap(ui,'ranch-grass');assert.ok(!await has(page,'ranch-confirm'));
    await tap(ui,'ranch-cancel');
    assert.deepEqual(await read(),empty);
}
async function main(){
    await session(async run=>{
        if(process.argv.includes('--buy')){
            const tablet={top:24,capsule:54,bottom:14};
            const sizes=[[390,844],[320,568],[430,932,{top:59,capsule:93,bottom:34}],[1024,768,tablet],[768,1024,tablet]];
            for(const [w,h,inset] of sizes)for(const coins of [325,100]){
                const data=fixture({barn:1,coins,ranch:{version:1,revision:180,at:epoch,collected:65,
                    pens:Array.from({length:2},(_,i)=>({owned:!i,readyAt:0,stock:0}))}});
                await run(adoption,data,w,h,inset);
            }
        }else if(process.argv.includes('--alternate'))await run(alternateFeed);
        else await run(grazing);
    });
}
module.exports={record};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
