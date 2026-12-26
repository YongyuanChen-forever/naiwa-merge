'use strict';

// Embedded in the hash-checked Creator 3.8.8 WeChat module. Cocos's local
// adapter is the only object modified. Do not enumerate or replace global wx.
function bindMini(api, target) {
  function method(key) {
    try {
      const fn = api[key];
      if (typeof fn === 'function') return Function.prototype.bind.call(fn, api);
    } catch (_) { /* Some optional debug-bridge getters throw on access. */ }
  }
  const required = ['getSystemInfoSync', 'onHide', 'onShow',
    'onTouchStart', 'onTouchMove', 'onTouchEnd', 'onTouchCancel'];
  for (const key of required) {
    const fn = method(key);
    if (!fn) throw new TypeError('Missing wx.' + key);
    target[key] = fn;
  }
  for (const key of ['getSystemSetting', 'getAppAuthorizeSetting', 'getDeviceInfo',
    'getWindowInfo', 'getAppBaseInfo', 'onAccelerometerChange', 'offAccelerometerChange',
    'startAccelerometer', 'stopAccelerometer', 'createInnerAudioContext', 'onWindowResize',
    'getBatteryInfoSync', 'triggerGC', 'exitMiniProgram', 'setPreferredFramesPerSecond',
    'getOpenDataContext']) {
    const fn = method(key);
    if (fn) target[key] = fn;
  }
  target.wx = {};
  for (const key of ['onKeyDown','onKeyUp','onMouseDown','onMouseMove','onMouseUp','onWheel']) {
    const fn = method(key);
    if (fn) target.wx[key] = fn;
  }

  const legacy = target.getSystemInfoSync;
  const app = target.getAppBaseInfo;
  function read(fn) {
    try { return fn && fn(); } catch (_) { return undefined; }
  }
  function string(value) { return typeof value === 'string' && value.length > 0; }
  target.getSystemInfoSync = function () {
    const info = legacy();
    if (info && string(info.language)) return info;
    const lang = read(app);
    if (!info || !lang || !string(lang.language)) throw new TypeError('Missing wx.language');
    return Object.assign({}, info, { language:lang.language });
  };
  // Retain Creator's native fallbacks for absent methods. If a newer API is
  // present but broken, use the same device's older reader, never guessed values.
  function protect(key, valid) {
    const fn = target[key];
    if (!fn) return;
    target[key] = function () {
      const info = read(fn);
      if (info && valid(info)) return info;
      const fallback = target.getSystemInfoSync();
      if (!fallback || !valid(fallback)) throw new TypeError('Missing wx.' + key);
      return fallback;
    };
  }
  protect('getAppBaseInfo', info => string(info.SDKVersion));
  protect('getDeviceInfo', info => string(info.platform));
  protect('getWindowInfo', info => info.pixelRatio > 0 && info.windowWidth > 0 && info.windowHeight > 0);
  const resize = target.onWindowResize;
  if (resize) target.onWindowResize = function (callback) {
    try { return resize(callback); } catch (_) {
      console.warn('[M2A1 boot] resize registration unavailable');
    }
  };
}

function patchBridge(source, once) {
  const start = 'so=oo,ao=wx,';
  const stop = ',void 0===oo.getSystemSetting';
  const block = source.split(start)[1].split(stop)[0];
  if (!block.startsWith('Object.keys(ao).forEach(') || !block.endsWith('Za.bind(wx)')) {
    throw Error('Unexpected cc WeChat adapter');
  }
  return once(source, start + block + stop, start + '(' + bindMini.toString() + ')(ao,so)' + stop);
}

module.exports = { patchBridge, bindMini };
