'use strict';
// Run with the same browser environment as test-farm-touch.cjs against a local release Web export.
// Each case gets an isolated Chromium context. Only the test origin receives synthetic storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { serve, save, key, exercise, epoch } = require('./test-farm-touch.cjs');

const checkpoint = 'naiwa.garden.local:before-120';
const quarantine = 'naiwa.garden.local:damaged-120';
const broken = '{"formatVersion":';
const day = Math.floor((epoch + 28800000) / 86400000);
const original = save(6, {
    coins: 739,
    yard: { day, pick: -1, rank: 0, done: false, made: 0, owned: [0,0,0], styles: [0,0,0] },
    tasks: { version: 1, id: 1, count: 0, day, gems: 1, claimed: 1, done: 1 },
});

// Simulate the storage adapter's failure boundary. Never replace FarmBook or call a game action.
function setup({ backup, fault, missing }) {
    return page => page.addInitScript(({ key, checkpoint, quarantine, backup, fault, missing }) => {
        if (location.hostname !== '127.0.0.1') return;
        if (missing) localStorage.removeItem(key);
        if (backup) localStorage.setItem(checkpoint, backup);
        const { getItem, setItem } = Storage.prototype;
        const writes = [];
        window.fault = fault;
        window.snapshot = () => ({
            primary: getItem.call(localStorage, key),
            backup: getItem.call(localStorage, checkpoint),
            damaged: getItem.call(localStorage, quarantine),
            writes,
        });
        Storage.prototype.getItem = function (name) {
            if (this === localStorage && window.fault === 'read' && name === key)
                throw new DOMException('Simulated read failure', 'SecurityError');
            return getItem.call(this, name);
        };
        Storage.prototype.setItem = function (name, value) {
            if (this !== localStorage || ![key, checkpoint, quarantine].includes(name))
                return setItem.call(this, name, value);
            if (window.fault === name) throw new DOMException('Simulated full storage', 'QuotaExceededError');
            setItem.call(this, name, value);
            writes.push(name);
            if (name === key && window.fault === 'ack') throw Error('Simulated lost acknowledgement');
        };
    }, { key, checkpoint, quarantine, backup, fault, missing });
}

const stored = page => page.evaluate(() => snapshot());
const setFault = (page, value = '') => page.evaluate(fault => { window.fault = fault; }, value);
async function unchanged(page, primary, backup = null) {
    assert.deepEqual(await stored(page), { primary, backup, damaged: null, writes: [] });
}
async function dialog(page, code, controls, ...words) {
    const actual = await page.evaluate(() => ({
        issue: farm().local.issue,
        buttons: farm().buttons.map(b => b.id).sort(),
        labels: farm().labels.filter(l => l.node.activeInHierarchy).map(l => l.string),
    }));
    assert.equal(actual.issue, code);
    assert.deepEqual(actual.buttons, controls.map(id => 'save-' + id).sort());
    for (const word of words) assert.ok(actual.labels.includes(word), JSON.stringify(actual.labels));
}
async function tap({ page, hit }, id) {
    const bounds = name => page.evaluate(name => {
        const { x, y, w, h } = farm().buttons.find(b => b.id === 'save-' + name);
        return { x, y, w, h };
    }, name);
    const previous = id === 'restore' || id === 'discard' ? await bounds(id) : null;
    // Deliberate choices at the same location must respect the game's double-tap guard.
    await page.evaluate(() => advance(350));
    await hit('save-' + id);
    if (previous) {
        // Protect the full hit areas even after the short double-tap guard expires.
        const confirm = await bounds('confirm');
        assert.ok(2 * Math.abs(previous.x - confirm.x) > previous.w + confirm.w ||
            2 * Math.abs(previous.y - confirm.y) > previous.h + confirm.h,
            'Confirmation overlaps the previous ' + id + ' target: ' + JSON.stringify({ previous, confirm }));
    }
}
async function home(ui) {
    await tap(ui, 'home');
    assert.equal(await ui.page.evaluate(() => engine.director.getScene().getChildByName('Canvas')
        .getComponent('NaiwaPreviewBootstrap').maps.current), 'home');
}
async function resumed({ page, read }, restored = false, missing = false) {
    const { primary, backup, damaged, writes } = await stored(page);
    assert.equal(backup, original);
    assert.equal(damaged, restored && !missing ? broken : null);
    assert.deepEqual(writes, restored ? [...(missing ? [] : [quarantine]), key, key] : [checkpoint, key]);
    const progress = JSON.parse(primary);
    assert.equal(progress.revision, restored ? 10 : 9); // restoration and v1 task refresh are separate transactions
    assert.deepEqual(progress.data.self, await read());
    const { coins, tasks } = progress.data.self;
    assert.deepEqual([coins, tasks.version, tasks.gems, tasks.daily[0].claimed], [739, 2, 1, true]);
    assert.equal(await page.evaluate(() => farm().local.issue), undefined);
    await uiReady(page);
}
async function uiReady(page) {
    const ids = await page.evaluate(() => farm().buttons.map(b => b.id));
    assert.ok(ids.includes('tab1') && ids.includes('tab2') && !ids.some(id => id.startsWith('save-')));
}

