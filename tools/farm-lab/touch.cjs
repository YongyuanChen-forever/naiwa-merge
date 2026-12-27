'use strict';
// Same headless environment as test-farm-touch.cjs. Every action goes through touch dispatch.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const realKey='naiwa.garden.local:save';
const sentinel='synthetic unsupported production record';
const shots=process.env.FARM_SHOTS;
async function exercise(browser,origin,width,height,capsule,bottom){
    const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:2,
        storageState:{cookies:[],origins:[{origin,localStorage:[{name:realKey,value:sentinel}]}]}});
    try{
        const page=await context.newPage(),errors=[];
        await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
        page.on('pageerror',e=>errors.push(e.message));
        page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
        await page.addInitScript(()=>{
            window.keysSeen=[];
            for(const op of ['getItem','setItem','removeItem']){
                const original=Storage.prototype[op];
                Storage.prototype[op]=function(k,...rest){
                    if(String(k).startsWith('naiwa.'))keysSeen.push(k);
                    if(op==='setItem'&&window.refuseTestWrite&&k==='naiwa.lab.117:active')
                        throw new DOMException('Synthetic test quota','QuotaExceededError');
                    return original.call(this,k,...rest);
                };
            }
        });
        async function ready(){
            await page.goto(origin);
            await page.waitForFunction(()=>!!window.System?.import);
            await page.evaluate(async ({capsule,bottom})=>{
                window.ccLab=await System.import('cc');
                window.wx={getMenuButtonBoundingClientRect:()=>({bottom:capsule}),getWindowInfo:()=>({windowHeight:innerHeight})};
                ccLab.sys.getSafeAreaRect=()=>{
                    const v=ccLab.view.getVisibleSize(),unit=v.height/innerHeight;
                    return new ccLab.Rect(0,bottom*unit,v.width,v.height-(capsule-30+bottom)*unit);
                };
                window.canvasLab=()=>ccLab.director.getScene()?.getChildByName('Canvas');
                window.hubLab=()=>canvasLab()?.getComponent('NaiwaPreviewBootstrap')?.maps;
                window.readLab=()=>JSON.parse(JSON.parse(localStorage.getItem('naiwa.lab.117:active')).raw).data.self;
                window.pointLab=target=>{
                    const c=canvasLab(),stage=c.getChildByName('IslandStage').getComponent(ccLab.UITransform);
                    const button=typeof target==='string'?hubLab().lab.buttons.find(b=>b.id===target):target;
                    if(!button)throw Error('Missing lab button '+target);
                    const world=stage.convertToWorldSpaceAR(new ccLab.Vec3(button.x,button.y,0));
                    const pos=c.getComponent(ccLab.Canvas).cameraComponent.worldToScreen(world,new ccLab.Vec3());
                    const el=ccLab.game.canvas,r=el.getBoundingClientRect();
                    const x=r.left+pos.x*r.width/el.width,y=r.bottom-pos.y*r.height/el.height;
                    if(!(x>0&&x<innerWidth&&y>capsule&&y<innerHeight-bottom))throw Error('Unsafe '+[target,x,y]);
                    return {x,y};
                };
            },{capsule,bottom});
            await page.waitForFunction(()=>!!hubLab()?.lab);
        }
        const frames=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
        const tap=async target=>{
            const p=await page.evaluate(t=>pointLab(t),target);
            await page.touchscreen.tap(p.x,p.y);await frames();
        };
        const farmTap=async id=>tap(await page.evaluate(id=>{
            const b=hubLab().farm.buttons.find(x=>x.id===id);
            if(!b)throw Error('Missing farm button '+id);
            return {x:b.x,y:b.y};
        },id));
        const shot=async name=>{
            if(!shots)return;
            fs.mkdirSync(shots,{recursive:true});
            await page.screenshot({path:path.join(shots,'lab-'+name+'-'+width+'.png')});
        };
        const check=async()=>{
            const state=await page.evaluate(key=>({keys:[...new Set(keysSeen)],real:localStorage[key]}),realKey);
            assert.equal(state.real,sentinel);
            assert.ok(state.keys.length&&state.keys.every(k=>k.startsWith('naiwa.lab.117:')),JSON.stringify(state));
            assert.deepEqual(errors,[]);
        };
        const entry=async()=>{
            await tap({x:0,y:-324});
            await page.waitForFunction(()=>!!hubLab().farm?.scene.ready);
        };
        await ready();await frames();await shot('map');
        await tap('lab');await shot('presets');
        await tap('preset-1');await tap('backup');await tap('close');
        await entry();
        await shot('gate');
        assert.equal(await page.evaluate(()=>hubLab().farm.me.tasks.count),2);
        await tap(await page.evaluate(()=>hubLab().farm.scene.lens.center(2)));
        assert.deepEqual(await page.evaluate(()=>[readLab().tasks.id,readLab().tasks.count,readLab().tasks.open]),[8,3,true]);
        await farmTap('sign-tasks');
        const before=await page.evaluate(()=>{window.refuseTestWrite=true;return readLab();});
        await farmTap('task-growth');
        assert.equal(await page.evaluate(()=>hubLab().farm.local.issue),'save-failed');
        assert.deepEqual(await page.evaluate(()=>readLab()),before);
        const earned=await page.evaluate(()=>hubLab().farm.me);
        assert.equal(earned.tasks.id,9);
        assert.equal(earned.coins-before.coins,42+(earned.level>before.level?10:0));
        await shot('write-failed');
        await page.evaluate(()=>{window.refuseTestWrite=false;});
        await farmTap('save-retry');
        assert.deepEqual(await page.evaluate(()=>readLab()),earned);
        await shot('write-retried');
        await tap('lab');await tap('preset-7');await tap('close');
        assert.equal(await page.evaluate(()=>hubLab().farm.local.issue),'invalid-save');
        await shot('broken');
        await tap('lab');await shot('recovery');await tap('preset-8');
        assert.equal(await page.evaluate(()=>hubLab().farm.local.issue),'future-schema');
        await tap('restore');
        assert.equal(await page.evaluate(()=>hubLab().farm.me.tasks.count),2);
        await tap('preset-4');await tap('tab-1');await tap('金币1');
        assert.equal(await page.evaluate(()=>readLab().coins),3100);
        await shot('balances');
        await tap('tab-2');await tap('time-1');
        assert.ok(await page.evaluate(()=>readLab().ranch.pens.every(p=>p.readyAt>0&&p.readyAt<=hubLab().farm.now())));
        await shot('clock');
        await tap('time-3');
        const day=await page.evaluate(()=>readLab().tasks.day);
        assert.equal(day,Math.floor(Date.UTC(2026,0,2)/86400000));
        await check();
        await ready();await entry();
        assert.deepEqual(await page.evaluate(()=>[hubLab().farm.me.tasks.day,hubLab().farm.me.coins]),[day,3100]);
        await tap('lab');await tap('reset');await tap('close');
        assert.equal(await page.evaluate(()=>hubLab().farm.me.level),1);
        await check();
        console.log('PASS',width,height,'lab presets, gate, write retry, backup, restore, adjust, production, next day, reboot and reset');
    }finally{await context.close();}
}
async function main(){
    assert.ok(process.argv[2]&&process.env.V2_PLAYWRIGHT&&process.env.V2_CHROME,'Set V2_PLAYWRIGHT, V2_CHROME and pass a Web lab build');
    const root=fs.realpathSync(process.argv[2]);
    assert.ok(fs.existsSync(path.join(root,'index.html')));
    const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm',
        '.jpg':'image/jpeg','.png':'image/png','.mp3':'audio/mpeg'};
    const server=http.createServer((req,res)=>{
        try{
            const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname.slice(1))||'index.html';
            if(name==='favicon.ico')return res.writeHead(204).end();
            const file=fs.realpathSync(path.join(root,name)),rel=path.relative(root,file);
            if(req.method!=='GET'||rel.startsWith('..')||path.isAbsolute(rel)||!fs.statSync(file).isFile())throw Error();
            res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
            fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
        }catch{res.writeHead(404).end();}
    });
    let browser;
    try{
        server.listen(0,'127.0.0.1');await once(server,'listening');
        const {chromium}=require(process.env.V2_PLAYWRIGHT);
        browser=await chromium.launch({executablePath:process.env.V2_CHROME,headless:true,args:['--mute-audio']});
        for(const viewport of [[320,568,55,8],[390,844,78,34],[430,932,88,34]])
            await exercise(browser,'http://127.0.0.1:'+server.address().port,...viewport);
    }finally{server.close();await browser?.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
