'use strict';
// Post-build patch for this diagnostic copy only. Never change Creator or a live build.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {patchBridge} = require('./cc-bridge.cjs');

const engine = 'cocos-js/_virtual_cc-DSsdqisG.js';
const signatures = {
  'game.js': 'AE7C0256508B4F8C2B0A97E67291C43E9C9317CECFC6DB7B2495B0818A22AA05',
  'first-screen.js': 'C7A19EE38941DDE88F22C4A2B8329CC52D485EE14CF5221DBA061114FC30A1BA',
  'web-adapter.js': '699AD028D891E2671B6BE8C46BD7835D9DADBDA23758B072E3DB22085EDEA34F',
  [engine]: 'F8A36414C80BAB8CC3D0177299240E68A2D2F64BB9172060BC5812235BE45338',
};
const sha = s => crypto.createHash('sha256').update(s).digest('hex').toUpperCase();

// The functions below are embedded verbatim. Do not capture Node variables.
function registerDirection(callback) {
  try {
    if (typeof wx.onDeviceOrientationChange === 'function') {
      wx.onDeviceOrientationChange(callback);
    } else {
      console.warn('[M2A1 boot] direction API missing');
    }
  } catch (_) {
    console.warn('[M2A1 boot] direction registration threw');
  }
}

function bootWatch() {
  let stage = '', started = Date.now(), timer = null, hidden = false, ended = false;
  let notified = false, pending = '';
  let failure = '', part = '';
  const listen = ['onHide','onShow','offHide','offShow'].every(k => typeof wx[k] === 'function');
  function clear() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }
  function detach() {
    clear();
    if (listen) {
      try { wx.offHide(hide); } catch (_) {}
      try { wx.offShow(show); } catch (_) {}
    }
  }
  function tip(kind) {
    if (hidden) { pending = kind; return; }
    const toast = () => {
      try { wx.showToast({title:'M2A1 ' + stage + kind + (failure ? ' ' + failure.split('\n')[0] : ''), icon:'none', duration:6000}); } catch (_) {}
    };
    try {
      if (failure && typeof wx.showModal === 'function') {
        wx.showModal({title:'M2A1 启动未完成', showCancel:false, confirmText:'知道了',
          content:stage + (part ? ' · ' + part : '') + '\n' + failure + '\n请截图保留提示，再退出并用普通预览对照。', fail:toast});
      } else toast();
    } catch (_) { toast(); }
  }
  function arm() {
    clear();
    if (hidden || ended || notified) return;
    // Observe only. Never resolve a frame, start an extra engine or force a background launch.
    timer = setTimeout(() => {
      timer = null;
      if (hidden || ended) return;
      notified = true;
      console.warn('[M2A1 boot] slow', stage, Date.now() - started);
      tip('等待过久');
    }, 15000);
  }
  function hide() { hidden = true; clear(); }
  function show() {
    if (!hidden) return;
    hidden = false;
    if (pending) { tip(pending); pending = ''; }
    if (ended) detach();
    else arm();
  }
  if (listen) {
    try { wx.onHide(hide); wx.onShow(show); } catch (_) { detach(); }
  }
  return {
    part(name) { part = name; },
    mark(name) {
      if (ended) return;
      part = '';
      stage = name;
      console.info('[M2A1 boot]', stage, Date.now() - started);
      arm();
    },
    fail(err) {
      if (ended) return;
      ended = true;
      clear();
      // Keep only known types, symbols and code locations. No paths or message text.
      failure = 'Error';
      try {
        const type = err && /^(Type|Reference|Range|Syntax)?Error$/.test(err.name) ? err.name : 'Error';
        const msg = String(err && err.message || '');
        const key = msg.match(/\b(getSystemInfoSync|getDeviceInfo|getAppBaseInfo|getWindowInfo|onTouchStart|onTouchMove|onTouchEnd|onTouchCancel|onHide|onShow|onWindowResize|language|platform|pixelRatio|SDKVersion|bind|toLocaleLowerCase|WebAssembly|WebGL|requirePlugin|require)\b/);
        const code = /not found|Cannot find module|is not defined.*require|module .*is not defined/i.test(msg) ? '模块缺失' :
          /maximum call stack|stack overflow/i.test(msg) ? '调用栈溢出' : key ? key[0] : '';
        const lines = String(err && err.stack || '').match(/\b(?:_virtual_cc-DSsdqisG|cc|game|application|engine-adapter|web-adapter|system\.bundle|first-screen|WAServiceMainContext|WAGame|VM\d+)\.js:\d{1,7}(?::\d{1,8})?/g) || [];
        failure = [code || type, code ? type : '', ...lines.slice(0,2)].filter(Boolean).join('\n');
      } catch (_) {}
      console.error('[M2A1 boot] failed', stage, part, Date.now() - started, failure);
      tip('失败');
      if (!hidden) detach();
    },
    done() {
      if (ended) return;
      ended = true;
      detach();
      console.info('[M2A1 boot] game.run', Date.now() - started);
    }
  };
}