const future = JSON.stringify({ ...JSON.parse(original), schemaVersion: 4 });
const unfamiliar = JSON.parse(original);
unfamiliar.data.homes[1].barn = 4;
const unknown = JSON.stringify(unfamiliar);

async function newerProgress(ui) {
    const { page, capture } = ui;
    await dialog(page, 'future-schema', ['help', 'home'], '这份进度需要更新游戏', '原存档已保留');
    await capture('01-update');
    await tap(ui, 'help');
    await dialog(page, 'future-schema', ['help-back', 'home'], '完全退出后打开最新版本再试');
    await capture('02-update-help');
    await tap(ui, 'help-back');
    await home(ui);
    await unchanged(page, future, original);
    await capture('03-map');
}

async function readRetry(ui) {
    await dialog(ui.page, 'read-failed', ['retry', 'home'], '重新读取');
    await ui.capture('04-read');
    await unchanged(ui.page, original);
    await setFault(ui.page);
    await tap(ui, 'retry');
    await resumed(ui);
}

async function restoreProgress(ui) {
    const { page, capture, drag } = ui;
    const options = () => dialog(page, 'invalid-save', ['help', 'restore', 'home'], '进度暂时无法读取', '原存档已保留');
    await options();
    await capture('05-damaged');
    await drag([0, -337]); // a warehouse tap behind the warning must do nothing
    await options();
    await tap(ui, 'help');
    await dialog(page, 'invalid-save', ['help-back', 'home'], '请保留微信数据，勿删除小游戏');
    await capture('06-protect');
    await tap(ui, 'help-back');
    await tap(ui, 'restore');
    await dialog(page, 'invalid-save', ['cancel', 'confirm'], '备份之后的进度将回退', '确认回退到备份');
    await capture('07-confirm');
    await tap(ui, 'cancel');
    await options();
    await unchanged(page, broken, original);
    await tap(ui, 'restore');
    await unchanged(page, broken, original);
    await tap(ui, 'confirm');
    await resumed(ui, true);
    await capture('08-resumed');
}

async function unusableBackup(ui) {
    await dialog(ui.page, 'invalid-save', ['help', 'home'], '进度暂时无法读取', '原存档已保留');
    await ui.capture('09-unusable');
    await home(ui);
    await unchanged(ui.page, broken, '{');
}

async function unknownNeighbour(ui) {
    await dialog(ui.page, 'invalid-save', ['help', 'home'], '进度暂时无法读取');
    await home(ui);
    await unchanged(ui.page, unknown, original);
}

async function checkpointRetry(ui) {
    const { page } = ui;
    await dialog(page, 'backup-failed', ['retry', 'home'], '升级前备份未完成', '重新备份');
    await ui.capture('10-backup');
    await tap(ui, 'retry');
    await unchanged(page, original);
    await setFault(page);
    await tap(ui, 'retry');
    await resumed(ui);
}

async function lostPrimary(ui) {
    await dialog(ui.page, 'read-failed', ['retry', 'restore', 'home'], '重新读取');
    await tap(ui, 'retry');
    await tap(ui, 'restore');
    await unchanged(ui.page, null, original);
    await tap(ui, 'confirm');
    await resumed(ui, true, true);
}

