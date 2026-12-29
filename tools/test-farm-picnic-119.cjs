'use strict';
// V2_PLAYWRIGHT and V2_CHROME as in test-farm-touch.cjs. FARM_SHOTS is optional.
// node tools/test-farm-picnic-119.cjs build/market-web-c
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { serve, exercise, save, epoch, key } = require('./test-farm-touch.cjs');

function sharedCorn() {
    // The daily gift is already claimed so its dot cannot hide a bad picnic indicator.
    // An unwatered, weedy corn plot yields exactly three when the player harvests it.
    const corn = { crop: 2, start: epoch - 301000, end: epoch - 1000, wet: false,
        fed: false, trouble: 'weed', cared: false, taken: [] };
    return save(6, {
        level: 7, day: Math.floor((epoch + 28800000) / 86400000), picnic: 2, orders: 2,
        ticket: { id: 2, i: 2, qty: 5, price: 75 }, stock: [3, 0, 5, 0, 0, 0],
        plots: [corn, null, null, null, null, null],
    });
}

async function picnicReserve({ page, read, hit, go, capture, button, drag }) {
    const screen = () => page.evaluate(() => {
        const f = farm();
        return { page: f.page, basket: f.album.key, buttons: f.buttons.map(b => b.id),
            labels: f.labels.filter(l => l.node.activeInHierarchy).map(l => l.string) };
    });
    const check = async (tag, view, marker, visible, hidden) => {
        const ui = await screen();
        await capture(tag);
        assert.equal(ui.page, view);
        assert.equal(ui.basket, marker, 'picnic basket readiness');
        for (const text of visible) assert.ok(ui.labels.includes(text), JSON.stringify({tag, text, ui}));
        for (const text of hidden) assert.ok(!ui.labels.includes(text), JSON.stringify({tag, text, ui}));
        assert.deepEqual(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).data.self, key), await read());
        return ui.buttons;
    };
    const start = await read();
    await check('01-reserved', 'land', '2-false', [], ['去送菜']);
    await hit('tab4');
    await hit('diary-picnic');
    const unavailable = await check('02-short', 'picnic', '2-false',
        ['奶蛙的玉米沙拉', '玉米 0/3', '去收玉米'], ['送到野餐桌']);
    assert.ok(!unavailable.includes('picnic-2'));
    // This is the same spot as the eventual delivery button. It may only navigate.
    await hit('picnic-plant-2');
    await check('03-find', 'land', '2-false', ['回野餐'], ['去送菜']);
    assert.deepEqual(await read(), start, 'finding corn must not consume the warehouse reservation');
    await go(0);
    const full = await read();
    assert.deepEqual([full.stock[0], full.stock[2], full.orders, full.picnic, full.coins], [3, 8, 2, 2, start.coins]);
    assert.equal(full.plots[0], null);
    await check('04-ready', 'land', '2-true', ['去送菜'], ['回野餐']);
    await hit('sign-picnic');
    const available = await check('05-deliver', 'picnic', '2-true',
        ['玉米 3/3', '萝卜 3/3', '送到野餐桌', '交付得 59 金币  ·  12 经验'], ['去收玉米']);
    assert.ok(!available.includes('picnic-plant-2'));
    const spot = await button('picnic-2');
    await drag(spot);
    await drag(spot);
    await page.waitForFunction(() => !farm().touring);
    const settled = await read();
    assert.deepEqual([settled.stock[0], settled.stock[2], settled.orders, settled.picnic,
        settled.coins, settled.xp], [0, 5, 2, 3, start.coins + 59, full.xp + 12]);
    assert.deepEqual(settled.ticket, start.ticket);
    await hit('tab2');
    await check('06-protected', 'stock', '3-false', ['订单  玉米 5/5', '交付'], ['找货']);
    assert.deepEqual(await read(), settled);
    console.log('Corn 5 -> 8 -> 5, radish 3 -> 0, coins', start.coins, '->', settled.coins, 'ticket', settled.ticket);
}

async function main() {
    assert.ok(!process.env.FARM_CASES, 'unset FARM_CASES so the scenario cannot be skipped');
    const { chromium } = require(process.env.V2_PLAYWRIGHT);
    const root = fs.realpathSync(process.argv[2]);
    assert.ok(fs.existsSync(path.join(root, 'index.html')));
    const { server, origin } = await serve(root);
    let browser;
    try {
        browser = await chromium.launch({ executablePath: process.env.V2_CHROME, headless: true, args: ['--mute-audio'] });
        console.log('Cocos Web', root, 'Chromium', browser.version());
        for (const [width, height, top, capsule, bottom] of [
            [320, 568, 20, 48, 10], [390, 844, 47, 80, 34],
            [768, 1024, 38, 68, 20], [1024, 768, 38, 68, 20],
        ]) {
            await exercise(browser, origin, width, height, sharedCorn(), picnicReserve, { top, capsule, bottom });
        }
    } finally {
        server.close();
        await browser?.close();
    }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
