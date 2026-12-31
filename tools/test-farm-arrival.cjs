'use strict';
// Node 24. Like test-farm-touch.cjs, use only a local Web Mobile export and a new browser context per run.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { V2_PLAYWRIGHT, V2_CHROME, V2_ARRIVAL_SHOTS } = process.env;
assert(process.argv[2] && V2_PLAYWRIGHT && V2_CHROME,
    'Set V2_PLAYWRIGHT and V2_CHROME, then run node tools/test-farm-arrival.cjs <Web directory> [--baseline]');
const root = fs.realpathSync(process.argv[2]);
const baseline = process.argv.includes('--baseline');
const runtime=fs.readFileSync(path.join(root,'assets/main/index.js'),'utf8');
const barn=runtime.includes('big-barn'), hilly=runtime.includes('bloom-friends');
const resourceId = file => JSON.parse(fs.readFileSync(path.resolve(__dirname,'../assets/naiwa-orchard/'+file+'.meta'),'utf8')).uuid;
const uuid=resourceId('milk-valley.jpg');
const fieldAssets={banks:'riverbanks.jpg',green:'riverside.png',harvest:'hill-harvest.png',summer:'summer-harvest.png'};
const herdAssets={pasture:'barn-friends.png',bloom:'bloom-friends.png',hill:'hill-friends.png',
    meadow:'meadow-friends.png',wings:'barn-wings.png',barn:'big-barn.jpg'};
const lateTextures=Object.values(herdAssets).map(resourceId);
const origin = 'http://127.0.0.1:8080';