async function failedPreservation(ui) {
    await tap(ui, 'restore');
    await tap(ui, 'confirm');
    await dialog(ui.page, 'invalid-save', ['help', 'restore', 'home'], '未能恢复，原进度已保留');
    await unchanged(ui.page, broken, original);
    await ui.capture('11-preserve');
    await home(ui);
}

async function buySeed(ui, fault) {
    await resumed(ui);
    await ui.hit('tab1');
    await ui.hit('market-crop-1');
    await setFault(ui.page, fault);
    await ui.hit('market-confirm-buy');
    await dialog(ui.page, 'save-failed', ['retry', 'home'], '操作已暂存，请重试保存');
    const pending = await ui.read();
    assert.deepEqual([pending.coins, pending.seeds[1]], [733, 2]);
    await setFault(ui.page);
}

async function lostAcknowledgement(ui) {
    await buySeed(ui, 'ack');
    const before = await stored(ui.page);
    assert.deepEqual(before.writes, [checkpoint, key, key]);
    assert.deepEqual(JSON.parse(before.primary).data.self, await ui.read());
    await ui.capture('12-write');
    await tap(ui, 'retry');
    await uiReady(ui.page);
    assert.deepEqual(await stored(ui.page), before, 'retry cannot charge for the seed twice');
}

async function competingSave(ui) {
    const { page, capture } = ui;
    await buySeed(ui, key);
    const other = JSON.parse((await stored(page)).primary);
    assert.equal(other.data.self.coins, 739);
    other.revision++;
    other.data.self.coins = 802;
    await page.evaluate(([k, data]) => localStorage.setItem(k, data), [key, JSON.stringify(other)]);
    const concurrent = await stored(page);
    await tap(ui, 'retry');
    await dialog(page, 'conflict', ['discard', 'home'], '其他窗口更新了进度');
    await capture('13-conflict');
    await tap(ui, 'discard');
    await dialog(page, 'conflict', ['cancel', 'confirm'], '本次未保存的操作会丢失');
    await capture('14-discard');
    await tap(ui, 'cancel');
    assert.equal((await ui.read()).coins, 733);
    assert.deepEqual(await stored(page), concurrent);
    await tap(ui, 'discard');
    await tap(ui, 'confirm');
    await uiReady(page);
    assert.deepEqual(await ui.read(), other.data.self);
    assert.deepEqual(await stored(page), concurrent);
}

async function main() {
    assert(process.argv[2] && process.env.V2_PLAYWRIGHT && process.env.V2_CHROME,
        'Set V2_PLAYWRIGHT and V2_CHROME, then run node tools/test-farm-recovery.cjs <Cocos release Web directory>');
    const root = fs.realpathSync(process.argv[2]);
    assert(fs.existsSync(path.join(root, 'index.html')), 'Expected a Web build');
    const { chromium } = require(process.env.V2_PLAYWRIGHT);
    const { server, origin } = await serve(root);
    let browser;
    try {
        browser = await chromium.launch({ executablePath: process.env.V2_CHROME, headless: true, args: ['--mute-audio'] });
        const run = (width, height, primary, scenario, options = {}) =>
            exercise(browser, origin, width, height, primary, scenario, options.inset, epoch, setup(options));
        await run(320, 568, future, newerProgress, { backup: original });
        await run(390, 844, original, readRetry, { fault: 'read' });
        await run(320, 568, broken, restoreProgress, { backup: original });
        await run(430, 932, broken, unusableBackup, { backup: '{', inset: { top: 59, capsule: 93, bottom: 34 } });
        await run(390, 844, unknown, unknownNeighbour, { backup: original });
        await run(768, 1024, original, checkpointRetry, { fault: checkpoint, inset: { top: 24, capsule: 54, bottom: 14 } });
        await run(390, 844, '', lostPrimary, { missing: true, backup: original });
        await run(390, 844, broken, failedPreservation, { backup: original, fault: quarantine });
        await run(390, 844, original, lostAcknowledgement);
        await run(1024, 768, original, competingSave);
    } finally {
        server.close();
        await browser?.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
