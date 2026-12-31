'use strict';
// Node 24: V2_PLAYWRIGHT=<module> V2_CHROME=<executable> node tools/test-farm-touch.cjs build/farm-iso-web-2
// Use only the exported game. Fixtures go into disposable browser contexts, never player storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');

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
const sprout = () => ({ crop: 0, start: epoch, end: epoch + 30000, wet: false, fed: false,
    trouble: '', cared: false, taken: [] });

// Resolve stage coordinates with the actual Cocos camera. Inputs go through Chromium's touch dispatcher.
async function exercise(browser, origin, width, height, saved, scenario, inset, clock=epoch, recovery) {
    if (process.env.FARM_CASES && !new RegExp(process.env.FARM_CASES).test(scenario.name)) return;
    const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true,
        deviceScaleFactor: 2, storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: key, value: saved }] }] } });
    try {
        const page = await context.newPage(), client = await context.newCDPSession(page), errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
        await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
        await page.addInitScript(time => {
            const actual = Date.now, start = actual();
            window.advance = delta => { time += delta; };
            Date.now = () => time + actual() - start;
        }, clock);
        if(recovery)await recovery(page);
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
        const hold = async (...path) => {
            const points = await page.evaluate(points => points.map(screenPoint), path);
            await send('touchStart', points[0]);
            for (const point of points.slice(1)) await send('touchMove', point);
            await frames();
        };
        const release = async () => { await send('touchEnd'); await frames(); };
        const drag = async (...path) => { await hold(...path); await release(); };
        const button = id => page.evaluate(id => {
            const control = farm().buttons.find(b => b.id === id);
            if (!control) throw Error('Missing ' + id + ' among ' + farm().buttons.map(b => b.id).join(', '));
            return [control.x, control.y];
        }, id);
        const hit = async id => {
            if (/^(ranch-|market-animal-|market-zone-|barn-)/.test(id))
                await page.waitForFunction(id=>{
                    const f=farm();
                    if(f.page==='land'&&f.hive&&/^ranch-(confirm|cancel)$/.test(id))
                        return f.ranch.offer?.i===6&&f.hive.root.activeInHierarchy;
                    return f.ranch.scene.ready;
                },id,{timeout:5000});
            return drag(await button(id));
        };
        const field = id => page.evaluate(id => {
            const { x, y } = farm().scene.lens.center(id);
            return [x, y];
        }, id);
        const go = async id => drag(await field(id));
        const camera = () => page.evaluate(() => {
            const { x, y, zoom } = farm().scene.lens;
            return [x, y, zoom];
        });
        const read = () => page.evaluate(() => farm().me);
        await frames();
        if (inset) {
            const [top, bottom] = await page.evaluate(() => [screenPoint([0, 388]).y, screenPoint([0, -388]).y]);
            assert.ok(top >= inset.capsule + 4 && bottom <= height - inset.bottom + 1, JSON.stringify({ top, bottom, inset }));
            console.log('Simulated safe area', width, height, 'visible span', top.toFixed(1), bottom.toFixed(1));
        }
        await drag([0, -324]);
        await page.waitForFunction(() => farm()?.scene.ready);
        let deferred;
        if(!recovery){
            const initial = JSON.parse(saved).data.self;
            const {tasks, yard, ...economic} = await read();
            const {tasks: oldTasks, yard: oldYard, ...expected} = initial;
            for(const name of ['seeds','stock'])while(expected[name].length<12)expected[name].push(0);
            if(!economic.houses&&process.argv.includes('--before')){
                expected.barn??=(initial.ranch?.pens.some((p,i)=>i>=4&&p.owned)||initial.ranch?.collected>=15&&initial.level>=5?2:1);
            }else if(!initial.houses){
                const open=!!(oldTasks?.open||oldTasks?.id>8||oldTasks?.id===8&&oldTasks.count>=3||initial.ranch?.pens.some(p=>p.owned));
                const hill=(initial.ranch?.collected??0)*2+(oldTasks?.bonusXp??0)>=30&&initial.level>=5;
                const tier=open?(initial.barn??(hill?2:1))+1:1;
                const at=economic.houses.at;
                if(open)assert.ok(at>=Math.max(clock,initial.ranch?.at??0)&&at<=await page.evaluate(()=>Date.now()));
                else assert.equal(at,0);
                expected.houses={version:1,small:tier,large:tier,revision:0,at,grass:2,nextAt:open?at+7200000:0};
                initial.ranch?.pens.forEach((p,i)=>{
                    if(!p.owned)return;
                    const house=i%2?'large':'small';
                    expected.houses[house]=Math.max(expected.houses[house],1+Math.floor(i/2));
                });
                delete expected.barn;
            }
            assert.deepEqual(economic,expected,'entry cannot spend or change the previous farm');
            if(oldYard)assert.deepEqual(yard,oldYard);
            assert.equal(tasks.version,2);
            assert.equal(tasks.id,oldTasks?.id??1);
            assert.equal(tasks.daily.length,3);
            assert.equal(tasks.gems,oldTasks?.gems??0);
            // A migration with no refresh is deliberately kept in memory until the first transaction.
            const raw=await page.evaluate(key=>localStorage.getItem(key),key);
            const disk=JSON.parse(raw);
            if(disk.schemaVersion<3 && economic.houses){
                assert.equal(raw,saved,'opening an old farm must leave its original bytes intact');
                deferred=await read();
            }else assert.deepEqual(disk.data.self,await read());
        }
        const capture = async tag => {
            if (!process.env.FARM_SHOTS) return;
            fs.mkdirSync(process.env.FARM_SHOTS,{recursive:true});
            await frames();
            await page.screenshot({path:path.join(process.env.FARM_SHOTS,tag+'-'+width+'.png')});
        };
        await scenario({ page, hold, release, drag, hit, button, go, field, camera, read, capture });
        if(!recovery){
            const raw=await page.evaluate(key=>localStorage.getItem(key),key);
            if(deferred && raw===saved)assert.deepEqual(await read(),deferred,'a changed farm must have a matching write');
            else assert.deepEqual(JSON.parse(raw).data.self,await read());
        }
        assert.deepEqual(errors, []);
        console.log('PASS', width + '×' + height, scenario.name);
    } catch(e) {
        if(process.env.FARM_SHOTS){fs.mkdirSync(process.env.FARM_SHOTS,{recursive:true});await context.pages()[0]?.screenshot({path:path.join(process.env.FARM_SHOTS,'error-'+scenario.name+'-'+width+'.png')});}
        console.error(scenario.name,width);throw e;
    } finally { await context.close(); }
}

async function refillCare({ page, read, go, hit, field, camera, button, hold, release, drag }) {
    const before = await read();
    await hit('lens-zoom');
    await drag([0, 0], [17, 43]);
    const view = await camera();
    assert.ok(view[0] > 0 && view[1] > 0 && view[2] === 1.2);
    await go(0);
    await hit('seed-pick-0');
    await hit('market-cancel');
    assert.deepEqual(await read(), before);
    await go(0);
    await hit('seed-pick-0');
    const yes = await button('market-confirm-refill');
    await drag(yes);
    await drag(yes);
    const bought = await read();
    assert.deepEqual([bought.coins, bought.seeds[0], bought.plots[0].crop, bought.plots[0].wet], [0, 0, 0, false]);
    assert.deepEqual(await camera(), view);
    // The countdown for the lower plot must not capture a tap on its upper neighbor.
    await go(1);
    await go(0);
    const wet = await read();
    assert.ok(wet.plots[0].wet && wet.plots[1].wet);
    await page.evaluate(() => advance(350)); // End the same-location double-tap guard before deliberately reusing plot 0.
    await go(0);
    await hit('feed-cancel');
    assert.deepEqual(await read(), wet);
    await hold(await field(0));
    assert.equal(await page.evaluate(() => farm().site), 0);
    await page.evaluate(() => advance(31000));
    await release();
    assert.deepEqual(await read(), wet, 'Pressing a seedling must not harvest it when it ripens under the finger');
    await go(0);
    const ripe = await read();
    assert.deepEqual([ripe.plots[0], ripe.stock[0], ripe.bags], [null, 5, 2]);
}

async function bulkShopStock({ page, go, read, hit, button, hold, release, drag }) {
    const before = await read();
    await go(0);
    await hit('pick-all');
    await hit('seed-pick-0');
    await hit('batch-sow');
    assert.deepEqual(await read(), before);
    await hit('market-confirm-bulk');
    const stocked = await read();
    assert.deepEqual([stocked.coins, stocked.seeds[0], stocked.plots], [109, 7, before.plots]);
    await hit('batch-sow');
    const planted = await read();
    assert.equal(planted.seeds[0], 0);
    assert.ok(planted.plots.every(p => p?.crop === 0));
    await hit('tab1');
    await hit('market-crop-1');
    const pay = await button('market-confirm-buy'), [x, y] = pay;
    await drag(pay, [x + 55, y]); // Movement stays within the wide button.
    assert.deepEqual(await read(), planted);
    await drag(pay, [x, y + 100], pay);
    assert.deepEqual(await read(), planted);
    await hold(pay);
    assert.equal(await page.evaluate(() => farm().pressed?.id), 'market-confirm-buy');
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_HIDE));
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_SHOW));
    await release();
    assert.deepEqual(await read(), planted);
    await hit('market-crop-1');
    await hit('market-more');
    await hit('market-more');
    await hit('market-confirm-buy');
    const purchased = await read();
    assert.deepEqual([purchased.coins, purchased.seeds[1], purchased.plots], [91, 4, planted.plots]);
    await hit('tab2');
    await hit('stock-crop-2');
    await hit('stock-extra-2');
    const sold = await read();
    assert.deepEqual(sold.stock, [12, 5, 5, 10, 8, 9, 0, 0, 0, 0, 0, 0]);
    assert.equal(sold.coins - purchased.coins, 168);
}

async function lastBag({ page, go, hit, read, button }) {
    await go(0);
    await hit('plot-detail-0');
    await hit('feed-0');
    const fed = await read();
    assert.equal(fed.bags, 0);
    assert.ok(fed.plots[0].fed);
    await go(1);
    await hit('plot-detail-1');
    await hit('refill-bag');
    await button('market-tasks');
    assert.ok(!await page.evaluate(() => farm().buttons.some(b => b.id === 'market-confirm-bag')));
    await hit('market-cancel');
    assert.equal((await read()).coins, fed.coins);
    assert.equal((await read()).bags, 0);
    assert.ok((await read()).plots[1].wet);
    await hit('tab1');
    await hit('market-crop-1');
    await hit('market-cancel');
    await hit('tab0');
}

async function harvestCorners({ read, hit, go, drag, camera }) {
    await hit('lens-zoom');
    await drag([0, 15], [-46, 99]);
    const [x, y, zoom] = await camera();
    assert.ok(x < 0 && y > 0 && zoom === 1.2);
    assert.equal((await read()).picked, 0);
    for (const i of [12, 9]) {
        await go(i);
        assert.equal((await read()).plots[i], null);
    }
    await drag([0, 15], [92, 15]);
    for (const i of [15, 0]) {
        await go(i);
        assert.equal((await read()).plots[i], null);
    }
    await hit('lens-reset');
    assert.deepEqual(await camera(), [0, 0, 1]);
    await go(14);
    await go(13);
    assert.equal((await read()).picked, 6);
    await hit('batch-reap');
    const final = await read();
    assert.ok(final.plots.every(p => p === null));
    assert.equal(final.picked, 16);
}

async function canopyOverlap({ page, hit, go, read, drag }) {
    // The upper right tomato of plot 1 is in the projection of empty plot 0.
    // Select a packet to ensure tapping that fruit can never plant behind it.
    await go(4);
    await hit('pick-all');
    await hit('seed-pick-0');
    const before = await read();
    assert.equal(await page.evaluate(() => farm().follow), 'plant');
    const point = [-27, 44];
    const sites = await page.evaluate(([x,y]) => {
        const scene = farm().scene;
        return [scene.lens.at({ x,y }), scene.at({ x,y })];
    }, point);
    assert.deepEqual(sites, [0, 1]);
    await drag(point);
    const after = await read();
    assert.deepEqual(after.plots.slice(0, 2), [null, null]);
    assert.equal(after.picked, before.picked + 1);
    assert.equal(after.coins, before.coins);
    assert.deepEqual(after.seeds, before.seeds);
    await go(3);
    await hit('market-cancel');
    assert.deepEqual(await read(), after, 'A hidden packet must never auto-plant');
}

