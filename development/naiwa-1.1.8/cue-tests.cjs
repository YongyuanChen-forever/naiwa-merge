'use strict';
require('./cue-test-loader.cjs');
// Node 24. Drive the same shot, forecast and fixed-step simulation as CueGame.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {CueCore,RACKS,R,X,Y,cueShot,predict}=require('./CueCore.ts');
const routes=require('./cue-routes.json');
const zero={x:0,y:0},point=([x,y])=>({x,y});
const summary=({pots,banks,scratch,hit})=>({pots,banks,scratch,hit});

function validBalls(s){
    for(const b of s.balls){
        assert.ok([b.x,b.y,b.vx,b.vy].every(Number.isFinite));
        if(!s.moving||b.potted)assert.ok(b.vx===0&&b.vy===0);
        if(b.potted)continue;
        assert.ok(Math.abs(b.x)<=X-R+1e-6&&Math.abs(b.y)<=Y-R+1e-6);
        for(const q of s.balls)if(!q.potted&&q.id>b.id)assert.ok(Math.hypot(q.x-b.x,q.y-b.y)>=2*R-1e-6);
    }
}

function hit(s,from,to,dt=1/60){
    const old=structuredClone(s.balls),n=s.shots;
    const shot=cueShot(from,to,s.guides);
    assert.ok(shot);
    const f=predict(s.balls,shot);
    assert.deepEqual(s.balls,old);
    assert.equal(s.strike(from,to),true);
    assert.equal(s.moving,true);
    assert.equal(s.strike(from,to),false);
    for(let tick=0;s.moving;tick++){
        assert.ok(tick*dt<5,'should come to rest');
        s.update(dt);
        validBalls(s);
    }
    assert.equal(s.shots,n+1);
    assert.deepEqual(s.last,summary(f));
    return f;
}

test('Tiny drags, returning to start and invalid coordinates cost no shot',()=>{
    const s=new CueCore();
    for(const dest of [zero,{x:0,y:11},{x:NaN,y:5},{x:Infinity,y:0}])assert.equal(s.strike(zero,dest),false);
    assert.equal(s.shots,0);
    assert.equal(s.moving,false);
    assert.equal(cueShot(zero,{x:110,y:0}).power,1);
    assert.ok(cueShot(zero,{x:60,y:0}).power<1);
    assert.equal(cueShot(zero,{x:390,y:0}).power,1);
});

test('A table-relative gesture works far from the frog and does not require a tap on the cue ball',()=>{
    const a=new CueCore(),b=new CueCore();
    hit(a,{x:-44,y:-126},{x:12,y:-24});
    hit(b,{x:-112,y:50},{x:-56,y:152});
    assert.equal(a.status,'won');
    assert.deepEqual(a.balls,b.balls);
});

test('A scratch respots the cue for the next shot without losing a partner',()=>{
    const s=new CueCore(),initial=structuredClone(s.balls);
    hit(s,zero,{x:-59,y:68});
    assert.equal(s.last.scratch,true);
    assert.deepEqual(s.balls,initial);
    assert.equal(s.score,0);
    hit(s,zero,{x:55,y:101});
    assert.equal(s.status,'won');

    // Cutting the other way in round two leaves a finish where the frog
    // follows the final partner into a pocket. This is a valid hint and win.
    const other=new CueCore(2);
    hit(other,zero,{x:-86,y:79});
    const guide=other.guides[0];
    assert.ok(guide);
    const finish=hit(other,zero,{x:guide.dx*115,y:guide.dy*115});
    assert.equal(finish.scratch,true);
    assert.equal(other.status,'won');
    assert.equal(other.count,2);
});

test('A direct pot does not clear the bank challenge, even when the white later hits a rail',()=>{
    const s=new CueCore(3),initial=structuredClone(s.balls);
    const f=hit(s,zero,{x:-27,y:111});
    assert.equal(f.pots,1);assert.equal(f.banks,0);
    assert.equal(s.status,'play');assert.deepEqual(s.balls,initial);
    assert.equal(s.score,0);
    const bank=hit(s,zero,{x:82,y:82});
    assert.equal(bank.paths[0][1].x,X-R);
    assert.equal(bank.banks,1);assert.equal(s.status,'won');
});

test('A weak split cannot keep a single pot, another stroke can pocket both',()=>{
    const s=new CueCore(4),initial=structuredClone(s.balls);
    const f=hit(s,zero,{x:0,y:62});
    assert.equal(f.pots,1);assert.equal(s.score,0);
    assert.equal(s.status,'play');assert.deepEqual(s.balls,initial);
    const both=hit(s,zero,{x:0,y:116});
    assert.equal(both.pots,2);assert.equal(s.status,'won');
    assert.equal(both.holes.length,2);assert.notDeepEqual(both.holes[0],both.holes[1]);
});

for(const {level,shots} of routes){
    test(RACKS[level-1].name+' clears at 20, 30, 60 and 120 Hz',()=>{
        let reference;
        for(const hz of [20,30,60,120]){
            const s=new CueCore(level);
            assert.ok(s.guides.length);
            validBalls(s);
            for(const [a,b] of shots){
                assert.equal(s.status,'play');
                hit(s,point(a),point(b),1/hz);
            }
            assert.equal(s.status,'won');
            assert.equal(s.count,RACKS[level-1].colors.length);
            assert.equal(s.shots,RACKS[level-1].par);
            assert.equal(s.score,[100,250,150,300,500][level-1]);
            assert.equal(s.strike(zero,{x:0,y:110}),false);
            if(reference)assert.deepEqual(s.balls,reference);
            reference=s.balls;
        }
    });
}

test('Forecast matches over 1000 actual mixed shots and no active ball overlaps or leaves the felt',()=>{
    let seed=653,total=0;
    function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
    for(let i=0;i<70;i++){
        const s=new CueCore(i%RACKS.length+1);
        for(let j=0;j<18&&s.status==='play';j++){
            const angle=rand()*Math.PI*2,d=12+rand()*120;
            hit(s,zero,{x:d*Math.cos(angle),y:d*Math.sin(angle)},1/40);
            total++;
            if(s.status==='play')assert.equal(s.balls[0].potted,false);
        }
    }
    assert.ok(total>1000);
});

test('Practice preview and strike agree with offset tip, clamped sides and draw',()=>{
    for(const spin of [{side:0,top:-1},{side:.8,top:.5},{side:4,top:2}]){
        const s=new CueCore(1);
        const shot={...cueShot(zero,point([56,102]),s.guides),spin};
        const q=predict(s.balls,shot);
        assert(s.fire(shot));
        for(let i=0;i<360&&s.moving;i++)s.update(1/60);
        assert.deepEqual(s.last,summary(q)); assert(!s.moving);
        if(!s.last.scratch){const last=q.paths[0].at(-1);assert(Math.hypot(last.x-s.balls[0].x,last.y-s.balls[0].y)<.51);}
    }
});
