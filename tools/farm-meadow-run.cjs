'use strict';
const {save,epoch,exercise,serve}=require('./test-farm-touch.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=fs.realpathSync(process.argv[2]);
const out=path.resolve(process.env.MEADOW_OUTPUT||'screenshots/meadow',process.argv[3]||'run');
fs.mkdirSync(out,{recursive:true});
const day=Math.floor((epoch+28800000)/86400000);
function fixture({owned=8,barn=3,coins=2300,feed=0,ready=[],...patch}={}){
    return save(9,{level:15,barn,picked:90,picnic:3,orders:2,ticket:{id:2,i:2,qty:5,price:75},coins,
        seeds:[6,1,...Array(10).fill(0)],stock:[12,6,5,6,3,4,6,6,5,0,0,0],
        tasks:{version:1,id:8,count:3,day,gems:0,claimed:0,done:1},
        yard:{day,pick:-1,rank:0,done:false,made:4,owned:[1,1,1],styles:[0,0,0]},
        ...(owned?{ranch:{version:2,revision:180,at:epoch,collected:65,
            pens:Array.from({length:8},(_,i)=>({owned:i<owned,readyAt:i>=owned?0:ready.includes(i)?epoch-1:feed?epoch+feed:0,stock:0}))}}:{}),
        ...patch});
}
async function session(run,beforeLoad){
    const {chromium}=require(process.env.V2_PLAYWRIGHT);
    const {server,origin}=await serve(root);
    const browser=await chromium.launch({headless:true,executablePath:process.env.V2_CHROME,
        args:['--mute-audio','--enable-precise-memory-info']});
    try {
        console.log(browser.version(),root);
        await run((scene,data=fixture(),w=390,h=844,inset)=>exercise(browser,origin,w,h,data,scene,inset,epoch,async page=>{
            await page.addInitScript(()=>{window.coldStart=performance.now();});
            if(beforeLoad)await beforeLoad(page);
        }));
    } finally{await browser.close();server.close();}
}
function stats(a){
    const s=a.slice().sort((a,b)=>a-b);
    return {n:s.length,mean:+(s.reduce((n,v)=>n+v,0)/s.length).toFixed(2),p95:s[Math.floor(s.length*.95)],max:s.at(-1),long:s.filter(t=>t>=50).length};
}
async function endurance({page,hit,drag,read}){
    const span=Number(process.argv[4]||1200)*1000;
    const before=await read();
    assert.equal(before.ranch.pens.filter(p=>p.owned).length,8);
    const start=Date.now(),rows=[];
    await page.evaluate(()=>{
        window.times=[];window.feedback=[];window.spikes=[];window.previous=performance.now();
        engine.director.on(engine.Director.EVENT_AFTER_DRAW,()=>{
            const now=performance.now();
            times.push(Math.round((now-previous)*10)/10);
            if(now-previous>=50)spikes.push({fromBoot:Math.round(now-coldStart),dt:+(now-previous).toFixed(1),page:farm().page});
            previous=now;
            if(window.down){feedback.push(Math.round((now-down)*10)/10);window.down=0;}
        });
        window.addEventListener('touchstart',()=>{window.down=performance.now();},{capture:true,passive:true});
    });
    const sample=async tag=>{
        const data=await page.evaluate(()=>{
            function count(n){return 1+n.children.reduce((s,c)=>s+count(c),0);}
            return {nodes:count(engine.director.getScene()),heap:performance.memory.usedJSHeapSize,buttons:farm().buttons.length,
                frames:times.splice(0),input:feedback.splice(0),spikes:spikes.splice(0),state:farm().page,sinceBoot:performance.now()-coldStart};
        });
        const {frames,input,...summary}=data;
        rows.push({tag,elapsed:Date.now()-start,...summary,frame:stats(frames),input:stats(input)});
        console.log(tag,rows.at(-1).elapsed,summary.nodes,summary.buttons,stats(frames).p95);
        fs.writeFileSync(path.join(out,'frames.json'),JSON.stringify(rows,null,2));
    };
    const rest=async target=>page.waitForTimeout(Math.max(1,target-Date.now()));
    await sample('land');
    const cycle=Math.min(60000,span);
    for(let k=0;k<Math.round(span/cycle);k++){
        const at=start+k*cycle;
        await hit('sign-yard');
        await page.waitForFunction(()=>farm().page==='yard');
        if(!k&&!process.env.NO_CAPTURE)await page.screenshot({path:path.join(out,'yard.png')});
        await rest(at+cycle*.38);
        await sample('yard');
        await hit('yard-back');await page.waitForTimeout(405);
        await hit('tab2');await page.waitForTimeout(400);
        await hit('stock-products');await page.waitForTimeout(390);await hit('stock-barn');
        await page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.ready,null,{timeout:8000});
        if(!k&&!process.env.NO_CAPTURE)await page.screenshot({path:path.join(out,'barn.png')});
        await rest(at+cycle*.92);await sample('ranch');
        await hit('tab0');await page.waitForFunction(()=>farm().page==='land');
        await rest(at+cycle);await sample('land');
        assert.equal((await read()).coins,before.coins);
    }
}
module.exports={fixture,session,out,epoch,stats};
if(require.main===module)session(run=>run(endurance)).catch(err=>{console.error(err);process.exitCode=1;});