async function expandDeed({ page, hit, read, go, camera, drag, field }) {
    await hit('lens-zoom');
    await drag([0,0],[-20,40]);
    const before = await field(9);
    await go(9);
    await hit('expand-9');
    const f = await read();
    assert.deepEqual([f.coins,f.plots.length,f.plots[9]], [0,10,null]);
    assert.equal((await camera())[2], 1.2);
    const after = await field(9);
    assert.ok(Math.abs(before[0]-after[0]) < 1 && Math.abs(after[1]-before[1]) < 65);
    await go(9);
    await hit('seed-pick-0');
    assert.equal((await read()).plots[9].crop, 0);
    await hit('lens-reset');
    await go(10);
    assert.equal(await page.evaluate(() => farm().buttons.some(b => b.id === 'expand-10')), false);
    await hit('expand-cancel');
    assert.equal((await read()).plots.length, 10);
}

async function noTray({ page, drag, hit, read, go, button, hold, release, field }) {
    const initial = await read();
    const controls = () => page.evaluate(() => farm().buttons.map(b => b.id));
    assert.ok(!(await controls()).some(id => id.startsWith('tool-') || id.startsWith('batch-')));
    // The two right-hand points now belong to the bridge and are covered in crossBridge.
    for (const x of [-132, -44, 44, 132]) {
        await drag([x, -242]);
        if (await page.evaluate(() => farm().trail.walking || farm().page === 'ranch')) {
            await page.waitForFunction(() => farm().page === 'ranch');
            await hit('tab0');
        }
    }
    assert.deepEqual(await read(), initial);
    assert.equal(await page.evaluate(() => farm().blocking), false);
    await go(0);
    await hit('seed-pick-0');
    await button('change-seed');
    await go(1);
    assert.deepEqual((await read()).plots.slice(1), Array(5).fill(null));
    await hit('market-cancel');
    assert.equal((await read()).coins, initial.coins);
    assert.equal((await read()).seeds[0], 0);
    await go(1);
    await hit('seed-pick-1');
    await hit('change-seed');
    await hit('seed-pick-2');
    await go(2);
    assert.deepEqual((await read()).plots.slice(0,3).map(p => p.crop), [0,1,2]);
    await go(0);
    assert.ok((await read()).plots[0].wet);
    await hit('batch-irrigate');
    assert.ok((await read()).plots.slice(0,3).every(p => p.wet));
    await go(1); // A wet tomato still has weeds here. First touch should weed it.
    assert.equal((await read()).plots[1].trouble, '');
    await hit('plot-detail-1');
    const before = await read();
    await hold(await button('feed-1'));
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_HIDE));
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_SHOW));
    await release();
    assert.deepEqual(await read(), before);
    await drag(await field(1), await field(4), await field(1));
    assert.deepEqual(await read(), before);
    assert.ok(!(await controls()).some(id => id.startsWith('feed-')));
}

async function fieldSounds({ page, hit, go, read }) {
    await page.waitForFunction(() => farm().audio.clips.farm_seed && farm().audio.clips.farm_water);
    await go(0);
    await hit('seed-pick-0');
    await page.waitForFunction(() => farm().audio.farmVoices.some(v => v.source.clip === farm().audio.clips.farm_seed));
    await page.waitForTimeout(420);
    await go(0);
    assert.equal((await read()).plots[0].wet, true);
    await page.waitForFunction(() => farm().audio.farmVoices.some(v => v.source.clip === farm().audio.clips.farm_water));
    await page.waitForTimeout(450);
    const audio = await page.evaluate(() => {
        const a = farm().audio;
        const active = () => a.farmVoices.filter(v => v.hold > 0).map(v => [v.source.clip.name, v.source.volume]);
        a.farmFx('water');
        for (let i=0;i<20;i++) a.farmFx('irrigate');
        const one = active();
        a.tick(.14);
        a.farmFx('sow');
        const two = active();
        a.tick(.14);
        a.farmFx('feed');
        const max = a.farmVoices.length;
        const intact = a.farmVoices.every(v => v.source.clip !== a.clips.farm_feed);
        a.setSuspended(true);
        a.farmFx('plant');
        const paused = a.farmVoices.every(v => v.source.clip === null && !v.source.playing && !v.hold);
        a.setSuspended(false);
        return { one, two, max, intact, paused };
    });
    assert.equal(audio.one.length, 1);
    assert.equal(audio.two.length, 2);
    assert.equal(audio.max, 2);
    assert.equal(audio.intact && audio.paused, true);
    assert.ok(audio.one[0][1] <= .221 && audio.two[1][1] <= .221);
    await hit('settings');
    await hit('audio-effects');
    await hit('close-settings');
    await go(1);
    await hit('seed-pick-1');
    assert.equal((await read()).plots[1].crop, 1);
    assert.equal(await page.evaluate(() => farm().audio.farmVoices.every(v => !v.source.clip && !v.hold)), true);
}

async function holdToInspect({ page, hold, release, read, hit, drag, field, button }) {
    const before = await read();
    const start = await field(0);
    await hold(start);
    await page.waitForFunction(() => farm().dialog === 'detail');
    await release();
    await button('feed-0');
    await hit('feed-cancel');
    assert.deepEqual(await read(), before, 'Holding a sprout must not water it or use a bag');
    await hold(start, [start[0]+32, start[1]+22], start);
    await page.evaluate(() => advance(600));
    await release();
    assert.equal(await page.evaluate(() => farm().blocking), false);
    assert.deepEqual(await read(), before);
    await hold(start);
    await page.waitForFunction(() => farm().dialog === 'detail');
    await release();
    const yes = await button('feed-0');
    await drag(yes);
    await drag(yes);
    const after = await read();
    assert.equal(after.bags, before.bags-1);
    assert.deepEqual([after.plots[0].wet, after.plots[0].fed], [false, true]);
    assert.equal(after.plots[0].end, before.plots[0].end-15000);
    assert.equal(after.coins, before.coins);
}

async function fieldTrouble({ page, hit, go, read, drag }) {
    const before = await read();
    await go(0);
    await drag([0,-150]);
    assert.deepEqual(await read(), before);
    await page.evaluate(() => advance(400));
    await go(0);
    await hit('care-weed-0');
    const weed = await read();
    assert.deepEqual([weed.plots[0].wet, weed.plots[0].trouble], [false, '']);
    await go(1);
    await hit('care-water-1');
    assert.equal((await read()).plots[1].trouble, 'bug');
    await go(1);
    const f = await read();
    assert.deepEqual([f.plots[1].wet,f.plots[1].trouble,f.bags,f.coins], [true,'',before.bags,before.coins]);
}

async function picnicBank({ page, drag, hit, camera, read }) {
    const before = await read(), current = () => page.evaluate(() => farm().page);
    const labels = () => page.evaluate(() => farm().labels.filter(l => l.node.active).map(l => l.string));
    const spot = () => page.evaluate(() => {
        const f = farm(), l = f.scene.lens, n = f.album.small.root;
        if (!n.activeInHierarchy) throw Error('Picnic hidden on the near bank');
        return [l.x + (n.position.x+39) * l.zoom, l.y + (n.position.y-32) * l.zoom];
    });
    assert.equal(await page.evaluate(() => farm().scene.signs[1].getChildByName('Name')
        .getComponent(engine.Label).string), '商店');
    assert.ok((await labels()).includes('商店'));
    for (const open of [() => drag([118, 115]), () => hit('tab1')]) {
        await open();
        assert.equal(await current(), 'shop');
        assert.equal((await labels()).filter(s => s === '商店').length, 2, 'shelf header and navigation');
        await hit('tab0');
    }
    await drag([0, -140], [0, 135]);
    const [x, y, z] = await camera();
    await drag([x - 54 * z, y - 263 * z]);
    assert.equal(await current(), 'land');
    await drag(await spot());
    assert.equal(await current(), 'picnic');
    await hit('tab4');
    await hit('diary-picnic');
    assert.equal(await current(), 'picnic');
    await hit('album-play');
    await page.waitForFunction(() => farm().touring && farm().tourTime > .7);
    assert.ok(await page.evaluate(() => {
        const f = farm(), w = f.scene.world, p = f.album.small.root.position;
        return Math.abs(w.position.x + w.scale.x * p.x) < 1 &&
            Math.abs(w.position.y + w.scale.y * p.y + 68) < 1;
    }));
    await drag([0, 0]);
    assert.equal(await current(), 'picnic');
    await hit('tab0');
    assert.deepEqual(await camera(), [0, 0, 1]);
    await hit('lens-zoom');
    await drag([0, -140], [33, 202]);
    assert.equal((await camera())[2], 1.2);
    await drag(await spot());
    assert.equal(await current(), 'picnic');
    assert.deepEqual(await read(), before, 'no purchase, order or new reward while visiting');
}

async function firstGuest({ page, drag, hit, read }) {
    const before = await read(), current = () => page.evaluate(() => farm().page);
    await drag([0, -140], [0, 135]);
    for (const x of [-72, 60]) {
        await drag([x, -71]);
        assert.equal(await current(), 'land', 'empty grass above the cloth');
    }
    await drag([-6, -85]);
    assert.equal(await current(), 'land', 'old guest seat is no longer a picnic button');
    await drag([33, -139]);
    assert.equal(await current(), 'picnic', 'tap the basket');
    await hit('tab0');
    await drag([0, -140], [0, 135]);
    await drag([62, -152]);
    assert.equal(await current(), 'yard', 'tap the tablecloth');
    assert.equal(await page.evaluate(()=>farm().spot),0);
    assert.deepEqual(await read(), before);
}

async function livingYard({ page, drag, hold, release, hit, button, camera, read }) {
    const before = await read();
    const pos = name => page.evaluate(name => {
        const f = farm(), l = f.scene.lens, n = f.scene.life[name].root;
        if (!n.activeInHierarchy) throw Error('Missing ' + name);
        return [l.x + n.position.x * l.zoom, l.y + (n.position.y + 19) * l.zoom];
    }, name);
    const waitRepeat = () => page.evaluate(() => advance(500));
    const active = () => page.evaluate(() => {
        const f = farm();
        return [f.page, f.spot, f.sample, f.album.overlay.active, f.album.garden.activeInHierarchy];
    });
    const view = () => page.evaluate(() => {
        const f = farm(), a = f.album;
        return [a.small.cloth, ...a.worldDecor.last];
    });
    const dog = await pos('dog');
    await page.waitForFunction(x => Math.abs(farm().scene.life.dog.root.position.x - x) > 3, dog[0]);
    await drag(await pos('dog'));
    assert.ok(await page.evaluate(() => farm().scene.life.dog.reaction > 0));
    await drag(await pos('frog'));
    assert.ok(await page.evaluate(() => farm().scene.life.frog.reaction > 0));
    await drag([37, 115]);
    await page.waitForFunction(() => farm().scene.life.flowers.drops.some(n => n.activeInHierarchy));
    assert.deepEqual(await read(), before, 'watching or greeting must not actually water or charge');
    await hit('sign-yard');
    assert.deepEqual(await active(), ['yard', -1, 0, false, true]);
    await hit('yard-object-1');
    await hit('sample11');
    assert.deepEqual(await view(), [0, 1, 0]);
    const buy = await button('preview-style-1-1');
    await drag(buy); await drag(buy);
    assert.deepEqual(await read(), before, 'double preview cannot confirm');
    await hit('cancel-style');
    await waitRepeat();
    await drag(buy);
    const pay = await button('buy-style-1-1');
    await drag(pay, [pay[0] + 25, pay[1]]);
    assert.deepEqual(await read(), before, 'dragged off the confirm');
    await hold(pay);
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_HIDE));
    await release();
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_SHOW));
    assert.deepEqual(await read(), before);
    assert.deepEqual(await view(), [0, 0, 0], 'interrupted preview must not stay equipped');
    assert.equal((await active())[1],-1);
    await hit('yard-object-1');
    await hit('sample11');
    await hit('preview-style-1-1');
    await hit('buy-style-1-1');
    await drag(pay);
    const bought = await read();
    assert.equal(bought.coins, before.coins - 38);
    assert.deepEqual(bought.yard.styles, [0, 1, 0]);
    await hit('yard-back');
    await drag([0,-140],[0,135]);
    assert.equal((await active())[0], 'land');
    assert.deepEqual(await view(), [0, 1, 0]);
    assert.equal(await page.evaluate(() => farm().scene.life.dog.root.activeInHierarchy), false);
    await hit('lens-zoom');
    const [x, y, z] = await camera();
    await drag([x - 116 * z, y - 378 * z]);
    assert.deepEqual(await active(), ['yard', 1, 1, false, true]);
    await hit('sample10');
    await hit('wear-1-0');
    assert.equal((await read()).coins, bought.coins);
    assert.deepEqual(await view(), [0, 0, 0]);
    await hit('yard-object-2');
    await hit('sample22');
    assert.deepEqual(await view(), [0, 0, 2]);
    await hit('yard-back');
    assert.deepEqual(await view(), [0, 0, 0], 'unpaid lamp preview was discarded');
    assert.deepEqual(await camera(), [0, 0, 1]);
    await waitRepeat(); await hit('sign-yard'); await hit('yard-object-1'); await hit('sample11');
    await waitRepeat(); await hit('wear-1-1');
    assert.deepEqual((await read()).yard.styles, bought.yard.styles);
    assert.equal((await read()).coins, bought.coins);
}

