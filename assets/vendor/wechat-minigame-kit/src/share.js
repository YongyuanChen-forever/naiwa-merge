'use strict';

const SHARE_PROTOCOL_VERSION = 1;
const NAMESPACE_KEY = 'mgk_ns', VERSION_KEY = 'mgk_v';
const MAX_QUERY_LENGTH = 4096, MAX_FIELDS = 32;
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function validateNamespace(namespace) {
  if (typeof namespace !== 'string' || !/^[A-Za-z][A-Za-z0-9._-]{0,63}$/.test(namespace)) {
    throw new TypeError('namespace must be 1-64 safe ASCII characters, starting with a letter');
  }
}
function record(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
function validValue(value) {
  return typeof value === 'string' && value.length <= 1024 && !/[\u0000-\u001f\u007f]/.test(value);
}
function validDataKey(key) {
  return /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key) && !/^mgk_/i.test(key) &&
    key !== '__proto__' && key !== 'prototype' && key !== 'constructor';
}
function encodeShareQuery(namespace, data) {
  validateNamespace(namespace);
  const fields = data === undefined ? {} : data;
  if (!record(fields)) throw new TypeError('Share query data must be a plain object');
  const keys = Object.keys(fields).sort();
  if (keys.length > MAX_FIELDS) throw new TypeError('Too many share query fields');
  const pairs = [NAMESPACE_KEY + '=' + encodeURIComponent(namespace), VERSION_KEY + '=' + SHARE_PROTOCOL_VERSION];
  keys.forEach(key => {
    if (!validDataKey(key) || !validValue(fields[key])) throw new TypeError('Invalid share query field: ' + key);
    pairs.push(encodeURIComponent(key) + '=' + encodeURIComponent(fields[key]));
  });
  const query = pairs.join('&');
  if (query.length > MAX_QUERY_LENGTH) throw new TypeError('Share query is too long');
  return query;
}