function once(src, anchor, next) {
  assert.equal(src.split(anchor).length, 2, 'Unexpected template anchor ' + anchor);
  return src.replace(anchor, () => next);
}
function transform(files) {
  const review = 'globalThis.__NAIWA_REVIEW__ = true;\n';
  for (const [file, hash] of Object.entries(signatures)) {
    let source = files[file];
    if (file === 'game.js' && source.startsWith(review)) source = source.slice(review.length);
    assert.equal(sha(source), hash, 'Unrecognized Creator 3.8.8 template or already patched: ' + file);
  }
  let entry = files['game.js'];
  // Keep SystemJS registration order, while making both local cc dependencies
  // visible to the WeChat packager's static require analysis.
  entry = once(entry, "require('.' + urlNoSchema);",
    "if (urlNoSchema === '/cocos-js/cc.js') {\n" +
    "            d1Boot.part('读取入口'); require('./cocos-js/cc.js'); d1Boot.part('解析依赖');\n" +
    "        } else if (urlNoSchema === '/" + engine + "') {\n" +
    "            d1Boot.part('读取引擎'); require('./" + engine + "'); d1Boot.part('执行引擎');\n" +
    "        } else { require('.' + urlNoSchema); }");
  const markBefore = (anchor, name) => {
    entry = once(entry, anchor, "d1Boot.mark('" + name + "');\n    " + anchor);
  };
  markBefore("require('./web-adapter');", '平台适配');
  markBefore("firstScreen.start(", '首屏绘制');
  markBefore("return System.import('./application.js')", '应用导入');
  markBefore('return firstScreen.setProgress(0.2)', '首屏20%');
  markBefore('return firstScreen.setProgress(0.4)', '首屏40%');
  markBefore("return System.import('cc')", '引擎导入');
  markBefore('return firstScreen.setProgress(0.6)', '引擎已载入60%');
  markBefore("require('./engine-adapter');", '引擎适配');
  entry = once(entry, 'return firstScreen.end().then(() => application.start());',
    "d1Boot.mark('首屏退场');\n        return firstScreen.end().then(() => { d1Boot.mark('场景启动'); return application.start(); }).then(d1Boot.done);");
  entry = once(entry, 'console.error(err);', 'd1Boot.fail(err);');
  entry = once(entry, 'function __initApp () {',
    'const d1Boot = (' + bootWatch.toString() + ')();\n' +
    'function __initApp () { try { d1Init(); } catch (err) { d1Boot.fail(err); } }\nfunction d1Init () {');
  entry = once(entry, 'var sysInfo = wx.getSystemInfoSync();',
    "d1Boot.mark('启动调度');\ntry {\nvar sysInfo = wx.getSystemInfoSync();");
  entry += '\n} catch (err) { d1Boot.fail(err); }\n';
  const guarded = '(' + registerDirection.toString() + ')(';
  const out = {
    'game.js': entry,
    'web-adapter.js': once(once(files['web-adapter.js'], 'o=(console.log(r),r.system)', 'o=r.system'),
      'wx.onDeviceOrientationChange&&wx.onDeviceOrientationChange(', guarded),
    [engine]: patchBridge(once(files[engine], '&&wx.onDeviceOrientationChange(', '&&' + guarded), once)
  };
  for (const [file, source] of Object.entries(out)) new vm.Script(source, {filename:file});
  return out;
}

function patchDir(input) {
  assert(input && path.isAbsolute(input), 'Pass absolute path of the M2A WeChat build');
  const root = fs.realpathSync(path.join(__dirname,'..'));
  assert.equal(path.basename(root), 'naiwa-1.1.8');
  const pkg = JSON.parse(fs.readFileSync(path.join(root,'package.json'), 'utf8'));
  assert.equal(pkg.name, 'naiwa-1.1.8');
  assert.equal(pkg.creator.version, '3.8.8');
  const dir = fs.realpathSync(input);
  assert.equal(path.dirname(dir), path.join(root, 'build'), 'Only M2A build/<output> is allowed');
  const files = {};
  for (const file of Object.keys(signatures)) {
    const full = path.join(dir, file);
    assert.equal(fs.realpathSync(full), full);
    const stat = fs.lstatSync(full);
    assert(stat.isFile() && stat.nlink === 1, 'Not an independent regular file: ' + file);
    files[file] = fs.readFileSync(full,'utf8');
  }
  const out = transform(files);
  const changed = [];
  try {
    for (const [file, data] of Object.entries(out)) {
      changed.push(file);
      fs.writeFileSync(path.join(dir,file),data);
    }
  } catch (err) {
    for (const file of changed) fs.writeFileSync(path.join(dir,file),files[file]);
    throw err;
  }
  console.log(JSON.stringify({dir, files:changed.map(file=>({file,sha256:sha(out[file]),
    addedBytes:Buffer.byteLength(out[file])-Buffer.byteLength(files[file])}))},null,2));
}
if (require.main === module) patchDir(process.argv[2]);
module.exports = {transform, patchDir, signatures, engine};