async function cottageLife({ page, read, drag, hit, camera }) {
    const before = await read();
    const badge = () => page.evaluate(() => farm().scene.life.dog.guard.activeInHierarchy);
    const can = async () => {
        const [x, y, zoom] = await camera();
        const [u, v] = await page.evaluate(() => {
            const p = farm().scene.life.flowers.can.position;
            return [p.x, p.y];
        });
        await drag([x + u * zoom, y + v * zoom]);
        assert.equal(await page.evaluate(() => farm().talking), false, 'watering can must not open the order card');
        await page.waitForFunction(() => farm().scene.life.flowers.drops.some(n => n.activeInHierarchy));
    };
    assert.equal(await badge(), true);
    const order = async y => {
        await drag([0, y]);
        assert.equal(await page.evaluate(() => farm().talking), true, 'rabbit still shows the order');
        assert.ok(await page.evaluate(() => {
            const f = farm(), card = f.buttons.find(b => b.id === 'host-card');
            return card && card.y + card.h / 2 < 251 &&
                !f.buttons.some(b => b.id === 'notice-visit') &&
                !f.labels.some(l => l.node.activeInHierarchy && l.string.startsWith('守田 '));
        }), 'order, guard time and navigation should not overlap');
    };
    await order(137);
    await can();
    await hit('lens-zoom');
    await order(164);
    await drag([0, 0], [-44, -18]);
    assert.ok(Math.abs((await camera())[0] + 44) < 1);
    await can();
    await drag([0, 0], [0, 170]);
    assert.equal(await page.evaluate(() => farm().scene.life.flowers.root.activeInHierarchy), false);
    await page.evaluate(() => advance(65000));
    await page.waitForFunction(() => !farm().scene.life.dog.guard.activeInHierarchy);
    assert.deepEqual(await read(), before, 'guard expiry and watering flowers do not change the save');
}

async function trialOnly({ page, hit, read }) {
    const before = await read();
    await hit('sign-yard'); await hit('yard-object-2'); await hit('sample22');
    assert.equal(await page.evaluate(() => farm().album.worldDecor.last[1]), 2);
    const ids = await page.evaluate(() => farm().buttons.map(b => b.id));
    assert.equal(ids.some(id => /^(preview-style|buy-style|wear-)/.test(id)), false);
    assert.equal(ids.includes('yard-today'), before.picnic < 3);
    await hit('yard-back');
    assert.deepEqual(await read(), before);
}

async function riverChoice({ page, hit, read }) {
    const before = await read();
    await hit('sign-tasks'); await hit('task-meals');
    const rows = () => page.evaluate(() => farm().labels.filter(l => l.node.activeInHierarchy).map(l => l.string));
    assert.ok((await rows()).some(text => /^草莓 .*后熟$/.test(text)));
    assert.equal((await rows()).filter(text => text === '可去收获').length, 1);
    await page.evaluate(() => advance(65000));
    await page.waitForFunction(() => farm().labels.filter(l => l.node.activeInHierarchy && l.string === '可去收获').length === 2);
    assert.deepEqual(await read(), before);
}

let paidMeal;
async function mealRestart({page,read,hit,capture}){
    const before=await read();
    assert.ok(before.yard.done);
    await hit('sign-tasks');
    assert.ok(await page.evaluate(()=>farm().labels.some(l=>l.node.active&&l.string.includes('已交餐'))));
    await hit('task-meals');await capture('79-dinner-restart');
    assert.ok(!await page.evaluate(()=>farm().buttons.some(b=>b.id==='meals-serve')));
    assert.deepEqual(await read(),before);
}

async function riverMeal({ page, capture, button, hit, go, drag, hold, release, read, camera }) {
    const ids = () => page.evaluate(() => farm().buttons.map(b => b.id));
    const target = () => page.evaluate(() => [farm().page, farm().slot, farm().follow]);
    await hit('sign-tasks'); await capture('74-tasks'); await hit('task-meals');await capture('75-meals');
    await hit('meals-take-1');
    const accepted = await read();
    assert.equal(accepted.yard.pick, 1);
    const row = await button('meal-item-3');
    await drag(row, [row[0] + 40, row[1]]);
    assert.equal((await target())[0], 'meals');
    await hit('meal-item-3');
    assert.deepEqual(await target(), ['land', 2, null]);
    assert.ok(!(await ids()).includes('batch-sow'));
    assert.deepEqual(await read(), accepted);
    await hit('sign-meals');
    await hit('meals-grow');
    assert.deepEqual(await target(), ['land', 1, null]);
    assert.deepEqual(await read(), accepted);
    await go(1);
    assert.equal((await read()).stock[0], 4);
    await hit('sign-tasks'); await hit('task-meals');
    const harvested = await read();
    await hold(await button('meals-grow'));
    await page.evaluate(() => advance(39500));
    await release();
    assert.deepEqual(await target(), ['land', 2, null]);
    assert.deepEqual(await read(), harvested, 'crossing ripeness on release must not collect');
    await go(2);
    await hit('sign-tasks'); await hit('task-meals');
    await capture('76-serve');const give = await button('meals-serve');
    const ready = await read();
    await hold(give);
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_HIDE));
    await release();
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_SHOW));
    assert.deepEqual(await read(), ready);
    await drag(give); await drag(give);
    const done = await read();
    paidMeal=await page.evaluate(key=>localStorage.getItem(key),key);
    assert.equal(done.yard.made, 1);
    assert.equal(done.coins, accepted.coins + 96);
    assert.equal(done.stock[0], 2);
    assert.equal(done.stock[3], 1);
    assert.equal((await camera())[2], 1.3);
    assert.ok(!(await ids()).includes('meals-serve'));
    const table = () => page.evaluate(() => {
        const scene = farm().album.small;
        return [scene.plate.node.activeInHierarchy, scene.served, scene.toast >= 0];
    });
    await hit('meal-toast');
    await page.waitForFunction(() => farm().album.small.walkers.some(w => w.wave.activeInHierarchy));
    assert.deepEqual(await table(), [true, 3, true]);
    await hit('dinner-table');
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_HIDE));
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_SHOW));
    assert.deepEqual(await table(), [true, 3, false]);
    await hit('meals-land');await capture('77-paid');
    assert.deepEqual(await camera(), [0, 0, 1]);
    await hit('sign-tasks');await capture('78-tick');await hit('task-meals');
    await hit('meals-yard');
    assert.equal((await target())[0], 'yard');
    await hit('yard-back');
    // The yard back arrow and the daily sign share a screen position.
    await page.evaluate(() => advance(500));
    await hit('sign-tasks'); await hit('task-meals');
    assert.deepEqual((await read()).stock, done.stock);
    assert.equal((await target())[0], 'meals');
    await page.evaluate(() => advance(4 * 3600 * 1000));
    await page.waitForFunction(() => farm().buttons.some(b => b.id === 'meals-take-0'));
    assert.deepEqual(await camera(), [0, 0, 1]);
    assert.equal((await read()).coins, done.coins);
    assert.equal((await read()).yard.made, 1);
    assert.deepEqual((await read()).stock, done.stock);
    assert.ok(!(await ids()).includes('dinner-table'));
}

async function riverPicnic({ page, hit, go, read }) {
    const initial = await read();
    await hit('tab4');
    await hit('diary-picnic');
    await hit('picnic-item-0');
    assert.equal(await page.evaluate(() => farm().slot), 5);
    assert.deepEqual(await read(), initial);
    await hit('sign-picnic');
    await hit('picnic-plant-0');
    await hit('lens-zoom');
    await hit('lens-reset');
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_HIDE));
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_SHOW));
    assert.ok(await page.evaluate(() => farm().buttons.some(b => b.id === 'sign-picnic')));
    await go(5);
    const stock = await read();
    assert.equal(stock.stock[0], 4);
    await hit('sign-picnic');
    assert.ok(await page.evaluate(() => farm().buttons.some(b => b.id === 'picnic-0')));
    assert.deepEqual(await read(), stock, 'return never delivers automatically');
    await hit('tab0');
    await hit('sign-tasks'); await hit('task-meals');
}

async function riverNoSeeds({ page, hit, read, go }) {
    await hit('sign-tasks'); await hit('task-meals');
    await hit('meals-take-0');
    const before = await read();
    await hit('meals-grow');
    assert.deepEqual(await page.evaluate(() => [farm().follow, farm().seed]), ['plant', 0]);
    assert.ok(await page.evaluate(() => !farm().buttons.some(b => b.id === 'batch-sow')));
    // This zero-seed save can roll a free field visit. Opening land only advances that counter.
    const visit=before.tasks.daily.find(d=>d.kind==='viewField');
    if(visit) visit.count=1;
    assert.deepEqual(await read(), before, 'showing a missing crop is free');
    await go(0);
    await hit('market-cancel');
    assert.deepEqual(await read(), before, 'no automatic purchase even with zero seeds');
}

async function riverFull({ page, hit, read, drag }) {
    await hit('sign-tasks'); await hit('task-meals');
    await hit('meals-take-0');
    const before = await read();
    await hit('meals-grow');
    assert.deepEqual(await page.evaluate(() => [farm().slot, farm().follow]), [15, null]);
    await drag([0, 137]);
    await hit('host-guide');
    assert.deepEqual(await page.evaluate(() => [farm().slot, farm().follow]), [15, null]);
    assert.deepEqual(await read(), before);
}

