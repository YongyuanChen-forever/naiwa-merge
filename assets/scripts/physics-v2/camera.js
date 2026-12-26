'use strict';
// The camera observes the one live physics world. It never spawns actors or changes the round.
const edge=169/3; // Equal thirds of the 338-unit arena. The two boundaries belong to the centre.
function attachCamera(app, notify = () => {}, initial = {}) {
  const m = app.simulation;
  const hooks = m.hooks;
  const original = hooks.onMerge;
  const state = { frog:false, left:false, right:false, dog:false, secret:false,
    night:false, order:0, cups:0, pose:false, fireworks:false, ...initial };
  if(!state.frog) state.night=false;
  let round, afterDrop, beanFromId, lastOrdinal, clock, pendingLaugh, dirty, disposed=false;
  const since = new Map();
  let frame=0, pausedTime=0;
  const eligible=()=>!m.injectedRound && !m.ended && !app.settlement && app.round.phase==='playing';
  const paused=()=>app.suspended || m.suspended || app.openDialog;
  function beginShot(drop) {
    clock=m.now;
    pausedTime=0;
    pendingLaugh=false;
    since.clear();
    afterDrop=drop;
    beanFromId=m.nextId;
  }
  function rebase() {
    if(round===app.round.id) return;
    round=app.round.id;
    lastOrdinal=0;
    beginShot(0);
  }
  rebase();
  // Late attachment to a restored board must not claim pre-existing events, bodies or chains.
  lastOrdinal=m.consumedMergeCount;
  afterDrop=m.snapshot.drops;
  function choose(night,order) {
    if(disposed || typeof night!=='boolean' || (night&&!state.frog) || (order!==0 && order!==1)) return false;
    rebase();
    if(state.night!==night || state.order!==order) {
      beginShot(m.snapshot.drops);
      state.night=night;
      state.order=order;
    }
    dirty=false;
    notify({...state});
    return true;
  }
  function mark(key) {
    if(!state[key]) { state[key]=true; dirty=true; }
  }
  function onMerge(e) {
    if(disposed) return;
    rebase();
    const before=app.round.laughs;
    const valid=eligible() && !paused();
    original.call(hooks,e);
    if(disposed || round!==app.round.id || !Number.isSafeInteger(e.ordinal) || e.ordinal<=lastOrdinal
        || e.ordinal!==m.consumedMergeCount) return;
    lastOrdinal=e.ordinal;
    if(!valid) return;
    if (e.resultRank===null && app.round.laughs===before+1) {
      if(state.night) {
        if(state.cups===7 || state.pose) mark('fireworks');
        return;
      }
      // A bonus for a later laugh, never the opening shot itself.
      pendingLaugh=state.frog;
      if(!state.frog) {
        mark('frog');
        // Don't turn the chain that opened the camera into a photo by accident.
        afterDrop=m.snapshot.drops;
      }
    } else if(state.night) {
      if(state.order!==0 || state.cups===7 || m.snapshot.drops<=afterDrop) return;
      if(state.cups===3) {
        if(e.resultRank===3 && Math.abs(e.x)<=edge) { state.cups=7; dirty=true; }
      } else if(e.resultRank===2) {
        const side=e.x< -edge?1:e.x>edge?2:0;
        if(side && !(state.cups & side)) {
          state.cups|=side;
          dirty=true;
          if(state.cups===3) afterDrop=m.snapshot.drops;
        }
      }
    } else if(state.frog && (!state.left||!state.right) && m.snapshot.drops>afterDrop) {
      if(e.resultRank===3 && e.x<0) mark('left');
      if(e.resultRank===4 && e.x>=0) mark('right');
      if(state.left && state.right) beanFromId=m.nextId;
    }
  }
  hooks.onMerge=onMerge;
  function tick() {
    if (disposed) return;
    rebase();
    if(pendingLaugh && !state.night && !m.injectedRound) {
      // Observe after the batch. An Lv7 that was just consumed cannot photobomb this frame.
      for(const f of m.fruits.values()) {
        if(f.entered && f.rank===7) { mark('secret'); break; }
      }
    }
    pendingLaugh=false;
    const posing=state.night ? state.order===1 && !state.pose : state.left && state.right && !state.dog;
    if(!eligible()) since.clear();
    else if(paused()) pausedTime+=Math.max(0,m.now-clock);
    else if(posing && m.now>clock) {
      // A valid triple exists iff each lane has a continuous, sufficiently long occupant
      // and a qualified bean on either side is new. No Cartesian product.
      ++frame;
      let lanes=0, newBean=false;
      const centre=state.night ? 4 : 5, duration=state.night ? 0.6 : 0.35, time=m.now-pausedTime;
      for(const f of m.fruits.values()) {
        if(!f.entered || (f.rank!==1 && f.rank!==centre) || Math.abs(f.body.linearVelocity.y)>1.4) continue;
        const x=f.node.position.x;
        const lane=f.rank===centre ? (Math.abs(x)<=edge?2:0) : x< -edge?1:x>edge?4:0;
        if(!lane) continue;
        let hold=since.get(f.id);
        if(!hold) {
          hold={lane,at:time,frame};
          since.set(f.id,hold);
        } else if(hold.lane!==lane) {
          hold.lane=lane;
          hold.at=time;
        }
        hold.frame=frame;
        if(time-hold.at>=duration) {
          lanes |= lane;
          if(f.rank===1 && f.id>=beanFromId) newBean=true;
        }
      }
      for(const id of since.keys()) if(since.get(id).frame!==frame) since.delete(id);
      if(lanes===7 && newBean) { mark(state.night?'pose':'dog'); since.clear(); }
    }
    clock=m.now;
    if(dirty) { dirty=false; notify({...state}); }
  }
  return {state,choose,tick,dispose(){
    disposed=true;
    if(hooks.onMerge===onMerge) hooks.onMerge=original;
    since.clear();
  }};
}
if (typeof module!=='undefined') module.exports=attachCamera;
