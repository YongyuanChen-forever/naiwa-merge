'use strict';

const validId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value);
// A native unit may reuse its handle. An uncertain terminal result cannot be
// correlated to a subsequent request, so quarantine that unit for this process.
const uncertainUnits = new Set();
const activeUnits = new Set();

function createRewardedVideo(options) {
  const o = Object.assign({},options || {}), api = o.api || {};
  const unit = o.adUnitId === undefined ? '' : o.adUnitId;
  if (typeof unit !== 'string' || (unit && !/^adunit-[A-Za-z0-9]+$/.test(unit))) throw Error('Invalid rewarded video unit');
  const timeoutMs = o.timeoutMs === undefined ? 180000 : o.timeoutMs;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw Error('Invalid video timeout');
  const timers = o.timers || { set:setTimeout, clear:clearTimeout };
  if (typeof timers.set !== 'function' || typeof timers.clear !== 'function') throw Error('Invalid timer adapter');
  let disposed=false, pending=null, requestSequence=0;
  const proofs=new WeakSet(), claimed=new WeakSet();
  function supported() {
    if (disposed || !unit || uncertainUnits.has(unit) || typeof api.createRewardedVideoAd !== 'function') return false;
    try { return typeof api.canIUse !== 'function' || api.canIUse('createRewardedVideoAd') !== false; } catch (_) { return false; }
  }
  function show(intent) {
    if (disposed) return Promise.resolve({status:'disposed'});
    if (uncertainUnits.has(unit)) return Promise.resolve({status:'quarantined'});
    if (!supported()) return Promise.resolve({status:'unsupported'});
    if (pending || activeUnits.has(unit)) return Promise.resolve({status:'busy'});
    if (!intent || !validId(intent.intentId) || !validId(intent.placement) || typeof intent.namespace!=='string' || !/^[a-z][a-z0-9._-]{2,63}$/.test(intent.namespace)) return Promise.resolve({status:'invalid-intent'});
    if (requestSequence===Number.MAX_SAFE_INTEGER) return Promise.resolve({status:'sequence-limit'});
    const captured={intentId:intent.intentId,placement:intent.placement,namespace:intent.namespace,requestId:++requestSequence};
    return new Promise(resolve=>{
      let ad=null, finished=false, timer=null, showAttempted=false, shown=false, earlyClose=null;
      function settle(status) {
        if (finished) return;
        finished=true;
        activeUnits.delete(unit);
        if (status==='unknown' || (showAttempted && (status==='failed' || status==='disposed'))) uncertainUnits.add(unit);
        if (timer!==null) { try { timers.clear(timer); } catch (_) {} }
        if (ad) {
          try { if (typeof ad.offClose==='function') ad.offClose(onClose); } catch (_) {}
          try { if (typeof ad.offError==='function') ad.offError(onError); } catch (_) {}
        }
        if (pending===request) pending=null;
        const receipt=Object.freeze(Object.assign({},captured));
        if (status==='completed') proofs.add(receipt);
        resolve({status,receipt:status==='completed'?receipt:undefined});
      }
      function onClose(result) {
        if (!showAttempted || finished) return;
        const status=result && result.isEnded===true?'completed':result && result.isEnded===false?'cancelled':'unknown';
        if (shown) settle(status);
        else if (earlyClose===null) earlyClose=status;
      }
      function onError() { settle('failed'); }
      const request={cancel:()=>settle('disposed')}; pending=request;activeUnits.add(unit);
      try {
        timer=timers.set(()=>settle('unknown'),timeoutMs);
        if (finished) return;
        ad=api.createRewardedVideoAd({adUnitId:unit});
        if (!ad || typeof ad.onClose!=='function' || typeof ad.onError!=='function' || typeof ad.show!=='function') { settle('unsupported'); return; }
        ad.onClose(onClose);if(finished)return;ad.onError(onError);if(finished)return;
        function requestShow() { if(finished)return;showAttempted=true;return ad.show(); }
        // Preload before the sole show attempt. A failed show has no safe native
        // correlation token for retrying the same handle.
        Promise.resolve().then(()=>{
          if(!finished && typeof ad.load==='function')return ad.load();
        }).then(requestShow).then(()=>{
          if(finished || !showAttempted)return;
          shown=true;
          if(earlyClose!==null)settle(earlyClose);
        }).catch(()=>settle('failed'));
      } catch (_) { settle('failed'); }
    });
  }
  function rewardKey(receipt) { return 'rewarded:'+receipt.placement+':'+receipt.intentId; }
  function claim(store, receipt, expectedRevision, reducer) {
    if (disposed) return {status:'disposed'};
    if (!receipt || !proofs.has(receipt) || claimed.has(receipt)) return {status:'invalid-proof'};
    if (!store || store.namespace!==receipt.namespace || typeof store.transact!=='function' || typeof reducer!=='function') return {status:'invalid-target'};
    const result=store.transact(expectedRevision,data=>reducer(data,receipt),{onceKey:rewardKey(receipt)});
    if (result.status==='committed' || result.status==='save-failed' || result.status==='conflict' || result.status==='duplicate') claimed.add(receipt);
    return result;
  }
  return { isSupported:supported, show, claim,
    // Check this before showing an already rewarded intent after a restart.
    rewardKey,
    dispose() { if(disposed)return;disposed=true;if(pending)pending.cancel(); }
  };
}
module.exports = { createRewardedVideo };
