'use strict';

const own = (o, key) => Object.prototype.hasOwnProperty.call(o, key);
const safeName = value => typeof value === 'string' && /^[a-z][a-z0-9._-]{2,63}$/.test(value);

function cloneJson(value) {
  const seen = new Set();
  function check(item) {
    if (item === null || typeof item === 'string' || typeof item === 'boolean') return;
    if (typeof item === 'number' && Number.isFinite(item)) return;
    if (!item || typeof item !== 'object' || seen.has(item)) throw Error('Snapshot must be finite JSON data');
    seen.add(item);
    if (Array.isArray(item)) {
      if (Object.keys(item).length !== item.length) throw Error('Sparse or decorated array');
      for (let i = 0; i < item.length; i++) check(item[i]);
    } else {
      const proto = Object.getPrototypeOf(item);
      if (proto !== Object.prototype && proto !== null) throw Error('Snapshot requires plain records');
      Object.keys(item).forEach(key => {
        if (['__proto__', 'constructor', 'prototype'].indexOf(key) >= 0) throw Error('Unsafe snapshot key');
        check(item[key]);
      });
    }
    seen.delete(item);
  }
  check(value);
  return JSON.parse(JSON.stringify(value));
}

function createSaveStore(options) {
  const o = options || {};
  if (!safeName(o.namespace) || !Number.isSafeInteger(o.schemaVersion) || o.schemaVersion < 1 ||
      !o.storage || typeof o.storage.read !== 'function' || typeof o.storage.write !== 'function' ||
      typeof o.initial !== 'function' || typeof o.validate !== 'function') throw Error('Invalid save store configuration');
  const namespace = o.namespace, key = namespace + ':save', schemaVersion = o.schemaVersion;
  const maxAppliedKeys = o.maxAppliedKeys === undefined ? 2048 : o.maxAppliedKeys;
  if (!Number.isSafeInteger(maxAppliedKeys) || maxAppliedKeys < 1 || maxAppliedKeys > 100000) throw Error('Invalid receipt capacity');
  const migrations = Object.assign({}, o.migrations || {});
  let snapshot = null, baselineRaw = null, pendingText = null, issue = null, transacting = false, uncertainWrite = false;
  function rawValue(value) {
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'string') throw Error('Storage must contain a JSON string');
    return value;
  }
  function validated(data) { return cloneJson(o.validate(cloneJson(data))); }
  function getSnapshot() { return snapshot === null ? null : cloneJson(snapshot); }
  function output(status, result) { return { status, snapshot: getSnapshot(), result: result || null, issue: issue && Object.assign({}, issue) }; }
  function fail(code, error) { issue = { code, message: error instanceof Error ? error.message : String(error || code) }; return output(code); }
  function persist() {
    try {
      const current = rawValue(o.storage.read(key));
      // A throwing/ambiguous adapter may already have persisted this exact snapshot.
      if (uncertainWrite && current === pendingText) { baselineRaw=pendingText;pendingText=null;issue=null;uncertainWrite=false;return output('committed'); }
      if (current !== baselineRaw) return fail('conflict', 'Stored snapshot changed; do not overwrite another writer');
      uncertainWrite = true;
      if (o.storage.write(key, pendingText) !== true) return fail('save-failed', 'Storage did not acknowledge the write');
      baselineRaw = pendingText; pendingText = null; issue = null; uncertainWrite=false;
      return output('committed');
    } catch (error) { return fail('save-failed', error); }
  }
  function envelope(data, revision, appliedKeys) {
    return { formatVersion: 1, namespace, schemaVersion, revision, appliedKeys, data: validated(data) };
  }
  function load() {
    if (transacting || pendingText !== null) return output('blocked');
    snapshot = null; issue = null; uncertainWrite=false;
    let raw;
    try { raw = rawValue(o.storage.read(key)); } catch (error) { return fail('read-failed', error); }
    baselineRaw = raw;
    try {
      if (raw === null) { snapshot = envelope(o.initial(), 0, []); return output('new'); }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.formatVersion !== 1 ||
          !Number.isSafeInteger(parsed.schemaVersion) || parsed.schemaVersion < 1 ||
          !Number.isSafeInteger(parsed.revision) || parsed.revision < 0 ||
          !Array.isArray(parsed.appliedKeys) || parsed.appliedKeys.length > maxAppliedKeys ||
          new Set(parsed.appliedKeys).size !== parsed.appliedKeys.length ||
          parsed.appliedKeys.some(k => typeof k !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9:._-]{0,191}$/.test(k)) || !own(parsed, 'data')) return fail('invalid-save', 'Invalid save envelope');
      if (parsed.namespace !== namespace) return fail('namespace-mismatch', 'This save belongs to a different game');
      if (parsed.schemaVersion > schemaVersion) return fail('future-schema', 'Newer save schema requires a compatible application');
      let data = cloneJson(parsed.data), version = parsed.schemaVersion;
      while (version < schemaVersion) {
        if (!own(migrations, version) || typeof migrations[version] !== 'function') return fail('migration-required', 'Missing migration from schema ' + version);
        data = cloneJson(migrations[version](data)); version++;
      }
      if (parsed.schemaVersion === schemaVersion) { snapshot = envelope(data, parsed.revision, parsed.appliedKeys.slice()); return output('loaded'); }
      if (parsed.revision === Number.MAX_SAFE_INTEGER) return fail('revision-limit', 'Save revision exhausted');
      snapshot = envelope(data, parsed.revision + 1, parsed.appliedKeys.slice());
      pendingText = JSON.stringify(snapshot);
      const result = persist();
      if (result.status === 'committed') result.status = 'migrated';
      return result;
    } catch (error) { snapshot = null; return fail('invalid-save', error); }
  }
  function transact(expectedRevision, reducer, transactionOptions) {
    if (!snapshot || issue || pendingText !== null || transacting) return output('blocked');
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision !== snapshot.revision) return output('stale-intent');
    if (snapshot.revision === Number.MAX_SAFE_INTEGER) return output('revision-limit');
    const onceKey = transactionOptions && transactionOptions.onceKey;
    if (onceKey !== undefined) {
      if (typeof onceKey !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9:._-]{0,191}$/.test(onceKey)) return output('invalid-intent');
      if (snapshot.appliedKeys.indexOf(onceKey) >= 0) return output('duplicate');
      if (snapshot.appliedKeys.length >= maxAppliedKeys) return output('ledger-full');
    }
    if (typeof reducer !== 'function') return output('invalid-transaction');
    let result, candidate;
    transacting = true;
    try {
      result = reducer(cloneJson(snapshot.data));
      if (!result || typeof result !== 'object' || typeof result.then === 'function' || typeof result.changed !== 'boolean') throw Error('Reducer must synchronously return {state,changed,status}');
      if (!result.changed) return output('unchanged', { status: String(result.status || 'unchanged'), changed: false });
      const keys = snapshot.appliedKeys.slice(); if (onceKey !== undefined) keys.push(onceKey);
      candidate = envelope(result.state, snapshot.revision + 1, keys);
    } catch (error) { return { status: 'invalid-transaction', snapshot: getSnapshot(), result: null, issue: { code: 'invalid-transaction', message: String(error && error.message || error) } }; }
    finally { transacting = false; }
    snapshot = candidate; pendingText = JSON.stringify(candidate); uncertainWrite=false;
    const saved = persist(); saved.result = { status: String(result.status || 'changed'), changed: true };
    return saved;
  }
  return { namespace, key, load, transact, getSnapshot,
    getIssue() { return issue && Object.assign({}, issue); },
    hasApplied(onceKey) { return Boolean(snapshot && snapshot.appliedKeys.indexOf(onceKey) >= 0); },
    retry() { if (transacting) return output('blocked'); return pendingText !== null ? persist() : load(); },
    // Host must offer an explicit user choice before discarding an unsaved result.
    discardPendingAndReload() { if (transacting) return output('blocked'); pendingText = null; uncertainWrite=false; return load(); }
  };
}

function createWechatStorage(api) {
  if (!api || typeof api.getStorageSync !== 'function' || typeof api.setStorageSync !== 'function') throw Error('WeChat storage capability unavailable');
  return { read(key) { return api.getStorageSync(key); }, write(key, text) { api.setStorageSync(key, text); return true; } };
}

module.exports = { createSaveStore, createWechatStorage };