// This validates routing data only. It proves no sender, delivery, or entitlement.
function decodeShareQuery(namespace, query) {
  validateNamespace(namespace);
  try {
    let fields;
    if (typeof query === 'string') {
      if (!query || query.length > MAX_QUERY_LENGTH) return null;
      fields = Object.create(null);
      const parts = query.split('&');
      if (parts.length > MAX_FIELDS + 2) return null;
      for (const part of parts) {
        const separator = part.indexOf('=');
        if (separator < 1 || part.indexOf('=', separator + 1) !== -1) return null;
        const rawKey = part.slice(0, separator), rawValue = part.slice(separator + 1);
        if (!/^(?:[A-Za-z0-9_.!~*'()-]|%[0-9A-Fa-f]{2})+$/.test(rawKey) ||
            !/^(?:[A-Za-z0-9_.!~*'()-]|%[0-9A-Fa-f]{2})*$/.test(rawValue)) return null;
        const key = decodeURIComponent(rawKey), value = decodeURIComponent(rawValue);
        if (hasOwn(fields, key)) return null;
        fields[key] = value;
      }
    } else {
      if (!record(query)) return null;
      fields = query;
    }
    const keys = Object.keys(fields);
    if (keys.length < 2 || keys.length > MAX_FIELDS + 2 ||
        !hasOwn(fields, NAMESPACE_KEY) || !hasOwn(fields, VERSION_KEY) ||
        fields[NAMESPACE_KEY] !== namespace || fields[VERSION_KEY] !== String(SHARE_PROTOCOL_VERSION)) return null;
    const data = {};
    for (const key of keys) {
      if (key === NAMESPACE_KEY || key === VERSION_KEY) continue;
      if (!validDataKey(key) || !validValue(fields[key])) return null;
      // Reject invalid surrogate pairs in platform-decoded launch objects too.
      encodeURIComponent(fields[key]);
      data[key] = fields[key];
    }
    if (encodeShareQuery(namespace, data).length > MAX_QUERY_LENGTH) return null;
    return { namespace, protocolVersion: SHARE_PROTOCOL_VERSION, data };
  } catch (_) { return null; }
}

function createWechatShare(options) {
  if (!options || !options.api || typeof options.api !== 'object' || Array.isArray(options.api) || typeof options.buildPayload !== 'function') {
    throw new TypeError('api and buildPayload are required');
  }
  validateNamespace(options.namespace);
  const api = options.api, namespace = options.namespace;
  let disposed = false, menuReady = false, menuTries = 0, inFlight = 0, requestTime = 0, serial = 0;
  const listening = new Set(), tries = Object.create(null);
  let buildPayload = options.buildPayload, getContext = options.getContext;
  const cleanups = [];
  function supported(name) {
    if (disposed || typeof api[name] !== 'function') return false;
    try { return typeof api.canIUse !== 'function' || api.canIUse(name) !== false; }
    catch (_) { return false; }
  }
  function capabilities() {
    return { friend: supported('shareAppMessage') || supported('onShareAppMessage'),
      timeline: supported('onShareTimeline'), favorites: supported('onAddToFavorites') };
  }
  function payload(channel, fromMenu = false) {
    const context = !fromMenu && typeof getContext === 'function' ? getContext() : undefined;
    if (disposed) throw new Error('Share manager is disposed');
    const source = buildPayload(context, channel);
    if (disposed) throw new Error('Share manager is disposed');
    if (!record(source) || typeof source.title !== 'string' || !source.title.trim() ||
        source.title.length > 128 || /[\u0000-\u001f\u007f]/.test(source.title)) throw new TypeError('Invalid share title');
    const output = { title: source.title, query: encodeShareQuery(namespace, source.query) };
    for (const key of ['imageUrl', 'imageUrlId']) {
      if (source[key] !== undefined) {
        if (typeof source[key] !== 'string' || !source[key].trim() || source[key].length > 2048 ||
            /[\u0000-\u001f\u007f]/.test(source[key])) throw new TypeError('Invalid ' + key);
        output[key] = source[key];
      }
    }
    return output;
  }
  function listen(on, off, channel) {
    if (listening.has(on) || !supported(on) || tries[on] >= 2) return;
    tries[on] = (tries[on] || 0) + 1;
    const callback = () => {
      if (disposed) return {};
      try { return payload(channel, true); } catch (_) { return {}; }
    };
    try {
      api[on](callback);
      const cleanup = () => { if (typeof api[off] === 'function') api[off](callback); };
      if (disposed) cleanup();
      else {
        listening.add(on);
        cleanups.push(cleanup);
      }
    } catch (_) { /* One foreground retry is allowed for a failed hook only. */ }
  }
  function showMenu(primary) {
    const ticket = inFlight = ++serial;
    requestTime = Date.now();
    const success = () => {
      if (disposed || inFlight !== ticket) return;
      inFlight = 0;
      menuReady = true;
    };
    const fail = () => {
      if (disposed || inFlight !== ticket) return;
      inFlight = 0;
      if (primary) showMenu(false);
    };
    // menus is an Android beta. Without it the default is friend forwarding.
    // A failed first request retries with the smallest option set on every OS.
    const options = primary ? { withShareTicket: false } : {};
    if (primary && listening.has('onShareTimeline')) options.menus = ['shareAppMessage', 'shareTimeline'];
    try { api.showShareMenu({ ...options, success, fail }); }
    catch (_) { fail(); }
  }
  function register() {
    if (disposed) return capabilities();
    listen('onShareAppMessage', 'offShareAppMessage', 'friend');
    listen('onShareTimeline', 'offShareTimeline', 'timeline');
    listen('onAddToFavorites', 'offAddToFavorites', 'favorites');
    // Never poll. A missing callback can only be retried on a later register().
    if (!menuReady && menuTries < 2 && (!inFlight || Date.now() - requestTime >= 5000) &&
        supported('showShareMenu')) {
      menuTries++;
      showMenu(true);
    }
    return capabilities();
  }
  return {
    register,
    capabilities,
    shareToFriend() {
      if (disposed) return { status: 'disposed' };
      if (!supported('shareAppMessage')) return { status: 'unsupported' };
      try { api.shareAppMessage(payload('friend')); return { status: 'requested' }; }
      catch (_) { return { status: disposed ? 'disposed' : 'failed' }; }
    },
    getLaunchInvite() {
      if (!supported('getLaunchOptionsSync')) return null;
      try {
        const launch = api.getLaunchOptionsSync();
        return record(launch) ? decodeShareQuery(namespace, launch.query) : null;
      } catch (_) { return null; }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      buildPayload = null;
      getContext = null;
      cleanups.splice(0).forEach(cleanup => { try { cleanup(); } catch (_) {} });
    }
  };
}

module.exports = { SHARE_PROTOCOL_VERSION, encodeShareQuery, decodeShareQuery, createWechatShare };
