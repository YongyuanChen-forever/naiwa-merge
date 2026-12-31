'use strict';
// node tools/test-farm-tablet.cjs build/farm-valley-c build/farm-hill-d build/farm-web
// FARM_TABLET_DIR sets the output directory. Every export gets the same disposable 1.1.15-compatible save.
const {chromium}=require(process.env.V2_PLAYWRIGHT);
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');

const output = path.resolve(process.env.FARM_TABLET_DIR || 'artifacts/tablet-118');
// Optional renderer-only stress run. Keep results separate from default browser samples.
const cpuFactor = Number(process.env.FARM_CPU_FACTOR || 1);
assert.ok(Number.isFinite(cpuFactor)&&cpuFactor>=1&&cpuFactor<=10);
const rounds = Number(process.env.FARM_TAPS || 30);
assert.ok(Number.isSafeInteger(rounds)&&rounds>=30);
const viewports = [[768,1024,1.5],[1024,768,1.5]];
const targets = [
    ['shop-sign','shop',118,115],['stock-sign','stock',-106,115],
    ['shop-house','shop',118,181],['stock-house','stock',-106,181],
    ['shop-tab','shop',-73,-337],['stock-tab','stock',0,-337],
];
const quantiles = samples => {
    const s = samples.filter(Number.isFinite).sort((a,b) => a-b);
    return s.length?[.5,.95,1].map(q=>Number(s[Math.ceil(q*s.length)-1].toFixed(2))):null;
};
const aggregate = list => Object.fromEntries(targets.map(([id]) => {
    const rows=list.filter(x=>x.id===id);
    const result = {n:rows.length, missed:rows.filter(x=>!x.opened).length,
        noPress:rows.filter(x=>x.feedback==null).length, wrong:rows.filter(x=>x.wrong).length};
    for(const key of ['feedback','ready','change','draw','storage','textures','graphics','newRequests'])
        result[key]=quantiles(rows.map(x=>x[key]));
    return [id,result];
}));

// Timing probe only observes the exported game. No game method dispatch replaces a touch.
// start/end use the DOM capture edge. The end point is Cocos AFTER_DRAW, not LCD scan-out.
function probes() {
    const f=farm(), cc=engine, after=cc.Director.EVENT_AFTER_DRAW;
    const frame=()=>new Promise(resolve=>cc.director.once(after,()=>resolve(true)));
    const now=()=>performance.now();
    let data=null;
    const time=(object,key,category)=>{
        if(!object || typeof object[key]!=='function')return;
        const original=object[key];
        object[key]=function(...args){
            if(!data?.measure)return original.apply(this,args);
            const a=now();
            try{return original.apply(this,args);}
            finally{data[category]+=now()-a;}
        };
    };
    time(f,'draw','draw');
    time(f,'change','change');
    time(Storage.prototype,'setItem','storage');
    time(Storage.prototype,'getItem','storage');
    const gl=cc.game.canvas.getContext('webgl2')||cc.game.canvas.getContext('webgl');
    for(const key of ['texImage2D','texSubImage2D','compressedTexImage2D'])time(gl,key,'textures');
    let renderStart=0;
    cc.director.on(cc.Director.EVENT_BEFORE_DRAW,()=>{renderStart=now();});
    function listen(type,fn){window.addEventListener(type,fn,{capture:true,passive:true});}
    listen('touchstart',()=>{
        const d=data;if(!d || d.down!=null)return;
        d.down=now();
        cc.director.once(after,()=>{
            const visible=d.id.endsWith('-tab')?f.pressed?.id===('tab'+(d.want==='shop'?1:2)):
                f.dragging && f.site===d.want && f.scene.signs.some(s=>s.scale.x!==1);
            if(visible)d.feedback=now()-d.down;
            d.touched=f.pressed?.id || f.site;
            d.pressDrawn=true;
        });
    });
    listen('touchend',()=>{
        const d=data;if(!d || d.up!=null)return;
        d.up=now();d.measure=true;
        cc.director.once(after,()=>{
            d.measure=false;d.graphics=now()-renderStart;
            d.opened=f.page===d.want&&!f.pending&&!f.blocking&&f.buttons.some(b=>
                b.id.startsWith(d.want==='shop'?'market-crop-':'stock-'));
            d.wrong=f.page!=='land'&&!d.opened;
            if(d.opened)d.ready=now()-d.up;
            d.finished=true;
        });
    });
    const heap=()=>performance.memory?.usedJSHeapSize;
    function nodes(n){return 1+n.children.reduce((sum,child)=>sum+nodes(child),0);}
    const requests=()=>performance.getEntriesByType('resource').length;
    window.tablet={
        frame, metrics:()=>({nodes:nodes(cc.director.getScene()),heap:heap(),requests:requests()}),
        start:([id,want,x,y,jitter])=>{
            const p=screenPoint([x,y]);
            data={id,want,draw:0,storage:0,change:0,textures:0,before:requests()};
            return [p,{...p,x:p.x+jitter}];
        },
        async after(flag){
            for(let i=0;i<6&&!data[flag];i++)await frame();
            if(!data[flag])throw Error('Touch did not reach '+flag+' '+JSON.stringify(data));
        },
        stop(){
            const d=data;data=null;
            d.newRequests=requests()-d.before;
            delete d.before;delete d.measure;delete d.finished;delete d.pressDrawn;delete d.down;delete d.up;
            return d;
        },
    };
}