// Replay the original 1.1.20 actions with --meadow-120. Never infer
// compatibility from missing controls in the new build.
const oldApiary=process.argv.includes('--meadow-120')||process.argv.includes('--before');
async function hivePoint(page,dx=0,dy=21){
    await page.waitForFunction(()=>farm().page==='land'&&farm().hive?.root.activeInHierarchy,null,{timeout:4500});
    return page.evaluate(([dx,dy])=>{
        const f=farm(),l=f.scene.lens,p=f.hive.root.position;
        const pt=[l.x+(p.x+dx)*l.zoom,l.y+(p.y+dy)*l.zoom];
        screenPoint(pt);
        return pt;
    },[dx,dy]);
}
function honeyReady(page){
    return oldApiary?page.waitForFunction(()=>farm().ranch.scene.states[6]===2):
        page.waitForFunction(()=>farm().hive.root.activeInHierarchy&&farm().hive.state===2);
}
async function enterPasture(page, drag) {
    assert.ok(!await page.evaluate(() => farm().buttons.some(b => b.id === 'sign-ranch')));
    await drag([144, -255]);
    await page.waitForFunction(() => farm().page === 'ranch' && farm().ranch.scene.ready, null, { timeout: 6500 });
    const ids = await page.evaluate(() => farm().buttons.map(b => b.id));
    assert.ok(!ids.some(id => id.startsWith('ranch-zone-')));
    assert.ok(ids.includes('barn-small')&&ids.includes('barn-large'));
    if(!oldApiary){
        assert.ok(ids.includes('barn-door'));
        assert.ok(!ids.includes('ranch-bubble-6'));
        assert.equal(await page.evaluate(()=>farm().hive.root.activeInHierarchy),false);
    }
    const owned=await page.evaluate(old=>(farm().me.ranch?.pens??[]).flatMap((p,i)=>
        p.owned&&(old||i!==6)?['ranch-pen-'+i]:[]),oldApiary);
    assert.deepEqual(ids.filter(id => id.startsWith('ranch-pen-')).sort(),owned.sort());
}
async function overview(page,hit){
    if(await page.evaluate(()=>farm().buttons.some(b=>b.id==='barn-home')))await hit('barn-home');
}
async function adoption(page,hit,slot){
    await overview(page,hit);
    await hit(['barn-small','barn-large'][slot%2]);
    await hit('build-guest-'+slot);
    await hit('market-animal-'+slot);
}
async function findWheat(hit){
    await hit('ranch-bubble-5');
    await hit('ranch-crop');await hit('ranch-ingredient');
}

async function crossBridge({ page, drag, hit, read, camera }) {
    const before = await read();
    const walking = () => page.evaluate(() => farm().trail.walking);
    const arrived = () => page.waitForFunction(() => farm().page === 'ranch' && farm().ranch.scene.ready);
    await drag([144, -255], [135, -142]);
    assert.ok(!await walking() && (await camera())[1] > 0, 'Dragging the sign moves the camera');
    const [dx, dy] = await camera();
    await drag([144 + dx, -255 + dy]);
    assert.ok(await walking(), 'The waypoint follows the lens');
    await page.evaluate(() => {
        engine.game.emit(engine.Game.EVENT_HIDE);
        engine.game.emit(engine.Game.EVENT_SHOW);
    });
    assert.ok(!await walking());
    assert.equal(await page.evaluate(() => farm().page), 'land');
    await hit('lens-reset');
    await hit('lens-zoom');
    await drag([151, -276]);
    assert.ok(await walking(), 'Zoomed sign begins walk');
    await drag([0, -337]); // no warehouse through a transition
    await arrived();
    await hit('tab0');
    if (before.plots.length === 6) {
        await drag(await page.evaluate(() => {
            const { x, y } = farm().scene.lens.center(0);
            return [x, y];
        }));
        await hit('market-cancel');
    }
    await drag([75, -240]);
    await arrived();
    await hit('tab0');
    await enterPasture(page, drag);
    assert.equal(await page.evaluate(() => farm().page), 'ranch');
    await hit('tab0');
    assert.deepEqual(await read(), before);
}

async function inventoryClarity({ page, drag, hit, read }) {
    const before = await read();
    const view = () => page.evaluate(() => ({
        labels: farm().labels.filter(l => l.node.active).map(l => l.string),
        ids: farm().buttons.map(b => b.id)
    }));
    await hit('tab2');
    const { labels, ids } = await view();
    assert.ok(labels.some(l => l.startsWith('萝卜 ×2')));
    assert.equal(labels.filter(l => l === '可卖 2').length, before.stock[2] ? 1 : 0, 'Only reserved corn needs a second number');
    assert.ok(labels.includes('肥料 ×' + before.bags));
    assert.ok(!ids.includes('stock-all'));
    if (!before.stock[2]) {
        await drag([110, -226]);
        await drag([110, -254]);
        assert.deepEqual(await read(), before, 'Old preview location must not sell stock');
    }
    await drag([-40, -143]);
    assert.deepEqual(await view(), { labels, ids });
    await hit('stock-crop-0');
    assert.ok(!(await view()).ids.includes('stock-all-0'));
    assert.ok((await view()).ids.includes('stock-extra-0'));
    await hit('panel-cancel');
    if (before.stock[2]) {
        await hit('stock-crop-2');
        assert.ok(!(await view()).ids.includes('stock-all-2'));
        assert.ok((await view()).ids.includes('stock-extra-2'));
        await hit('panel-cancel');
    }
    assert.deepEqual(await read(), before);
}

async function ranchPriceHit({ page, hit, read, drag, go, button }) {
    const before = await read();
    await hit('tab1');
    await hit('market-animals');
    await drag([83, -122]); // actual cow price, not the centre of its entire card
    await drag([111, -122]); // beyond the same-position guard
    await button('ranch-confirm');
    assert.deepEqual(await read(), before);
    await hit('ranch-confirm');
    const owned = await read();
    assert.equal(owned.coins, before.coins - 65);
    await hit('ranch-pen-1');
    await button('ranch-grass');
    await hit('ranch-crop');await hit('ranch-ingredient');
    assert.deepEqual(await page.evaluate(() => [farm().page, farm().follow, farm().seed]), ['land', 'plant', 2]);
    assert.ok(!await page.evaluate(() => farm().buttons.some(b => b.id === 'batch-sow')));
    await go(0);
    await button('market-confirm-refill');
    await hit('market-cancel');
    assert.deepEqual(await read(), owned);
}

async function ranchLocked({ page, hit, read }) {
    const before = await read();
    await hit('tab1');
    await hit('market-animals');
    await page.waitForFunction(()=>farm().buttons.some(b=>b.id==='ranch-locked'));
    assert.equal(await page.evaluate(()=>farm().buttons.some(b=>b.id==='market-animal-1')),false);
    assert.equal(await page.evaluate(() => farm().buttons.some(b => b.id === 'ranch-confirm')), false,
        'locked cow is not purchasable even with enough coins');
    await hit('market-seeds');
    await hit('market-crop-0');
    await hit('market-cancel');
    assert.deepEqual(await read(), before, 'browsing must not write a ranch into an older save');
}

async function ranchReserved({ page, hit, go, read, drag }) {
    await enterPasture(page, drag);
    const first = await read();
    await adoption(page,hit,0);
    await hit('ranch-cancel');
    assert.deepEqual(await read(),first);
    await page.evaluate(() => advance(400));
    await hit('market-animal-0');
    await hit('ranch-confirm');
    const adopted = await read();
    assert.equal(adopted.coins, 64);
    await hit('barn-home');
    await hit('ranch-pen-0');
    assert.deepEqual(await page.evaluate(() => [farm().page, farm().slot, farm().follow]), ['land', 5, null]);
    assert.deepEqual(await read(), adopted, 'all three carrots are reserved, only highlight the ripe crop');
    await go(5);
    await drag([144, -255]);
    await page.waitForFunction(() => farm().page === 'ranch' && farm().ranch.scene.ready, null, { timeout: 6500 });
    assert.equal(await page.evaluate(() => farm().ranch.focusSlot), 0, 'return to the hungry hen');
    await hit('ranch-pen-0');
    const harvested = await read();
    assert.equal(harvested.stock[0], 7);
    await hit('ranch-cancel');
    assert.deepEqual(await read(), harvested);
    await hit('tab1');
    await hit('market-animals');
    await hit('market-animal-1');
    assert.ok(!await page.evaluate(() => farm().buttons.some(b => b.id === 'ranch-confirm')), 'one coin short');
    await hit('ranch-cancel');
    assert.deepEqual(await read(), harvested);
}

async function ranchTrade({ page, hit, read, button, hold, release, drag }) {
    const before = await read();
    const next = () => page.evaluate(() => advance(400));
    const twice = async id => {
        const p = await button(id);
        await drag(p);
        await drag(p);
    };
    await hit('tab1');
    await hit('market-animals');
    await hit('market-animal-0');
    await hold(await button('ranch-confirm'));
    assert.equal(await page.evaluate(() => farm().pressed?.id), 'ranch-confirm');
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_HIDE));
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_SHOW));
    await release();
    assert.deepEqual(await read(), before);
    await next();
    await hit('market-animal-0');
    await hit('ranch-cancel');
    assert.deepEqual(await read(), before);
    for (const i of [0, 1]) {
        if (i) { await hit('tab1'); await hit('market-animals'); }
        await hit('market-animal-' + i);
        await twice('ranch-confirm');
        assert.equal(await page.evaluate(() => farm().page), 'ranch');
        assert.equal((await read()).ranch.pens[i].owned, true);
        await next();
        if (i === 1) {
            const beforeFeed = await read();
            const [x,y] = await button('ranch-pen-1');
            await drag([x,y]);
            await button('ranch-confirm');
            const above=await page.evaluate(y=>{
                const panel=farm().buttons.find(b=>b.id==='modal-body');
                return y>panel.y+panel.h/2;
            },y);
            await drag([x-28,y]); // a nearby second tap must not pay
            assert.deepEqual(await read(),beforeFeed);
            // At the doorway the cow can be above the pop-up. Tapping outside dismisses it.
            if(above){
                await button('ranch-pen-1');
                await next();await hit('ranch-pen-1');
            }
            await button('ranch-confirm');
            await hit('ranch-crop');
        } else await hit('ranch-pen-0');
        await twice('ranch-confirm');
        await next();
        await hit('ranch-pen-' + i);
    }
    const fed = await read();
    assert.deepEqual(fed.stock, before.stock.map((n, i) => n - (i === 0 || i === 2 ? 1 : 0)));
    assert.equal(fed.coins, 112 - 18 - 65);
    assert.ok(fed.ranch.pens.every(p => p.readyAt > epoch && !p.stock));
    await page.evaluate(() => advance(61000));
    await overview(page,hit);
    await hit('tab0');
    await enterPasture(page, drag);
    await twice('ranch-pen-0');
    await hit('ranch-pen-1');
    assert.deepEqual((await read()).ranch.pens.map(p => p.stock), [1, 0]);
    await page.evaluate(() => advance(121000));
    await hit('tab2');
    await hit('stock-products');
    await hit('stock-barn');
    await next();
    await twice('ranch-pen-1');
    const full = await read();
    assert.deepEqual(full.ranch.pens.map(p => [p.readyAt, p.stock]), [[0, 1], [0, 1]]);
    assert.ok(!await page.evaluate(() => farm().buttons.some(b => b.id.startsWith('ranch-product-'))));
    await hit('tab2');
    await hit('stock-products');
    await hit('stock-product-0');
    await hit('panel-cancel');
    assert.deepEqual(await read(), full);
    for (const i of [0, 1]) {
        await next();
        await hit('stock-product-' + i);
        await twice('product-sell');
    }
    const sold = await read();
    assert.deepEqual(sold.ranch.pens.map(p => p.stock), [0, 0]);
    assert.equal(sold.coins, fed.coins + 7 + 18);
    assert.equal(sold.ranch.revision, 8, 'each of the four actions per animal commits once');
}