async function measure(browser, scenario) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
        isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const gate = Promise.withResolvers(), errors = [];
    const fieldFail=Object.hasOwn(fieldAssets,scenario),herdFail=Object.hasOwn(herdAssets,scenario);
    let entered=false;const early=[];
    let requests = 0, failedLoads=0, fail = scenario === 'retry', blockAtlas = herdFail||fieldFail;
    const target=blockAtlas?resourceId(fieldAssets[scenario]??herdAssets[scenario]):null;
    try {
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        // Hold only the chosen image. The engine, audio and texture descriptors load normally.
        await page.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204 });
            const file = path.join(root, decodeURIComponent(url.pathname.slice(1)) || 'index.html');
            if (!fs.existsSync(file) || path.relative(root, fs.realpathSync(file)).startsWith('..') || !fs.statSync(file).isFile()) {
                errors.push('Missing local file ' + url.pathname);
                return route.fulfill({ status: 404 });
            }
            const image=/\.(?:png|jpg)$/.test(file), name=path.basename(file);
            if(!entered&&image&&lateTextures.some(id=>name.startsWith(id)))early.push(name);
            if (blockAtlas && name.startsWith(target) && image) {
                failedLoads++;return route.abort('failed');
            }
            if (path.basename(file).startsWith(uuid) && file.endsWith('.jpg')) {
                requests++;
                if (scenario !== 'warm' && !herdFail && !fieldFail) await gate.promise;
                if (fail) return route.abort('failed');
            }
            return route.fulfill({ path: file });
        });
        await page.goto(origin);
        await page.waitForFunction(() => !!window.System?.import);
        await page.evaluate(async () => { window.ccEngine = await System.import('cc'); });
        await page.waitForFunction(() => !!ccEngine.director.getScene()?.getChildByName('Canvas')
            ?.getComponent('NaiwaPreviewBootstrap')?.maps);
        await page.evaluate(() => {
            const cc = ccEngine, canvas = cc.director.getScene().getChildByName('Canvas');
            const stage = canvas.getChildByName('IslandStage');
            window.maps = canvas.getComponent('NaiwaPreviewBootstrap').maps;
            window.action = () => stage.getChildByPath('MapHome/farmCard/Action').getComponent(cc.Label).string;
            window.screenPoint = ([x, y]) => {
                const world = stage.getComponent(cc.UITransform).convertToWorldSpaceAR(new cc.Vec3(x, y, 0));
                const pos = canvas.getComponent(cc.Canvas).cameraComponent.worldToScreen(world, new cc.Vec3());
                const el = cc.game.canvas, rect = el.getBoundingClientRect();
                return [rect.left + pos.x * rect.width / el.width, rect.bottom - pos.y * rect.height / el.height];
            };
            window.arrival = { incomplete: 0, firstMs: null, readyMs: null };
            window.menuTime = performance.now();
            const farm = stage.getChildByName('FarmIsland');
            let release;
            window.addEventListener('touchend', () => { release ??= performance.now(); }, true);
            cc.director.on(cc.Director.EVENT_AFTER_DRAW, () => {
                if (!farm.activeInHierarchy || release === undefined) return;
                const elapsed = Math.round(performance.now() - release);
                arrival.firstMs ??= elapsed;
                const dairy = farm.getChildByPath('MilkValley/Landscape/Dairy');
                if (maps.farm?.scene.ready && dairy?.activeInHierarchy && dairy.getComponent(cc.Sprite).spriteFrame?.texture) {
                    arrival.readyMs ??= elapsed;
                } else arrival.incomplete++;
            });
        });
        const tap = async (x, y) => page.touchscreen.tap(...await page.evaluate(point => screenPoint(point), [x, y]));
        const enter = () => tap(0, -324);
        const capture = async name => {
            if (V2_ARRIVAL_SHOTS) await page.screenshot({ path: path.join(V2_ARRIVAL_SHOTS, scenario + '-' + name + '.png') });
        };
        if (!baseline) {
            // In the slow case, tap as soon as the map accepts input, even before idle preloading.
            if (scenario !== 'slow') await page.waitForFunction(() => maps.farmLandscape.loading || maps.farmLandscape.loaded);
            if (scenario === 'warm') {
                await page.waitForFunction(() => maps.farmLandscape.ready);
                await page.evaluate(() => { window.prepared = maps.farmLandscape.scenery; });
            }
            assert.equal(await page.evaluate(() => !maps.farm && maps.current === 'home'
                && !localStorage.getItem('naiwa.garden.local:save')), true, 'Warming must not open a save');
        }
        // Give both builds the same short dwell on the menu for the ordinary entry comparison.
        if (scenario === 'warm') await page.waitForFunction(() => performance.now() - menuTime >= 350);
        if(barn)assert.deepEqual(early,[],'farm preloading must not load ranch textures on the world map');
        entered=true;
        await enter();
        if (fieldFail) {
            await page.waitForFunction(()=>!maps.farmWaiting && action()==='点此重试');
            assert.ok(failedLoads>0);
            assert.ok(await page.evaluate(()=>maps.current==='home'&&!maps.farm&&!localStorage.getItem('naiwa.garden.local:save')));
            await capture('retry');
            blockAtlas=false;await enter();
            await page.waitForFunction(()=>maps.farm?.scene.ready);
            await page.waitForFunction(()=>arrival.readyMs!==null);
            assert.equal(await page.evaluate(()=>arrival.incomplete),0);
            assert.deepEqual(errors,[]);
            await capture('restored');
            console.log('PASS '+scenario+': blocked harvest atlas, no save, manual retry');
            return;
        }
        if (herdFail) {
            await page.waitForFunction(() => maps.current === 'farm' && maps.farm.scene.ready);
            const read = () => page.evaluate(() => maps.farm.me);
            const before = await read();
            await tap(144, -255); // take the sign beside the bridge
            await page.waitForFunction(() => maps.farm.buttons.some(b => b.id === 'ranch-retry'));
            await capture('retry');
            assert.ok(!await page.evaluate(() => maps.farm.buttons.some(b => b.id.startsWith('ranch-pen'))));
            await tap(-70, 150);
            blockAtlas = false;
            await tap(...await page.evaluate(()=>{
                const b=maps.farm.buttons.find(b=>b.id==='ranch-retry');
                if(!b)throw Error('touch outside retry target changed the scene');
                return [b.x,b.y];
            }));
            // 1.1.15 predates the strawberry gate. Its first visit must show pens.
            const gated=!runtime.includes('1.1.15');
            await page.waitForFunction(id=>maps.farm.buttons.some(b=>b.id===id),gated?'ranch-locked':'ranch-pen-0');
            await capture('restored');
            assert.equal(await page.evaluate(()=>maps.farm.buttons.some(b=>b.id.startsWith('ranch-pen'))),!gated);
            assert.deepEqual(await read(), before);
            assert.deepEqual(errors, []);
            assert.ok(failedLoads>0);console.log('PASS '+scenario+': missing atlas, no pen action, manual retry, unchanged save');
            return;
        }
        if (scenario === 'warm' && !baseline) {
            await enter();
            assert.equal(await page.evaluate(() => maps.farm?.page), 'land', 'A second tap opened a farm tab');
            assert.equal(await page.evaluate(() => maps.farm.scene.world.getChildByName('Landscape') === prepared), true,
                'The map built the landscape twice');
        } else if (scenario !== 'warm') {
            if (baseline) await page.waitForFunction(() => arrival.incomplete >= 3);
            else {
                await enter();
                await page.waitForFunction(() => maps.farmWaiting && action() === '加载中…');
                assert.equal(await page.evaluate(() => maps.current === 'home' && !maps.farm), true);
            }
            await capture('waiting');
            if (scenario === 'switch') {
                await tap(0, 12);
                await page.waitForFunction(() => maps.current === 'pool' && !maps.farmWaiting);
            }
            if (scenario === 'cancel') await page.evaluate(() => window.dispatchEvent(new Event('blur')));
            gate.resolve();
            if (scenario === 'cancel') {
                await page.waitForFunction(() => maps.farmLandscape.ready);
                assert.equal(await page.evaluate(() => !maps.farm && !maps.farmWaiting && maps.current === 'home'), true);
                await enter();
            }
            if (scenario === 'switch') {
                await page.waitForFunction(() => maps.farmLandscape.loaded);
                assert.equal(await page.evaluate(() => maps.current), 'pool', 'Late texture stole navigation');
                await tap(-147, 356);
                await page.waitForFunction(() => maps.current === 'home' && maps.farmLandscape.ready);
                await enter();
            }
            if (scenario === 'retry') {
                await page.waitForFunction(() => !maps.farmWaiting && maps.farmLandscape.failed && action() === '点此重试');
                await capture('retry');
                fail = false;
                await enter();
            }
        }
        await page.waitForFunction(() => arrival.readyMs !== null);
        await capture('ready');
        const count = requests;
        if (scenario === 'retry') assert.ok(count > 1);
        else assert.equal(count, 1, 'Duplicate JPEG download');
        await page.evaluate(() => { window.firstGame = maps.farm; });
        await tap(-147, 351);
        await page.waitForFunction(() => maps.current === 'home');
        await enter();
        await page.waitForFunction(() => maps.current === 'farm' && maps.farm.scene.ready);
        assert.equal(await page.evaluate(() => maps.farm === firstGame && maps.farm.me.plots.length === 6), true);
        assert.equal(requests, count, 'Downloaded again on return');
        const result = await page.evaluate(() => arrival);
        if (!baseline) assert.equal(result.incomplete, 0, 'Farm was drawn without the village');
        assert.deepEqual(errors, []);
        console.log(baseline ? 'BASELINE' : 'PASS', scenario, { ...result, requests });
    } finally {
        gate.resolve();
        await context.close();
    }
}

async function main() {
    const browser = await require(V2_PLAYWRIGHT).chromium.launch({ executablePath: V2_CHROME, headless: true, args: ['--mute-audio'] });
    try {
        const scenarios = ['warm','slow','switch','cancel','retry','pasture'];
        if(runtime.includes('riverbanks'))scenarios.push('banks','green');
        if(hilly)scenarios.push('bloom','harvest');
        if(barn)scenarios.push('summer','hill','meadow','wings','barn');
        if(V2_ARRIVAL_SHOTS)fs.mkdirSync(V2_ARRIVAL_SHOTS,{recursive:true});
        for(const scenario of baseline?['warm','slow']:scenarios) await measure(browser,scenario);
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