async function serve(root) {
    const mime = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json',
        '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg',
        '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.svg': 'image/svg+xml' };
    const server = http.createServer((req, res) => {
        if (req.method !== 'GET') return res.writeHead(405).end();
        try {
            const url = new URL(req.url, 'http://127.0.0.1');
            if (url.pathname === '/favicon.ico') return res.writeHead(204).end();
            const name = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
            const file = fs.realpathSync(path.join(root, name));
            const relative = path.relative(root, file);
            if (relative.startsWith('..') || path.isAbsolute(relative) || !fs.statSync(file).isFile())
                return res.writeHead(404).end();
            res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
            fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
        } catch { res.writeHead(404).end(); }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return { server, origin: 'http://127.0.0.1:' + server.address().port };
}

const epoch = Date.UTC(2026, 0, 1, 12);
const key = 'naiwa.garden.local:save';
function save(count, patch) {
    const fresh = () => ({
        level: 2, xp: 0, coins: 112, seeds: [6, 1, 0, 0, 0, 0], stock: [0, 0, 0, 0, 0, 0],
        plots: Array(6).fill(null), dogUntil: 0, bags: 2, day: -1, orders: 0,
        log: [], picked: 0, visits: 0, ticket: { id: 0, i: 0, qty: 3, price: 17 }, picnic: 0,
    });
    const self = { ...fresh(), plots: Array(count).fill(null), ...patch };
    return JSON.stringify({ formatVersion: 1, namespace: 'naiwa.garden.local', schemaVersion: 1,
        revision: 8, appliedKeys: [], data: { self, homes: [fresh(), fresh(), fresh()], season: epoch, visit: epoch } });
}
// Resolve stage coordinates with the actual Cocos camera. Inputs go through Chromium's touch dispatcher.
async function exercise(browser, origin, width, height, saved, inset,dpr,dir,label, clock=epoch) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true,
        deviceScaleFactor: dpr, storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: key, value: saved }] }] } });
    try {
        const page = await context.newPage(), client = await context.newCDPSession(page), errors = [];
        if(cpuFactor>1)await client.send('Emulation.setCPUThrottlingRate',{rate:cpuFactor});
        page.on('pageerror', e => errors.push(e.message));
        page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
        await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
        await page.addInitScript(time => {
            const actual = Date.now, start = actual();
            window.advance = delta => { time += delta; };
            Date.now = () => time + actual() - start;
        }, clock);
        await page.goto(origin);
        await page.waitForFunction(() => !!window.System?.import);
        await page.evaluate(async inset => {
            window.engine = await System.import('cc');
            if (!inset) return;
            // Only the geometry supplied to the game is simulated. No change to the Web export.
            window.wx = { getMenuButtonBoundingClientRect: () => ({ bottom: inset.capsule }),
                getWindowInfo: () => ({ windowHeight: innerHeight }) };
            engine.sys.getSafeAreaRect = () => {
                const v = engine.view.getVisibleSize(), unit = v.height / innerHeight;
                return new engine.Rect(0, inset.bottom * unit, v.width, v.height - (inset.top + inset.bottom) * unit);
            };
        }, inset);
        await page.waitForFunction(() => {
            const app = engine.director.getScene()?.getChildByName('Canvas')?.getComponent('NaiwaPreviewBootstrap');
            return !!app?.simulation && !app.startup;
        });
        await page.evaluate(() => {
            const canvas = engine.director.getScene().getChildByName('Canvas');
            const stage = canvas.getChildByName('IslandStage').getComponent(engine.UITransform);
            const app = canvas.getComponent('NaiwaPreviewBootstrap');
            window.farm = () => app.maps.farm;
            window.screenPoint = ([x, y]) => {
                const world = stage.convertToWorldSpaceAR(new engine.Vec3(x, y, 0));
                const pos = canvas.getComponent(engine.Canvas).cameraComponent.worldToScreen(world, new engine.Vec3());
                const el = engine.game.canvas, rect = el.getBoundingClientRect();
                const px = rect.left + pos.x * rect.width / el.width, py = rect.bottom - pos.y * rect.height / el.height;
                if (!(px > 0 && px < innerWidth && py > 0 && py < innerHeight)) throw Error('Offscreen target ' + [x, y]);
                return { x: px, y: py, id: 1 };
            };
        });
        const frames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
        const send = (type, point) => client.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
        const sampleMemory = async () => {
            await client.send('HeapProfiler.collectGarbage');
            return page.evaluate(()=>tablet.metrics());
        };
        const hold = async (...path) => {
            const points = await page.evaluate(points => points.map(screenPoint), path);
            await send('touchStart', points[0]);
            for (const point of points.slice(1)) await send('touchMove', point);
            await frames();
        };
        const release = async () => { await send('touchEnd'); await frames(); };
        const drag = async (...path) => { await hold(...path); await release(); };
        await frames();
        const mapMs = await page.evaluate(()=>performance.now());
        if (inset) {
            const [top, bottom] = await page.evaluate(() => [screenPoint([0, 388]).y, screenPoint([0, -388]).y]);
            assert.ok(top >= inset.capsule + 4 && bottom <= height - inset.bottom + 1, JSON.stringify({ top, bottom, inset }));
            console.log('Simulated safe area', width, height, 'visible span', top.toFixed(1), bottom.toFixed(1));
        }
        const enterMs=await page.evaluate(()=>performance.now());
        await drag([0, -324]);
        await page.waitForFunction(() => farm()?.scene.ready);
        await frames();
        const enteredMs=await page.evaluate(()=>performance.now());
        const goHome=async()=>{if(await page.evaluate(()=>farm().page!=='land'))await drag([-146,-337]);};
        const capture=tag=>page.screenshot({path:path.join(dir,tag+'-'+width+'.png')});
        await page.evaluate(probes);
        const run=async(item,jitter=0,photo='')=>{
            const points=await page.evaluate(o=>tablet.start(o),[...item,jitter]);
            await send('touchStart',points[0]);
            await page.evaluate(()=>tablet.after('pressDrawn'));
            if(photo)await capture(photo+'-press');
            if(jitter)await send('touchMove',points[1]);
            await send('touchEnd');
            await page.evaluate(()=>tablet.after('finished'));
            const d=await page.evaluate(()=>tablet.stop());
            if(photo)await capture(photo);
            await goHome();
            return d;
        };
        const info=await page.evaluate(()=>({
            dpr:devicePixelRatio, orientation:screen.orientation.type,
            scale:screenPoint([1,0]).x-screenPoint([0,0]).x,
            first:tablet.metrics(),snapshot:[farm().me.coins,farm().me.plots.length]
        }));
        Object.assign(info,{mapMs:Math.round(mapMs),enterMs:Math.round(enteredMs-enterMs),fromNavigationMs:Math.round(enteredMs)});
        assert.deepEqual(info.snapshot,[112,9]);
        const wallet=()=>page.evaluate(()=>{
            const {coins,stock,seeds,bags,plots}=farm().me;
            return {coins,stock,seeds,bags,plots};
        });
        const before=await wallet();
        await capture('field');
        const cold=[];
        for(const target of targets.slice(0,2))cold.push(await run(target,0,target[0]));
        const warm=await sampleMemory();
        const sample=[],jitter=[],hardDrag=[];
        for(let r=0;r<rounds;r++)for(const target of targets)sample.push(await run(target));
        const afterHot=await sampleMemory();
        for(let r=0;r<6;r++)for(const target of targets)jitter.push(await run(target,r%2?-10:10));
        for(const target of targets) {
            await drag(target.slice(-2),[0,10],target.slice(-2));
            hardDrag.push(await page.evaluate(()=>farm().page!=='land'||farm().blocking));
            await goHome();await drag([158,280]);
        }
        // Cancel, blur and non-interactive SHOW_ALL side gutters.
        await hold([-106,115]);await send('touchCancel');await frames();
        assert.equal(await page.evaluate(()=>farm().page),'land');
        await hold([118,115]);await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await release();
        assert.equal(await page.evaluate(()=>farm().page),'land');
        await send('touchStart',{x:15,y:height/2,id:1});await release();
        assert.equal(await page.evaluate(()=>farm().page),'land');
        await drag([100,280]);await drag([0,0],[-23,26]);
        const shifted=await page.evaluate(()=>{
            const {x,y,zoom}=farm().scene.lens;return [x+zoom*118,y+zoom*115];
        });
        await drag(shifted);
        assert.equal(await page.evaluate(()=>farm().page),'shop','zoomed shop');
        await goHome();
        // A second tap in the building's old location must never reach a transaction.
        for(const target of targets.slice(0,4)){
            const [,,x,y]=target;
            const start=await page.evaluate(()=>performance.now());
            await drag([x,y]);await drag([x,y]);
            assert.deepEqual(await page.evaluate(()=>[farm().page,farm().blocking]), [target[1],false]);
            assert.ok(await page.evaluate(t=>performance.now()-t,start)<318,'repeat guard timing skew');
            await goHome();
        }
        // Exercise native Cocos lifecycle listeners while a finger owns a storefront.
        await hold([118,115]);
        await page.evaluate(()=>{engine.game.emit(engine.Game.EVENT_HIDE);engine.game.emit(engine.Game.EVENT_SHOW);});
        await release();
        assert.equal(await page.evaluate(()=>farm().page),'land');
        for(let k=0;k<12;k++){
            const [_,target,x,y]=targets[4+k%2];
            await drag([x,y]);
            assert.equal(await page.evaluate(()=>farm().page),target);
        }
        await goHome();
        if(['1.1.18','1.1.19','1.1.20','1.1.21','1.1.22','1.1.23','1.1.24','1.1.25'].includes(label)){
            // Keep these fault injections separate from the timing sample. No network or
            // save is touched. The recognizer must discard a tap when the world changed.
            await drag([158,280]);
            for(const point of [[118,115],[0,-337]]){
                const land=()=>page.evaluate(()=>farm().page==='land'&&!farm().blocking);
                const pending=value=>page.evaluate(v=>{farm().pending=v;},value);
                await pending(true);await drag(point);await pending(false);
                assert.ok(await land(),'pending at down');
                await hold(point);await pending(true);await release();await pending(false);
                assert.ok(await land(),'pending at up');
                await hold(point);await page.evaluate(()=>advance(86400000));await release();
                assert.ok(await land(),'midnight invalidated the original stamp');
                await page.evaluate(()=>advance(1200));await frames();
            }
            // Hit stock near its right edge, wobble onto picnic. Keep the original
            // building, never retarget to another activity. Test the inverse priority too.
            await drag([-70,115],[-62,115]);
            assert.equal(await page.evaluate(()=>farm().page),'stock');
            await goHome();await drag([-45,120]);
            assert.equal(await page.evaluate(()=>farm().page),'picnic');
            await goHome();
            // An explicit pan starting outside a facade crosses it without opening.
            await drag([40,95],[118,115]);
            assert.ok(await page.evaluate(()=>farm().page==='land'&&farm().scene.lens.x>0));
            await drag([158,280]);
        }
        assert.deepEqual(await wallet(),before,'entry never buys or consumes');
        const endpoints=await sampleMemory();
        const result={label,width,height,cpuFactor,inset,info,cold,warm,afterHot,hot:aggregate(sample),
            shake:aggregate(jitter),misfires:hardDrag.filter(Boolean).length,endpoints,errors};
        console.log(label,width+'×'+height,'taps',sample.length,'miss',sample.filter(d=>!d.opened).length,'jitter misses',jitter.filter(d=>!d.opened).length,'false opens',result.misfires,'ready',quantiles(sample.map(x=>x.ready)));
        fs.writeFileSync(path.join(dir,'results-'+width+'.json'),JSON.stringify({...result,sample,jitter},null,2));
        assert.deepEqual(errors,[]);
        assert.equal(result.misfires,0);
        assert.ok(!sample.some(d=>!d.opened||d.wrong));
        if(['1.1.18','1.1.19','1.1.20','1.1.21','1.1.22','1.1.23','1.1.24','1.1.25'].includes(label)){
            assert.ok(!jitter.some(d=>!d.opened||d.wrong),'slight movement should remain on target');
            assert.ok(!sample.some(d=>!Number.isFinite(d.feedback)),'every hot tap has press feedback');
            for(const [name,t] of Object.entries(result.hot)){
                assert.ok(t.feedback[1]<=100&&t.ready[1]<=300,'P95 did not meet target for '+name);
            }
        }
    } finally { await context.close(); }
}
async function main(){
    if(process.argv.length<3)throw Error('Pass at least one Web Mobile export');
    const browser=await chromium.launch({ executablePath: process.env.V2_CHROME, headless: true,
        args: ['--mute-audio','--enable-precise-memory-info'] });
    try{
        console.log('Chrome '+browser.version());
        for(const folder of process.argv.slice(2)){
            const root=fs.realpathSync(folder);
            const script=fs.readFileSync(path.join(root,'assets/main/index.js'),'utf8');
            const label=script.match(/1\.1\.(?:1[5-9]|2[0-2])/)?.[0];
            assert.ok(label);
            const dir=path.join(output,cpuFactor===1?label:label+'-cpu'+cpuFactor);fs.mkdirSync(dir,{recursive:true});
            const {server,origin}=await serve(root);
            try{
                for(const [width,height,dpr] of viewports){
                    if(process.env.FARM_TABLET_WIDTH&&Number(process.env.FARM_TABLET_WIDTH)!==width)continue;
                    await exercise(browser,origin,width,height,save(9,{stock:[8,4,0,0,0,0]}),
                        {capsule:68,top:38,bottom:20},dpr,dir,label);
                }
            }finally{server.close();}
        }
    }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