async function ranchHills({ page, hit, read, button, hold, release, drag, capture }) {
    const before = await read();
    await hit('farm-levels');
    await hit('levels-close');
    assert.deepEqual(await read(), before);
    await enterPasture(page, drag);
    await page.waitForFunction(() => farm().ranch.scene.ready);
    await adoption(page,hit,3);
    await hit('levels-close');
    await hit('market-ranch');
    assert.deepEqual(await read(), before, 'no spending or save upgrade when inspecting a locked sheep');
    await hit('ranch-pen-0');
    assert.equal((await read()).ranch.collected, 8);
    for (const i of [2, 3]) {
        const previous = await read();
        await adoption(page,hit,i);
        await hit('ranch-cancel');
        assert.deepEqual(await read(), previous);
        await page.evaluate(() => advance(400));
        await hit('market-animal-' + i);
        await hit('ranch-confirm');
        await hit('barn-home');
        assert.equal((await read()).ranch.version, 2);
        assert.equal((await read()).coins, previous.coins - (i === 2 ? 95 : 160));
    }
    const position = () => page.evaluate(() => farm().ranch.scene.animals.filter(a=>a.active).map(a=>[a.position.x,a.position.y]));
    await capture('ranch-starter');
    const start = await position();
    assert.equal(start.length,4);
    await page.waitForFunction(start => farm().ranch.scene.animals.slice(0,4).every((s, i) =>
        Math.hypot(s.position.x-start[i][0],s.position.y-start[i][1])>6), start, { timeout: 12000 });
    for (const i of [2, 3]) {
        // Project the current body from its moving scene node, independently of the hit rectangle.
        const [x, y, inside] = await page.evaluate(i => {
            const scene = farm().ranch.scene;
            const a = scene.animals[i].position;
            const p = scene.camera.project(a.x, a.y + 31);
            const b = farm().buttons.find(b => b.id === 'ranch-pen-' + i);
            return [p.x, p.y, Math.abs(b.x - p.x) <= b.w/2 && Math.abs(b.y - p.y) <= b.h/2];
        }, i);
        assert.ok(inside, 'walking sprite remains inside the hit surface');
        await hold([x, y]);
        const still = await position();
        await page.waitForTimeout(175);
        assert.deepEqual((await position())[i], still[i], 'the pressed animal stops under the finger');
        await release();
        await hit('ranch-confirm');
    }
    assert.equal((await read()).ranch.collected, 8);
    await page.evaluate(() => advance(301000));
    await hit('tab0');
    await enterPasture(page, drag);
    await button('ranch-pen-2'); // all four residents stay on this same screen
    await hit('tab2');
    await hit('stock-products');
    await hit('stock-barn');
    for (const i of [2, 3]) await hit('ranch-pen-' + i);
    const after = await read();
    assert.deepEqual(after.ranch.pens.map(p => p.stock), [1, 0, 1, 1]);
    assert.equal(after.ranch.collected, 10);
    await hit('barn-stock');
    await hit('stock-product-3');
    await hit('product-sell');
    assert.equal((await read()).coins, after.coins + 32);
}

async function ranchMenu({ page, hit, read, button, capture }) {
    const before = await read();
    await hit('sign-tasks'); await hit('task-meals');
    await hit('meals-take-2');
    assert.equal((await read()).yard.pick, 2);
    await capture('ranch-tasks-meal');
    await hit('meal-product-0');
    // The focused hen can stand under the ingredient row. Let the 318 ms repeat guard expire.
    await page.waitForTimeout(340);
    await hit('ranch-pen-0');
    assert.equal((await read()).ranch.pens[0].stock,1,'one egg is collected before returning to the shelf');
    await button('ranch-meal');
    await hit('tab2');
    await hit('stock-products');
    const labels=await page.evaluate(()=>farm().labels.filter(l=>l.node.active).map(l=>l.string));
    assert.ok(labels.includes('已预留') && labels.includes('可卖 1'));
    await capture('ranch-stock-reserved');
    await hit('stock-product-0');
    await button('product-meals');
    assert.ok(!await page.evaluate(() => farm().buttons.some(b => b.id === 'product-sell')));
    await hit('panel-cancel');
    await hit('stock-product-1');
    await capture('ranch-stock-sell');
    await hit('product-sell');
    const held = await read();
    assert.equal(held.coins, before.coins + 18);
    assert.deepEqual(held.ranch.pens.map(p => p.stock), [1, 1]);
    await hit('stock-product-1');
    await hit('product-meals');
    await hit('meals-origin');await button('product-meals');
    assert.equal(await page.evaluate(()=>farm().panels.selectedProduct),1);
    await pauseTap(page);await hit('product-meals');
    await hit('meals-serve');
    const served = await read();
    assert.deepEqual(served.ranch.pens.map(p => p.stock), [0, 0]);
    assert.equal(served.yard.done, true);
    assert.equal(served.coins, held.coins + 66);
    assert.equal(served.ranch.collected, 1, 'no XP inferred from legacy stock, sale or recipe');
}

async function ranchConflict({ page, read, hit, button, drag }) {
    await hit('sign-tasks'); await hit('task-meals');
    const [x, y] = await button('meals-take-2');
    await drag([x,y]);
    await drag([x - 29,y - 11]);
    const accepted = await read();
    assert.equal(accepted.yard.done,false);
    await button('meal-item-1');
    assert.ok(!await page.evaluate(()=>farm().buttons.some(b=>b.id==='meals-serve')));
    await hit('tab2');
    await hit('stock-find');
    await button('sign-stock');
    await hit('sign-stock');
    await button('stock-order');
    assert.deepEqual(await read(),accepted,'shortage navigation never consumes the other reservation');
}

async function expandEstate({ page, read, hit, go, field, button }) {
    const before = await read();
    for (let n = 16; n < 25; n++) {
        await hit('lens-reset');
        // The next deed can be under the previous purchase button. A second
        // tap in the double-tap guard must not implicitly open or buy it.
        await page.evaluate(() => advance(400));
        const marker = await field(n);
        await go(n);
        const yes = await button('expand-' + n);
        assert.ok(Math.abs(yes[1] - marker[1]) > 55, 'paid action clears the original tap');
        await hit('expand-' + n);
        const f = await read();
        assert.equal(f.plots.length, n + 1);
        assert.equal(f.coins, before.coins - (n - 15) * (n + 6) / 2 * 55);
        assert.deepEqual(f.plots.slice(0, 16), before.plots);
        const pos = await field(n);
        assert.ok(Math.hypot(marker[0] - pos[0], marker[1] - pos[1]) < 2, 'deed stays under finger');
    }
    assert.equal(await page.evaluate(() => farm().scene.lens.grid.side), 5);
    await page.evaluate(() => advance(400));
    await go(24);
    await hit('seed-pick-0');
    await page.evaluate(() => advance(400));
    assert.equal((await read()).plots[24].crop, 0);
    await go(24);
    assert.equal((await read()).plots[24].wet, true);
}

async function stableCare({ page, hit, button, go, read, drag }) {
    const before=await read();
    await hit('sign-tasks');await hit('task-daily-1');
    assert.equal(await page.evaluate(()=>farm().slot),1,'guide chooses the soonest harvest');
    assert.deepEqual(await read(),before);
    await go(0);
    const initial=await button('quick-feed-0');
    await button('batch-irrigate');
    await page.evaluate(()=>advance(12000));
    await page.waitForFunction(()=>!farm().buttons.some(b=>b.id==='batch-irrigate'));
    assert.deepEqual(await button('quick-feed-0'),initial,'ripening cannot move fertilizer under the water button');
    await drag([55,-252]);
    assert.equal((await read()).bags,before.bags);
}

async function yardAmbience({ page, hit, read, drag }) {
    const before = await read();
    const waitForMix = async () => page.waitForFunction(() => {
        const a = farm().audio;
        return a.inYard && a.yardTheme?.mix === 1 && a.yardWater?.mix === 1;
    }, null, { timeout: 9000 });
    const state = () => page.evaluate(() => {
        const f = farm(), a = f.audio;
        return [f.scene.world.getChildByName('YardLight').activeInHierarchy,
            !!a.yardTheme?.source.clip, !!a.yardWater?.source.clip, a.musicRequested];
    });
    await hit('sign-yard');
    await waitForMix();
    assert.deepEqual(await state(),[true,true,true,false]);
    await hit('yard-back');
    await drag([0,-185],[0,80]);
    await waitForMix();
    await hit('settings'); await hit('audio-music');
    assert.deepEqual(await state(),[true,false,true,false]);
    await hit('audio-effects');
    assert.deepEqual(await state(),[true,false,false,false]);
    await page.evaluate(() => advance(500));
    await hit('audio-effects'); await hit('audio-music'); await hit('close-settings');
    await waitForMix();
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_HIDE));
    assert.deepEqual((await state()).slice(1),[false,false,false]);
    await page.evaluate(() => engine.game.emit(engine.Game.EVENT_SHOW));
    await waitForMix();
    assert.deepEqual(await state(),[true,true,true,false]);
    await hit('lens-reset');
    await page.waitForFunction(() => !farm().audio.yardTheme.mix && !farm().audio.yardWater.mix);
    assert.deepEqual(await state(),[false,false,false,true]);
    await drag([0,-185],[0,80]);
    await waitForMix();
    await hit('tab2');
    await page.waitForFunction(() => !farm().audio.yardTheme.mix);
    assert.deepEqual(await state(),[false,false,false,true]);
    assert.deepEqual(await read(),before,'lights and audio must not change farm resources');
}

async function taskCycle({ page, read, go, hit, drag, button, hold, release }) {
    const before = await read();
    const next = () => page.evaluate(() => advance(420));
    const twice = async id => { const pt = await button(id); await drag(pt); await drag(pt); };
    const ids = () => page.evaluate(() => farm().buttons.map(b => b.id));
    await go(6);
    assert.ok(!(await ids()).includes('expand-6'));
    await hit('expand-tasks');
    await button('task-daily-0');
    await hit('task-growth');
    assert.deepEqual(await read(),before,'view and go never sow or pay');
    assert.deepEqual(await page.evaluate(() => [farm().page,farm().follow,farm().seed]),['land','plant',0]);
    for (const i of [0,1,2]) await go(i);
    const planted = await read();
    assert.deepEqual([planted.tasks.id,planted.tasks.count,planted.tasks.gems],[1,3,0]);
    await hit('sign-tasks');
    await twice('task-growth');
    const rewarded = await read();
    assert.deepEqual([rewarded.coins,rewarded.xp,rewarded.tasks.id],[before.coins+12,before.xp+6,2]);
    await hit('task-daily-2');
    await go(0);
    await hit('quick-feed-0');
    assert.ok(!(await ids()).includes('market-confirm-bag'));
    await hit('market-tasks');
    await twice('task-daily-0');
    await twice('task-daily-2');
    assert.equal((await read()).tasks.gems,3);
    await hit('task-fertilizer'); await hit('market-cancel');
    assert.equal((await read()).tasks.gems,3);
    await next(); await hit('market-bag'); await twice('market-confirm-bag');
    const bought = await read();
    assert.deepEqual([bought.tasks.gems,bought.coins,bought.bags,bought.plots[0].fed],[2,rewarded.coins,1,false]);
    await hit('tab0'); await go(1); await button('care-water-1'); await button('care-bug-1');
    await hold(await button('care-feed-1'));
    await page.evaluate(() => { engine.game.emit(engine.Game.EVENT_HIDE);engine.game.emit(engine.Game.EVENT_SHOW); });
    await release();
    assert.deepEqual(await read(),bought);
    await next(); await go(1); await twice('care-feed-1');
    const used = await read();
    assert.deepEqual([used.bags,used.tasks.gems,used.plots[1].fed,used.plots[1].wet,used.plots[1].trouble],[0,2,true,false,'bug']);
    await page.evaluate(() => advance(32000));
    await hit('tab0'); await go(0); await hit('batch-reap'); await hit('sign-tasks');
    assert.equal((await read()).tasks.count,3);
    await twice('task-growth'); await twice('task-daily-1');
    const done = await read();
    assert.deepEqual([done.tasks.id,done.tasks.daily.every(t=>t.claimed),done.tasks.gems,done.level],[3,true,4,2]);
    assert.equal(done.coins,before.coins+12+15+10);
    await hit('tasks-back'); await go(6); await twice('expand-6');
    const expanded=await read();
    assert.deepEqual([expanded.plots.length,expanded.coins,expanded.tasks.gems],[7,done.coins-55,4]);
    await hit('sign-tasks');
    assert.ok(!(await ids()).some(id=>id.startsWith('task-daily-')));
    await hit('task-fertilizer');
    for(let i=0;i<4;i++){
        if(i)await hit('market-bag');
        await hit('market-confirm-bag');
        await next();
    }
    assert.deepEqual([(await read()).tasks.gems,(await read()).coins],[0,expanded.coins]);
    await hit('market-bag');
    assert.ok(!(await ids()).includes('market-tasks'),'no dead end after spending the daily allowance');
    assert.ok(!(await ids()).includes('market-confirm-bag'));
    await hit('market-cancel');await hit('tab0');await hit('sign-tasks');
    assert.ok(!(await ids()).includes('task-fertilizer'));
    await page.evaluate(() => advance(86400000));
    await page.waitForFunction(() => farm().buttons.some(b=>b.id==='task-daily-0'));
    await hold(await button('task-daily-0'));
    await page.evaluate(() => advance(86400000));
    await release();
    assert.equal((await read()).tasks.gems,0,'old date button cannot claim a new day');
    await page.waitForFunction(()=>farm().me.tasks.day===Math.floor((Date.now()+28800000)/86400000));
    const credit=(await read()).tasks.daily.findIndex(d=>d.kind==='login');
    if(credit>=0){
        await next();await hit('task-daily-'+credit);
        assert.equal((await read()).tasks.gems,1);
    }
}

