'use strict';
// Same headless environment as test-farm-touch.cjs. Every action goes through touch dispatch.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const release=process.argv[3]==='--release-share';
const realKey='naiwa.garden.local:save';
const sentinel='synthetic unsupported production record';
const shots=process.env.FARM_SHOTS;
const classic='fruit-billion-physics-v3.naiwa-v35';
const protectedKeys=[realKey,classic+':save','fruit-billion-physics-v3.naiwa:save','naiwa.cue.v1:save',
    'naiwa.stars.v1:save','naiwa.sling.v1:save','naiwa.garden.local:before-118','naiwa.garden.local:damaged-118','naiwa.lab.117:active','naiwa.lab.117:backup',
        'naiwa.garden.local:before-119','naiwa.garden.local:damaged-119','naiwa.lab.118:active','naiwa.lab.118:backup',
        'naiwa.garden.local:before-120','naiwa.garden.local:damaged-120','naiwa.lab.119:active','naiwa.lab.119:backup','naiwa.lab.120:active','naiwa.lab.120:backup',
        'naiwa.lab.121:active','naiwa.lab.121:backup'];
// One additional isolated context with an ended-round fixture exercises the actual settlement button.
const settlement=JSON.stringify({formatVersion:1,namespace:classic,schemaVersion:2,revision:2,appliedKeys:[],data:{
    rulesVersion:'2.3-normal',best:'30',discovered:[],preferences:{music:false,effects:false,vibration:false},
    family:Array.from({length:8},()=>({firstDiscoveredAt:null,mergeCount:0})),
    round:{highestRank:2,maxCombo:1,bestCelebrated:true,physics:{
        score:'30',bodies:[],elapsed:8,unlocked:[],nextId:4,waiting:null,queued:1,ended:true,
        randomState:4,waitingX:0,cooldown:0,combo:0,lastComboAt:null,drops:2,highestMergedRank:2,
        mergeCount:1,chainMerges:0,boundsRepairs:0}}
}});
async function exercise(browser,origin,width,height,capsule,bottom){
    const fixtures=release?[]:protectedKeys.map(name=>({name,value:sentinel}));
    if(release){
        const f={level:3,xp:0,coins:40,seeds:[1,2,0,0,0,0],stock:[0,0,0,0,0,0],plots:Array(6).fill(null),
            dogUntil:0,bags:2,day:-1,orders:0,log:[],picked:0,visits:0,ticket:{id:0,i:0,qty:3,price:17},picnic:0};
        const at=Date.now(),ranch={version:1,revision:1,at,pens:[true,false].map(owned=>({owned,stock:0,readyAt:0}))};
        const value=JSON.stringify({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion:1,revision:2,appliedKeys:[],
            data:{self:{...f,ranch},homes:[f,f,f],season:at,visit:at}});
        fixtures.push({name:realKey,value});
    }
    if(width===430)fixtures.push({name:(release?'':'naiwa.lab.122:app:')+classic+':save',value:settlement});
    const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:width>=768?1.5:2,
        storageState:{cookies:[],origins:[{origin,localStorage:fixtures}]}});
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
                    if(/^(naiwa\.|fruit-billion-physics-v3\.)/.test(k))keysSeen.push(k);
                    if(op==='setItem'&&window.refuseTestWrite&&k==='naiwa.lab.122:active')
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
                // Isolated native method replacements only. Neither a real menu nor a WeChat account.
                window.hostLab={listeners:new Set(),shows:0,active:0};
                window.wx={getMenuButtonBoundingClientRect:()=>({bottom:capsule}),getWindowInfo:()=>({windowHeight:innerHeight}),
                    getDeviceInfo:()=>({platform:'ohos-web-mock'}),canIUse:()=>false,
                    getAppBaseInfo:()=>({version:'8.0.99',SDKVersion:'3.9.8'}),
                    onShareAppMessage:f=>hostLab.listeners.add(f),
                    offShareAppMessage:f=>hostLab.listeners.delete(f),
                    showShareMenu:options=>{
                        hostLab.shows++;
                        if(hostLab.shows===1)options.fail({errCode:-42,errMsg:'invalid format token=private'});
                        else options.success();
                    },
                    shareAppMessage:payload=>{hostLab.active++;hostLab.payload=payload;}};
                ccLab.sys.getSafeAreaRect=()=>{
                    const v=ccLab.view.getVisibleSize(),unit=v.height/innerHeight;
                    return new ccLab.Rect(0,bottom*unit,v.width,v.height-(capsule-30+bottom)*unit);
                };
                window.canvasLab=()=>ccLab.director.getScene()?.getChildByName('Canvas');
                window.hubLab=()=>canvasLab()?.getComponent('NaiwaPreviewBootstrap')?.maps;
                window.readLab=()=>JSON.parse(JSON.parse(localStorage.getItem('naiwa.lab.122:active')).raw).data.self;
                window.pointLab=target=>{
                    const c=canvasLab(),stage=c.getChildByName(target.classic?'NaiwaPreviewStage':'IslandStage').getComponent(ccLab.UITransform);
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
            await page.waitForFunction(()=>!!hubLab());
            assert.equal(await page.evaluate(()=>!!hubLab().lab),!release);
            await page.evaluate(()=>{
                ccLab.game.emit(ccLab.Game.EVENT_HIDE);
                ccLab.game.emit(ccLab.Game.EVENT_SHOW);
            });
        }
        const frames=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
        const tap=async (target,hold=false)=>{
            const p=await page.evaluate(t=>pointLab(t),target);
            if(hold){
                const input=await context.newCDPSession(page);
                await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...p,id:1}]});
                await frames();
                await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
                await input.detach();
            }else await page.touchscreen.tap(p.x,p.y);
            await frames();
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
            const state=await page.evaluate(keys=>({keys:[...new Set(keysSeen)],real:keys.map(k=>localStorage[k])}),protectedKeys);
            assert.deepEqual(state.real,protectedKeys.map(()=>sentinel));
            assert.ok(state.keys.length&&state.keys.every(k=>k.startsWith('naiwa.lab.122:')),JSON.stringify(state));
            assert.deepEqual(errors,[]);
        };
        const entry=async()=>{
            await tap({x:0,y:-324});
            await page.waitForFunction(()=>!!hubLab().farm?.scene.ready);
        };
        let explicitShares=0;
        const share=async scene=>{
            const result=await page.evaluate(()=>{
                const card=[...hostLab.listeners][0]?.();
                return {current:hubLab()?.current,listeners:hostLab.listeners.size,shows:hostLab.shows,
                    calls:hostLab.active,title:card?.title,cover:card?.imageUrl,query:card?.query};
            });
            assert.deepEqual(result,{current:scene,listeners:1,shows:2,calls:explicitShares,title:'合成奶家军｜一起合奶蛙，来农场做客！',
                cover:'naiwa-share-cover.png',query:'mgk_ns=naiwa-v35&mgk_v=1'});
        };
        await ready();await frames();await shot('map');
        await share('home');
        if(width===390){
            for(const [scene,y] of [['classic',236],['pool',12],['star',-100],['cue',-212],['sling',124]]){
                await tap({x:0,y});await share(scene);
                await tap(scene==='classic'?{x:49,y:458,classic:true}:{x:-147,y:351});
                await share('home');
            }
        }
        if(width===430){
            await tap({x:0,y:236});await share('classic');
            const pos=await page.evaluate(()=>{
                const boot=canvasLab().getComponent('NaiwaPreviewBootstrap');
                if(boot.settlement?.score!=='30')throw Error('Settlement fixture was not restored');
                return {x:0,y:-276+boot.display.endActions.position.y,classic:true};
            });
            await tap(pos);explicitShares++;
            const title=await page.evaluate(()=>hostLab.payload?.title);
            assert.equal(title,'我这局捧腹0次，得分30分，你能超过我吗？');
            await share('classic');
            await tap({x:49,y:458,classic:true});await share('home');
        }
        if(release){
            await entry();await share('farm');
            await tap({x:144,y:-255});
            await page.waitForFunction(()=>hubLab().farm.page==='ranch'&&hubLab().farm.ranch.scene.ready,null,{timeout:12000});
            await share('farm');
            assert.deepEqual(errors,[]);
            assert.equal(await page.evaluate(()=>keysSeen.some(k=>k.startsWith('naiwa.lab.'))),false);
            console.log('PASS',width,height,'release share API substitution + real touch navigation, no lab reads');
            return;
        }
        await tap('lab');await shot('presets');
        await tap('tab-3');await shot('diagnostics');
        const details=await page.evaluate(()=>canvasLab().getComponent('NaiwaPreviewBootstrap').sharing.describeDetails());
        assert.match(details,/已注册/);assert.match(details,/参数 -42/);assert.doesNotMatch(details,/private/);
        await tap('tab-0');
        await tap('preset-1');await tap('backup');await tap('close');
        await entry();
        await shot('gate');await share('farm');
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
        await tap('lab');await tap('preset-8');
        assert.equal(await page.evaluate(()=>readLab().picnic),3);
        await tap('preset-9');
        assert.equal(await page.evaluate(()=>readLab().ranch.pens.filter(p=>p.owned).length),8);
        await tap('preset-10');await tap('close');
        assert.equal(await page.evaluate(()=>hubLab().farm.local.issue),'invalid-save');
        await shot('broken');
        await tap('lab');await shot('recovery');await tap('preset-11');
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
        await ready();explicitShares=0;await entry();
        assert.deepEqual(await page.evaluate(()=>[hubLab().farm.me.tasks.day,hubLab().farm.me.coins]),[day,3100]);
        await tap('lab');await tap('tab-0');await tap('preset-7');await tap('close');
        await tap({x:144,y:-255});
        await page.waitForFunction(()=>hubLab().farm.page==='ranch'&&hubLab().farm.ranch.scene.ready,null,{timeout:12000});
        await share('farm');await shot('barn');
        await tap('lab');await tap('reset');await tap('close');
        assert.equal(await page.evaluate(()=>hubLab().farm.me.level),1);
        await tap('lab');await tap('tab-3');await tap('areas');await tap('close');
        await frames();await shot('hotspots');
        await tap({x:-106,y:115},true);await frames();
        assert.equal(await page.evaluate(()=>hubLab().farm.page),'stock');
        await farmTap('tab0');await tap({x:118,y:181},true);await frames();
        assert.equal(await page.evaluate(()=>hubLab().farm.page),'shop');
        await tap('lab');await tap('refresh');await shot('events');
        await check();
        console.log('PASS',width,height,'lab presets, gate, write retry, backup, restore, adjust, production, next day, reboot, reset, share mocks and touch diagnostics');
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
        for(const viewport of [[320,568,55,8],[390,844,78,34],[430,932,88,34],[768,1024,68,20],[1024,768,68,20]])
            if(!release||viewport[0]===390||viewport[0]===430)await exercise(browser,'http://127.0.0.1:'+server.address().port,...viewport);
    }finally{server.close();await browser?.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