async function strawberry({ page, read, hit, button, go, drag, capture }) {
    const start=await read(), later=()=>page.evaluate(()=>advance(490));
    await capture('01-before');
    await drag([144,-255]);
    await page.waitForFunction(()=>farm().buttons.some(b=>b.id==='ranch-locked'));
    await capture('02-locked');
    assert.equal(await page.evaluate(()=>farm().buttons.some(b=>b.id.startsWith('ranch-pen'))),false);
    await hit('ranch-locked');
    assert.deepEqual(await read(),start);
    assert.equal(await page.evaluate(()=>farm().slot),0);
    await go(0);
    const open=await read();
    assert.ok(open.tasks.open && open.tasks.id===8 && open.tasks.count===3);
    assert.equal(open.ranch,undefined);
    assert.equal(open.stock[3]-start.stock[3],4);
    assert.equal(open.tasks.daily[1].count-start.tasks.daily[1].count,1,'one bed, not four fruits');
    assert.equal(await page.evaluate(()=>farm().page),'land');
    await page.waitForTimeout(980);
    await capture('03-open');
    // The task must still lead to the chicken after browsing the duck/sheep page.
    await hit('tab1');await hit('market-animals');await hit('market-zone-1');
    await button('market-animal-2');await hit('tab0');
    await hit('sign-tasks');
    await button('task-tab-herd');
    assert.ok(await page.evaluate(()=>farm().labels.some(l=>l.node.active&&l.string==='收1块田')));
    await capture('04-strawberry');
    await hit('task-tab-herd');
    await capture('05-guide');
    await hit('task-adopt');
    await hit('build-guest-0');
    await button('market-animal-0');
    assert.equal(await page.evaluate(()=>farm().ranch.marketFirst),0);
    await hit('market-animal-0');await button('ranch-confirm');await hit('ranch-cancel');await later();
    assert.deepEqual(await read(),open);
    await capture('06-first');
    await hit('market-animal-0');
    await capture('07-confirm');
    assert.deepEqual(await read(),open);
    await hit('ranch-confirm');
    const paid=await read();
    assert.equal(paid.coins,open.coins-18);
    assert.deepEqual(paid.tasks.daily,open.tasks.daily);
    await hit('sign-tasks');
    await capture('08-need-feed');
    await hit('task-herd');
    assert.deepEqual(await read(),paid);
    assert.deepEqual(await page.evaluate(()=>[farm().page,farm().slot]),['land',1]);
    assert.ok(await page.evaluate(()=>farm().labels.some(l=>l.node.active&&l.string==='回任务')));
    await capture('09-find-feed');
    await go(1);await later();
    await hit('sign-tasks');
    await hit('task-herd');
    const before=await read();
    await hit('ranch-pen-0');
    await capture('10-feed');
    assert.deepEqual(await read(),before);
    await hit('ranch-confirm');
    const fed=await read();
    assert.equal(fed.stock[0],before.stock[0]-1);
    assert.equal(fed.tasks.herd.hen.feedAnimal.count,1);
    await hit('sign-tasks');
    await capture('11-first-reward');
    const at=await button('task-herd');await drag(at);await drag(at);
    assert.equal((await read()).tasks.bonusXp,1);
    await later();await hit('task-herd');
    assert.equal(await page.evaluate(()=>farm().page),'ranch');
    await capture('12-wait');
    for(let i=1;i<=2;i++){
        await page.evaluate(()=>advance(61000));
        await page.waitForFunction(()=>farm().ranch.scene.states[0]===2);
        await capture('13-egg-'+i);
        const spot=await button('ranch-pen-0');await drag(spot);await drag(spot);
        const collected=await read();
        assert.equal(collected.ranch.collected,i);
        assert.equal(collected.ranch.pens[0].stock,i);
        if(i===1){
            await hit('sign-tasks');await hit('task-herd');
            const won=await read();
            assert.equal(won.tasks.bonusXp,2);
            assert.equal(won.coins,before.coins+10);
            assert.equal(won.ranch.revision,collected.ranch.revision);
            await hit('tasks-back');await later();
            await hit('ranch-pen-0');await hit('ranch-confirm');
        }
    }
    assert.match(await page.evaluate(()=>farm().notice),/畜牧升到 2 级/);
    await capture('14-level');
    await hit('sign-tasks');await hit('task-tab-plant');await hit('task-growth');
    assert.equal((await read()).tasks.id,9);
}
async function milkDaily({page,read,hit,button,drag,capture}){
    const before=await read();
    const goal=before.tasks.daily.findIndex(d=>d.animal===1);
    assert.equal(before.tasks.daily[goal].kind,'collectAnimal');
    await hit('sign-tasks');await capture('15-milk-list');
    await hit('task-daily-'+goal);
    await page.waitForFunction(()=>farm().buttons.some(b=>b.id==='ranch-pen-1'));
    assert.deepEqual(await read(),before);
    assert.ok(await page.evaluate(()=>farm().labels.some(l=>l.node.active&&l.string==='回任务')));
    await capture('16-cow');
    await hit('ranch-pen-1');await hit('sign-tasks');
    await capture('17-milk');
    const at=await button('task-daily-'+goal);
    await drag(at);await drag(at);
    const paid=await read();
    assert.equal(paid.tasks.gems,before.tasks.daily[goal].gems);
    assert.equal(paid.tasks.bonusXp,1);
    assert.equal(paid.ranch.collected,1);
    assert.equal(paid.ranch.pens[1].stock,1);
    // Entering from the planting board preserves that tab, even after visiting the cow.
    await hit('task-tab-herd');
    await hit('task-herd');
    assert.equal((await read()).tasks.bonusXp,2);
    assert.equal((await read()).ranch.revision,paid.ranch.revision);
    await capture('18-both');
}
async function lastMinute({page,read,hit,capture}){
    await page.evaluate(()=>advance(4*3600000+86400000-45000));
    await page.waitForFunction(()=>farm().me.tasks.daily.some(d=>d.kind==='viewStorage'));
    await hit('sign-tasks');
    await capture('19-midnight');
    const tasks=(await read()).tasks.daily;
    for(const [i,t] of tasks.entries()){
        if(t.kind!=='login'){
            await hit('task-daily-'+i);
            if(t.kind==='viewStorage')await hit('tab0');
            await hit('sign-tasks');
        }
        await page.evaluate(()=>advance(410));await hit('task-daily-'+i);
    }
    assert.equal((await read()).tasks.gems,5);
}


// Real input across the new region. Keep the restart snapshot in memory only.
let restartHill;
const pauseTap = page => page.evaluate(()=>advance(420));
async function chooseGoat(hit,page,button){
    await hit('sign-tasks');
    if(await page.evaluate(()=>farm().buttons.some(b=>b.id==='task-tab-herd')))await hit('task-tab-herd');
    if(!await page.evaluate(()=>farm().buttons.some(b=>b.id==='task-animal-5')))await hit('task-next-group');
    await hit('task-animal-5');await button('task-herd');
}
async function hillTrip({page,read,hit,button,go,drag,capture}){
    const before=await read(),later=()=>pauseTap(page);
    await enterPasture(page,drag);await capture('20-valley');
    const arrow=await button('barn-large');
    await drag(arrow,[arrow[0]-90,arrow[1]],arrow);
    await hit('barn-large');await capture('21-hills');
    await hit('build-guest-5');await hit('market-animal-5');await capture('22-adopt');
    assert.ok(await page.evaluate(()=>farm().ranch.scene.badges.some(sp=>sp.node.active&&sp.node.name==='FarmPortrait')),
        'actor preview is present');
    await hit('ranch-cancel');
    assert.deepEqual(await read(),before);
    await later();await hit('market-animal-5');await hit('ranch-confirm');
    const after=await read();
    assert.equal(after.coins,before.coins-340);
    assert.deepEqual(after.ranch.pens.slice(0,4),before.ranch.pens);
    assert.equal(after.ranch.pens[4].owned,false);
    assert.equal(after.ranch.pens[5].owned,true);
    assert.deepEqual(after.tasks.daily,before.tasks.daily);
    await capture('23-hungry');
    await findWheat(hit);await capture('24-find-wheat');await button('return-animal-5');
    await go(0);await button('market-confirm-refill');await capture('25-refill');
    await hit('market-cancel');await hit('return-animal-5');
    assert.deepEqual(await read(),after);
    await chooseGoat(hit,page,button);
    await capture('26-goat-task');await hit('task-herd');
    assert.equal(await page.evaluate(()=>farm().page),'ranch','grass is available, so task navigation must stay at the animal');
    await findWheat(hit);
    await button('return-animal-5');await capture('27-task-field');
    await go(1);await hit('market-confirm-refill');
    const paid=await read();
    assert.equal(paid.coins,after.coins-23);
    assert.equal(paid.plots[1].crop,6);assert.equal(paid.seeds[6],0);
    await capture('28-young');await hit('return-animal-5');
    await hit('sign-tasks');
    assert.equal(await page.evaluate(()=>farm().taskView.animal),5);
    await hit('task-herd');await findWheat(hit);assert.equal(await page.evaluate(()=>farm().slot),1);
    await page.evaluate(()=>advance(1201000));await later();await page.waitForTimeout(1030);await capture('29-grain');
    const planted=(await read()).plots[1];
    const grain=4-Number(!!planted.trouble)-planted.taken.length;
    await go(1);assert.equal((await read()).stock[6],grain);
    await hit('return-animal-5');await hit('ranch-bubble-5');await hit('ranch-crop');
    await capture('30-feed');await button('ranch-confirm');
    assert.equal((await read()).stock[6],grain);
    const confirm=await button('ranch-confirm');await drag(confirm);await drag(confirm);
    const fed=await read();
    assert.equal(fed.stock[6],grain-1);
    assert.equal(fed.tasks.herd.goat.feedAnimal.count,1);
    assert.ok(fed.ranch.pens[5].readyAt>fed.ranch.at);
    await capture('31-fed');await hit('sign-tasks');
    await capture('32-claim');const reward=await button('task-herd');
    await drag(reward);await drag(reward);
    const claimed=await read();
    assert.equal(claimed.tasks.bonusXp,1);
    assert.equal(claimed.coins,fed.coins+5);
    restartHill=await page.evaluate(key=>localStorage.getItem(key),key);
}
async function hillRestart({page,read,hit,button,drag,capture}){
    const old=JSON.parse(restartHill).data.self;
    assert.deepEqual((await read()).ranch,old.ranch);
    await enterPasture(page,drag);await capture('33-resume');
    await hit('ranch-pen-5');assert.deepEqual((await read()).ranch,old.ranch);
    await page.evaluate(()=>advance(721000));
    await page.waitForFunction(()=>farm().ranch.scene.states[5]===2,null,{timeout:4500});
    await capture('34-milk');
    const take=await button('ranch-bubble-5');await drag(take);await drag(take);await capture('35-milk-xp');
    const milk=await read();assert.equal(milk.ranch.pens[5].stock,1);
    assert.equal(milk.ranch.collected,old.ranch.collected+1);
    assert.equal(milk.tasks.herd.goat.collectAnimal.count,1);
    await chooseGoat(hit,page,button);await hit('task-herd');
    const claimed=await read();assert.equal(claimed.tasks.bonusXp,2);
    assert.equal(claimed.coins,milk.coins+5);
    await hit('tasks-back');await adoption(page,hit,4);await hit('ranch-confirm');
    await pauseTap(page);await hit('ranch-pen-4');await hit('ranch-confirm');
    await page.evaluate(()=>advance(481000));
    await page.waitForFunction(()=>farm().ranch.scene.states[4]===2,null,{timeout:4500});
    await capture('36-rabbit');await hit('ranch-pen-4');
    const fiber=await read();assert.equal(fiber.ranch.pens[4].stock,1);
    assert.equal(fiber.stock[0],old.stock[0]-1);
    await hit('barn-stock');await capture('37-stock');
    await hit('stock-product-5');await button('product-sell');
    await hit('panel-cancel');
    assert.deepEqual((await read()).ranch,fiber.ranch);
    await pauseTap(page);await hit('stock-product-5');await hit('product-max');await hit('product-sell');
    const sold=await read();
    assert.equal(sold.coins,fiber.coins+48);
    assert.deepEqual(sold.ranch.pens,fiber.ranch.pens.map((p,i)=>i===5?{...p,stock:0}:p));
    await hit('stock-barn');await hit('sign-tasks');
    await page.evaluate(()=>advance(4*3600000));
    await page.waitForFunction(day=>farm().me.tasks.day>day,old.tasks.day,{timeout:5000});
    const daily=(await read()).tasks.daily;
    assert.equal(daily.length,3);await capture('38-next-day');
}
async function hillShop({page,read,hit,go,button,drag,capture}){
    const before=await read();await capture('39-release');
    await hit('tab1');await capture('40-market');
    const next=await button('market-page-1');await drag(next,[0,0],next);
    await hit('market-page-1');await capture('41-shelf');
    await hit('market-crop-7');await capture('42-potato');await hit('market-cancel');
    await hit('market-animals');await page.waitForFunction(()=>farm().ranch.scene.ready);
    await hit('market-zone-1');await hit('market-zone-2');await capture('43-animals');
    await hit('tab0');await go(1);await hit('picker-page-1');await capture('44-picker');
    assert.deepEqual(await read(),before);
    const packet=await button('seed-pick-7');await drag(packet);await drag(packet);
    assert.deepEqual(await read(),before,'second tap inside the same packet cannot spend coins');
    const confirm=await button('market-confirm-refill');
    assert.ok(confirm[1]-33>-100,'payment is above both rows of packets');
    await capture('44-confirm');await drag(confirm);
    await hit('tab0');await go(4);await button('picker-page-0');await hit('seed-pick-6');await hit('market-confirm-refill');
    assert.equal((await read()).coins,before.coins-52);
    await capture('45-sown');await page.evaluate(()=>advance(850000));
    await page.waitForTimeout(1050);await capture('46-grow');
    await page.evaluate(()=>advance(1900000));await page.waitForTimeout(1050);await capture('47-full');
    const crops=(await read()).plots;
    await go(1);await go(4);const harvested=await read();
    assert.deepEqual(harvested.stock.slice(6,8),[4,1].map(i=>4+Number(crops[i].wet)+Number(crops[i].cared)-Number(!!crops[i].trouble)-crops[i].taken.length));
    await hit('tab2');await hit('stock-next');await capture('48-baskets');
    await hit('stock-crop-7');await hit('panel-cancel');assert.deepEqual((await read()).stock,harvested.stock);
}
// A ready-to-grow farmer at the strawberry gate with no animals. From this point
// on the only change outside the touch stream is the passage of time.
async function gateToHoney({page,read,hit,go,drag,capture}){
    const initial=await read();
    assert.equal(initial.ranch,undefined);
    assert.equal(initial.tasks.open,false);
    await capture('80-gate');
    await go(0);
    assert.equal((await read()).tasks.open,true);
    await pauseTap(page);await go(1);
    assert.equal((await read()).stock[8],4);
    await enterPasture(page,drag);
    await adoption(page,hit,0);await hit('ranch-confirm');
    const starter=await read();
    assert.equal(starter.coins,initial.coins-18);
    const build=async tier=>{
        const before=await read();
        await overview(page,hit);
        await hit('barn-small');await capture('81-plan-'+tier);await hit('build-confirm');
        const after=await read();
        assert.equal(after.houses.small,tier);
        assert.equal(after.houses.large,1);
        assert.equal(after.coins,before.coins-[0,0,40,100,180][tier]);
        assert.deepEqual(after.ranch,before.ranch);
        await page.waitForFunction(()=>farm().ranch.scene.growth<=0);
        await capture('82-done-'+tier);
    };
    for(let i=1;i<=35;i++){
        await pauseTap(page);await hit('ranch-pen-0');await hit('ranch-confirm');
        await page.evaluate(()=>advance(61000));
        await page.waitForFunction(()=>farm().ranch.scene.states[0]===2,null,{timeout:3500});
        await hit('ranch-pen-0');
        assert.equal((await read()).ranch.pens[0].stock,i);
        if(i===3)await build(2);
        if(i===15)await build(3);
    }
    assert.equal((await read()).stock[0],initial.stock[0]-35);
    await build(4);
    await hit('build-shop');await hit('market-animal-6');await hit('ranch-confirm');
    const apiary=()=>oldApiary?hit('ranch-pen-6'):hivePoint(page).then(p=>drag(p));
    await pauseTap(page);await apiary();await hit('ranch-confirm');
    await page.evaluate(()=>advance(1081000));
    await honeyReady(page);
    await capture('83-first-nectar');
    await apiary();await capture('84-first-honey');
    const end=await read();
    assert.equal(end.stock[8],3);assert.equal(end.ranch.pens[6].stock,1);
    assert.equal(end.coins,starter.coins-320-450);
    assert.equal(end.ranch.collected,36);
    assert.equal(end.tasks.herd.bee.collectAnimal.count,1);
    assert.deepEqual(end.tasks.daily.map(t=>t.key),initial.tasks.daily.map(t=>t.key));
}

async function repeatTrade({page,read,hit,drag,button}){
    const before=await read();
    await hit('tab2');await hit('stock-next');
    const p=await button('stock-extra');
    await drag(p);await button('stock-confirm');
    await page.waitForTimeout(385);await drag(p);
    assert.equal((await read()).coins,before.coins);
    assert.deepEqual((await read()).stock,before.stock);
    await pauseTap(page);
    if(await page.evaluate(()=>farm().blocking))await hit('panel-cancel');
    await hit('tab1');await hit('market-animals');
    await page.waitForFunction(()=>farm().ranch.scene.ready);
    const q=[83,-150];
    await drag(q);await button('ranch-confirm');
    await page.waitForTimeout(385);await drag(q);
    assert.equal((await read()).coins,before.coins);
    assert.deepEqual((await read()).ranch,before.ranch);
}

async function barnBuild({page,read,drag,hit,button,capture}){
    const before=await read();
    await capture('60-home');
    await enterPasture(page,drag);
    await capture('61-stables');
    const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
    const first=await raw();
    await hit('barn-small');await capture('62-plan');
    await hit('barn-home');assert.equal(await raw(),first);
    const expand=async(house,tier,fee)=>{
        await pauseTap(page);await hit('barn-'+house);
        const prior=await read(),confirm=await button('build-confirm');
        await drag(confirm);await drag(confirm);
        const built=await read();
        assert.equal(built.houses[house],tier);
        const other=house==='small'?'large':'small';
        assert.equal(built.houses[other],prior.houses[other]);
        assert.equal(built.coins,prior.coins-fee);
        assert.deepEqual(built.ranch,prior.ranch);
        assert.deepEqual(built.tasks.daily,prior.tasks.daily);
        await page.waitForFunction(()=>farm().ranch.scene.growth<=0);
    };
    await expand('small',3,100);await expand('small',4,180);
    await pauseTap(page);await capture('63-barn');
    await hit('build-shop');await hit('market-animal-6');await capture('64-bee');
    await hit('ranch-confirm');
    const apiary=()=>oldApiary?button('ranch-pen-6'):hivePoint(page);
    if(oldApiary)await button('barn-home');
    else await apiary();
    assert.equal((await read()).coins,before.coins-280-450);
    await pauseTap(page);
    const pen=await apiary();
    await drag(pen,[pen[0]+72,pen[1]-38]);
    assert.equal(await page.evaluate(()=>farm().ranch.open),false);
    await drag(await apiary());await capture('65-flower');await hit('ranch-confirm');
    const start=await read();
    assert.equal(start.stock[8],before.stock[8]-1);
    assert.ok(start.ranch.pens[6].readyAt>epoch);
    await pauseTap(page);await drag(await apiary());
    assert.deepEqual(await read(),start);
    await page.evaluate(()=>advance(1081000));
    await honeyReady(page);
    await capture('66-honey');
    const bee=await apiary();await drag(bee);await drag(bee);
    const picked=await read();
    assert.equal(picked.ranch.pens[6].stock,1);
    assert.equal(picked.ranch.collected,start.ranch.collected+1);
    if(oldApiary)await hit('barn-home');
    else await enterPasture(page,drag);
    await expand('large',3,140);await expand('large',4,250);
    await hit('build-shop');await hit('market-animal-7');await hit('ranch-confirm');
    await pauseTap(page);await hit('ranch-pen-7');await hit('ranch-grass');await hit('ranch-confirm');
    assert.equal((await read()).stock[6],start.stock[6]);
    assert.equal((await read()).houses.grass,start.houses.grass-1);
    await pauseTap(page);await overview(page,hit);
    await page.evaluate(()=>advance(1501000));
    await page.waitForFunction(()=>farm().ranch.scene.states[7]===2);
    await capture('67-meadow');
    await hit('ranch-pen-7');await hit('barn-stock');
    await capture('68-baskets');await hit('stock-product-6');await capture('69-trade');
    const sale=await button('product-sell'),cash=(await read()).coins;
    await drag(sale);await drag(sale);
    const sold=await read();
    assert.equal(sold.coins,cash+70);assert.equal(sold.ranch.pens[6].stock,0);
    assert.equal(sold.ranch.pens[7].stock,1);
    await hit('stock-barn');await button('ranch-pen-7');
}

async function barnHarvest({page,read,go,hit,capture}){
    const before=await read();
    await capture('70-garden');
    for(let i=0;i<4;i++){await pauseTap(page);await go(i);}
    const after=await read();
    for(let i=8;i<12;i++)assert.ok(after.stock[i]>before.stock[i]);
    await hit('tab2');await hit('stock-next');await capture('71-fruit');
    await hit('stock-crop-11');await hit('panel-cancel');
    await hit('tab1');await hit('market-page-1');await capture('72-store');
    await hit('market-crop-11');await capture('73-bag');await hit('market-cancel');
}

async function hillCrowd({page,read,hit,button,drag,go,capture}){
    const size=(await read()).plots.length;
    await capture('50-ripe-'+size);
    for(const slot of [0,Math.floor(size/2),size-1]){
        await go(slot);
        assert.equal((await read()).plots[slot],null,'correct plant at '+slot);
    }
    // Dismiss batch harvest so the bridge is visible again.
    await hit('tab0');
    const before=await read();
    await enterPasture(page,drag);
    const nodes=()=>page.evaluate(()=>farm().ranch.scene.root.children.length);
    const initial=await nodes();
    for(let i=0;i<5;i++){
        await pauseTap(page);await hit('barn-large');await hit('build-guest-5');await button('ranch-pen-5');
        assert.ok(await page.evaluate(()=>farm().ranch.scene.animals[5].active&&farm().ranch.scene.camera.zoom>1));
        await pauseTap(page);await hit('barn-home');await button('ranch-pen-0');
        assert.equal(await nodes(),initial);
    }
    assert.deepEqual(await read(),before);
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource')
        .filter(r=>r.name.endsWith('.png')||r.name.endsWith('.jpg'))
        .some((r,i,set)=>set.findIndex(q=>q.name===r.name)!==i)),false,'no repeated image requests');
}
async function hillLock({page,read,hit,button,drag,capture}){
    const before=await read();await enterPasture(page,drag);
    if(before.level<5){await hit('barn-small');await capture('49-gate');await button('build-levels');await hit('barn-home');}
    else{
        await adoption(page,hit,5);await capture('49-gate');await button('ranch-warehouse');
        assert.equal(await page.evaluate(()=>farm().buttons.some(b=>b.id==='ranch-confirm')),false);
        await hit('ranch-cancel');
    }
    assert.deepEqual(await read(),before);
}

async function main() {
    assert(process.argv[2] && process.env.V2_PLAYWRIGHT && process.env.V2_CHROME,
        'Set V2_PLAYWRIGHT and V2_CHROME, then run node tools/test-farm-touch.cjs <Cocos Web directory>');
    const root = fs.realpathSync(process.argv[2]);
    assert(fs.existsSync(path.join(root, 'index.html')), 'Expected a Web build');
    const { chromium } = require(process.env.V2_PLAYWRIGHT);
    console.log('Testing Cocos Web export:', root);
    const { server, origin } = await serve(root);
    let browser;
    try {
        browser = await chromium.launch({ executablePath: process.env.V2_CHROME, headless: true, args: ['--mute-audio'] });
        const day = Math.floor((epoch+28800000)/86400000);
        const legacy = {yard:{day, pick:-1, rank:0, done:false, made:0, owned:[0,0,0],styles:[0,0,0]},
            tasks:{version:1,id:1,count:0,day,gems:0,claimed:0,done:1}};
        const unlocked = {...legacy,level:3,picked:12,tasks:{...legacy.tasks,id:8,count:3}};
        const hills={...unlocked,level:7,coins:940,stock:[8,0,0,0,0,0],ranch:{version:2,revision:60,at:epoch,collected:24,
            pens:[60,180,120,300].map(seconds=>({owned:true,readyAt:epoch+seconds*1000,stock:1}))}};
        const safe={top:59,capsule:93,bottom:34};
        await exercise(browser,origin,320,568,save(9,{...unlocked,level:15,coins:2000,
            seeds:[6,1,0,0,0,0,0,0,0,0,0,0],stock:[8,0,0,0,0,0,3,0,2,4,4,4]}),repeatTrade);
        for(const [w,h,inset] of [[390,844],[320,568],[430,932,safe],[768,1024,{top:24,capsule:54,bottom:14}],[1024,768,{top:24,capsule:54,bottom:14}]]){
            const meadow={...hills,level:15,barn:1,coins:2000,ranch:{...hills.ranch,revision:180,collected:65},
                seeds:[6,1,0,0,0,0,0,0,0,0,0,0],stock:[8,0,0,0,0,0,3,0,2,0,0,0]};
            await exercise(browser,origin,w,h,save(9,meadow),barnBuild,inset);
            const plots=[7200,10800,21600,28800].map((t,i)=>({...sprout(),crop:8+i,start:epoch-t*1000-1000,end:epoch-1000}));
            await exercise(browser,origin,w,h,save(16,{...meadow,plots:[...plots,...plots.map(p=>({...p,end:epoch+12000})),...plots.map(p=>({...p,start:epoch-1000,end:epoch+7200000})),null,null,null,null]}),barnHarvest,inset);
        }

        for(const [w,h,inset] of [[390,844],[320,568],[430,932,safe]]){
            await exercise(browser,origin,w,h,save(9,hills),hillShop,inset);
            await exercise(browser,origin,w,h,save(9,hills),hillTrip,inset);
            if(restartHill)await exercise(browser,origin,w,h,restartHill,hillRestart,inset,JSON.parse(restartHill).data.self.ranch.at+1000);
        }
        await exercise(browser,origin,320,568,save(9,{...hills,level:4,ranch:{...hills.ranch,collected:11}}),hillLock);
        await exercise(browser,origin,390,844,save(9,{...hills,coins:0}),hillLock);
        for(const count of [16,25])await exercise(browser,origin,320,568,save(count,{...hills,level:20,
            plots:Array.from({length:count},(_,i)=>({...sprout(),crop:6+i%2,start:epoch-2701000,end:epoch-1000})),
            ranch:{...hills.ranch,pens:[...hills.ranch.pens,{owned:true,stock:1,readyAt:0},{owned:true,stock:1,readyAt:0}]}
        }),hillCrowd);
        const fruit={...sprout(),crop:3,start:epoch-901000,end:epoch-1000};
        const turn={...unlocked,level:4,picked:11,stock:[3,0,0,0,0,0],tasks:{...unlocked.tasks,count:2},
            plots:[fruit,{...sprout(),start:epoch-31000,end:epoch-1000},null,null,null,null]};
        await exercise(browser,origin,390,844,save(6,{...turn,level:8,coins:790,
            plots:[fruit,{...sprout(),crop:8,start:epoch-7201000,end:epoch-1000},null,null,null,null],
            seeds:[6,1,0,0,0,0,0,0,0,0,0,0],stock:[40,...Array(11).fill(0)]}),gateToHoney);
        await exercise(browser,origin,390,844,save(6,turn),strawberry);
        await exercise(browser,origin,320,568,save(6,turn),strawberry);
        await exercise(browser,origin,430,932,save(6,{ranch:{version:1,at:epoch,revision:2,
            pens:[{owned:false,readyAt:0,stock:0},{owned:true,readyAt:epoch-1000,stock:0}]}}),milkDaily);
        await exercise(browser,origin,390,844,save(6,{}),lastMinute);
        const picnic = { level: 7, picnic: 3, orders: 2, ticket: { id: 2, i: 2, qty: 5, price: 75 } };
        const item = (crop, ms) => ({ ...sprout(), crop, start: epoch - 70000, end: epoch + ms });
        await exercise(browser, origin, 320, 568, save(6,{...legacy,level:1,coins:40,bags:0}), taskCycle);
        await exercise(browser, origin, 390, 844, save(6, {...legacy,level: 6, plots: [
            item(5,14330000), {...sprout(),start:epoch-20000,end:epoch+10000},item(5,14330000),null,null,null
        ]}), stableCare);
        await exercise(browser, origin, 390, 844, save(9,picnic), yardAmbience);
        const pens = [{ owned: true, readyAt: epoch - 5000, stock: 0 }, { owned: true, readyAt: 0, stock: 0 }];
        await exercise(browser, origin, 320, 568, save(9, { level: 3, coins: 274, stock: [4, 5, 2, 3, 0, 0],
            ranch: { version: 1, at: epoch, revision: 17, collected: 7, pens } }), ranchHills);
        await exercise(browser, origin, 390, 844, save(9, { level: 3, ranch: { version: 1, at: epoch,
            revision: 7, pens: [pens[0], { ...pens[1], stock: 2 }] } }), ranchMenu);
        await exercise(browser, origin, 320, 568, save(9, { orders: 1, picnic: 1, ticket: {id: 1, i: 1, qty: 4, price: 37},
            stock: [2, 5, 0, 0, 0, 0], ranch: {version: 1, at: epoch, revision: 3,
                pens: [{...pens[1], stock: 1}, {...pens[1], owned: false}]} }), ranchConflict);
        await exercise(browser, origin, 320, 568, save(16, { level: 20, coins: 7425,
            plots: [item(0, 100000), ...Array(15).fill(null)] }), expandEstate);
        await exercise(browser, origin, 320, 568, save(6, unlocked), crossBridge);
        await exercise(browser, origin, 430, 932, save(16, { ...unlocked,level:11 }), crossBridge);
        await exercise(browser, origin, 320, 568, save(9, { ...picnic, stock: [2, 0, 0, 0, 0, 0], bags: 0 }), inventoryClarity);
        await exercise(browser, origin, 390, 844, save(9, { ...picnic, stock: [2, 0, 7, 0, 0, 0] }), inventoryClarity);
        await exercise(browser, origin, 320, 568, save(6, unlocked), ranchPriceHit);
        await exercise(browser, origin, 320, 568, save(6, { level: 1 }), ranchLocked);
        await exercise(browser, origin, 430, 932, save(6, { ...unlocked, coins: 82, stock: [3, 0, 0, 0, 0, 0],
            plots: [...Array(5).fill(null), item(0, -1000)] }), ranchReserved);
        await exercise(browser, origin, 390, 844, save(9, { ...unlocked, stock: [4, 0, 1, 0, 0, 0] }), ranchTrade);
        await exercise(browser, origin, 320, 568, save(9, { ...picnic,
            plots: [item(3, 60000), item(0, -1000), ...Array(7).fill(null)] }), riverChoice);
        await exercise(browser, origin, 390, 844, save(9, { ...picnic,
            plots: [item(3, 65000), item(0, -1000), item(3, 38000), ...Array(6).fill(null)] }), riverMeal);
        if(paidMeal)await exercise(browser,origin,390,844,paidMeal,mealRestart,undefined,epoch+50000);
        await exercise(browser, origin, 320, 568, save(6, {
            plots: [...Array(5).fill(null), item(0, -1000)] }), riverPicnic);
        await exercise(browser, origin, 430, 932, save(6, { seeds: Array(6).fill(0) }), riverNoSeeds);
        await exercise(browser, origin, 320, 568, save(16, { level: 11,
            plots: Array.from({ length: 16 }, (_, i) => item(1, i === 15 ? -1000 : 40000)) }), riverFull);
        await exercise(browser, origin, 390, 844, save(9, { ...picnic, dogUntil: epoch + 60000 }), cottageLife);
        await exercise(browser, origin, 390, 844, save(9, picnic), livingYard);
        await exercise(browser, origin, 320, 568, save(16, { ...picnic, level: 11, coins: 1 }), trialOnly);
        await exercise(browser, origin, 430, 932, save(6, {}), trialOnly);
        await exercise(browser, origin, 430, 932, save(6, { level: 7, picnic: 1, orders: 2,
            ticket: { id: 2, i: 2, qty: 5, price: 75 } }), firstGuest);
        await exercise(browser, origin, 390, 844, save(9, { level: 7, picnic: 3, orders: 2,
            ticket: { id: 2, i: 2, qty: 5, price: 75 } }), picnicBank);
        await exercise(browser, origin, 390, 844, save(6, { coins: 3, seeds: [0, 1, 0, 0, 0, 0],
            plots: [null, sprout(), null, null, null, null] }), refillCare);
        await exercise(browser, origin, 430, 932, save(7, { orders: 2, picnic: 3,
            ticket: { id: 2, i: 2, qty: 5, price: 75 }, stock: [12, 5, 29, 10, 8, 9] }), bulkShopStock);
        await exercise(browser, origin, 320, 568, save(16, { level: 11, plots: Array.from({ length: 16 },
            () => ({ ...sprout(), start: epoch - 31000, end: epoch - 1000 })) }), harvestCorners);
        const tomato = { ...sprout(), crop: 1, start: epoch - 91000, end: epoch - 1000 };
        const plots = Array(16).fill(null);
        plots[1] = tomato;
        await exercise(browser, origin, 390, 844, save(16, { level: 11, plots }), canopyOverlap);
        await exercise(browser, origin, 390, 844, save(9, { level: 6, coins: 220 }), expandDeed);
        await exercise(browser, origin, 390, 844, save(6, { seeds: [1, 2, 2, 0, 0, 0] }), noTray);
        await exercise(browser, origin, 390, 844, save(6, {}), fieldSounds);
        await exercise(browser, origin, 390, 844, save(6, {
            plots: [sprout(), null, null, null, null, null] }), holdToInspect);
        await exercise(browser, origin, 390, 844, save(6, { plots: [
            {...sprout(), trouble:'weed'}, {...sprout(), trouble:'bug'}, null, null, null, null] }), fieldTrouble);
        for (const [width, height, capsule, bottom] of [[320, 568, 55, 8], [390, 844, 78, 34], [430, 932, 88, 34]]) {
            await exercise(browser, origin, width, height, save(6, { bags: 1, plots: [sprout(), sprout(), null, null, null, null] }),
                lastBag, { top: capsule - 30, capsule, bottom });
        }
    } finally {
        server.close();
        await browser?.close();
    }
}
module.exports={serve,save,key,exercise,epoch,oldApiary,hivePoint};
if(require.main===module)main().catch(error => { console.error(error); process.exitCode = 1; });
