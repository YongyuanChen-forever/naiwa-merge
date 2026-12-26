'use strict';
// Node 24. These are the same touch vectors and physics as the playable build.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {COURSES,SlingCore,ORIGIN,pull,forecast}=require('./SlingCore.ts');
const routes=require('./sling-routes.json');
const point=([x,y])=>({x,y});
const grip=(dx,dy)=>({x:ORIGIN.x+dx,y:ORIGIN.y+dy});

function fire(game,from,to,hz=60){
    const old=structuredClone(game.pieces),shots=game.shots,count=game.count;
    const aim=pull(from,to);
    assert.ok(aim&&aim.power>0&&aim.power<=1);
    const f=forecast(game.pieces,aim);
    assert.deepEqual(game.pieces,old);
    assert.equal(game.strike(from,to),true);
    assert.equal(game.moving,true);
    assert.equal(game.strike(from,to),false);
    assert.equal(game.hint(),null);
    assert.equal(game.frog.x,ORIGIN.x);
    game.update(NaN);game.update(-1);game.update(Infinity);
    assert.equal(game.frog.y,ORIGIN.y);
    for(let i=0;game.moving;i++){
        assert.ok(i/hz<3.1);
        game.update(1/hz);
        if(game.frog)for(const b of [game.frog,...game.wind]){
            assert.ok([b.x,b.y,b.vx,b.vy].every(Number.isFinite));
        }
        assert.equal(game.count,game.pieces.filter(p=>p.gone&&p.kind==='star').length);
    }
    assert.equal(game.shots,shots+1);
    assert.equal(game.count-count,f.stars);
    assert.deepEqual(game.last,f.hits);
    assert.equal(game.status,game.count===game.goal?'won':game.remaining?'play':'lost');
    return f;
}

test('Upward, short, cancelled and malformed drags spend no launch',()=>{
    const game=new SlingCore();
    for(const p of [ORIGIN,grip(0,77),grip(0,-15),grip(80,0),grip(Infinity,-100),grip(0,NaN)]){
        assert.equal(game.strike(ORIGIN,p),false);
    }
    assert.equal(game.shots,0);
    assert.equal(game.status,'play');
    assert.equal(game.moving,false);
    assert.equal(pull(ORIGIN,grip(0,-180)).power,1);
    assert.ok(pull(ORIGIN,grip(0,-49)).power<.5);
    assert.ok(pull(ORIGIN,grip(72,-80)).vx<0);
    assert.equal(new SlingCore(0).level,1);
    assert.equal(new SlingCore(0.5).level,1);
    assert.equal(new SlingCore(COURSES.length+1).level,1);
});

test('A short pull comes back down under gravity. Last miss locks the board until replay',()=>{
    const s=new SlingCore(1);
    for(let i=0;i<s.course.shots;i++){
        const f=fire(s,ORIGIN,grip(0,-48));
        assert.equal(f.stars,0);
        assert.ok(f.path.some(p=>p.y>ORIGIN.y+60));
        assert.ok(f.path.at(-1).y<ORIGIN.y);
    }
    assert.equal(s.status,'lost');assert.equal(s.remaining,0);
    assert.equal(s.strike(ORIGIN,grip(0,-112)),false);
    assert.equal(s.hint(),null);
    const retry=new SlingCore(s.level);
    const f=fire(retry,{x:54,y:135},{x:54,y:23});
    assert.equal(f.stars,2);assert.equal(retry.status,'won');
});

test('Identical pulls slow on the first wafer, then reach the higher star',()=>{
    const s=new SlingCore(3);
    const a=fire(s,ORIGIN,grip(0,-112)),b=fire(s,ORIGIN,grip(0,-112));
    assert.deepEqual(a.hits.map(e=>e.kind),['wafer','star']);
    assert.deepEqual(b.hits.map(e=>e.kind),['star']);
    assert.ok(Math.max(...a.path.map(p=>p.y))<Math.max(...b.path.map(p=>p.y))-50);
    assert.equal(s.count,2);
    assert.equal(new SlingCore(3).pieces[0].gone,false);
});

test('A moving gust can wake a second pinwheel and collect stars only once',()=>{
    const s=new SlingCore(4);
    const f=fire(s,ORIGIN,grip(68,-112));
    assert.equal(f.hits.filter(e=>e.kind==='fan'&&e.wind).length,1);
    assert.equal(f.gusts.length,8);
    assert.equal(f.hits.filter(e=>e.kind==='star'&&e.wind).length,4);
    assert.equal(s.best,4);
    assert.equal(fire(s,ORIGIN,grip(68,-112)).stars,0);
    fire(s,ORIGIN,grip(0,-112));
    assert.equal(s.status,'won');
    assert.equal(s.remaining,0);
});

test('A drum redirects side glances, survives repeat shots and accepts a different solution',()=>{
    const s=new SlingCore(5);
    let f=fire(s,ORIGIN,grip(31,-112));
    assert.deepEqual(f.hits.map(e=>e.kind),['drum','star','star']);
    assert.equal(s.pieces[0].gone,false);
    f=fire(s,ORIGIN,grip(-98,-112));
    assert.deepEqual(f.hits.map(e=>e.kind),['star','star']);
    assert.equal(s.status,'won');
});

test('Guide candidates are checked on the actual current board, with no automatic fire',()=>{
    for(let level=1;level<=COURSES.length;level++){
        const s=new SlingCore(level);
        while(s.status==='play'){
            const old=structuredClone(s.pieces);
            const to=s.hint();
            assert.deepEqual(s.pieces,old);
            assert.ok(to);
            fire(s,ORIGIN,to);
        }
        assert.equal(s.status,'won');
    }
});

assert.equal(routes.length,COURSES.length);
for(const [i,{level,shots}] of routes.entries()){
    assert.equal(level,i+1);
    test(COURSES[i].name+' clears at 20, 30, 60 and 120 Hz',()=>{
        let reference;
        for(const hz of [20,30,60,120]){
            const s=new SlingCore(level);
            for(const [from,to] of shots)fire(s,point(from),point(to),hz);
            assert.equal(s.status,'won');
            assert.equal(s.strike(ORIGIN,grip(0,-112)),false);
            assert.equal(s.count,s.goal);
            assert.equal(s.best,[2,2,1,4,2,4,4,5,4,4,7,7,3,3,5,3,6,5,4,7,6,11,6][i]);
            assert.equal(s.shots,shots.length);
            if(reference)assert.deepEqual(s.pieces,reference);
            reference=s.pieces;
        }
    });
    test(COURSES[i].name+' tolerates a 3-unit touch offset in either direction',()=>{
        const survivors=[];
        for(let x=-3;x<=3;x++)for(let y=-3;y<=3;y++){
            const s=new SlingCore(level);
            for(const [index,[from,[u,v]]] of shots.entries()){
                fire(s,point(from),{x:x+u,y:y+v},30);
                // Every advanced shot should leave the same board. Then a new
                // hand position on the next shot cannot compound prior drift.
                if(level>=13){
                    const mask=s.pieces.map(p=>Number(p.gone)).join('');
                    survivors[index]??=mask;
                    assert.equal(mask,survivors[index],'survivors after shot '+(index+1));
                }
            }
            assert.equal(s.status,'won');
        }
    });
}
test('1000 mixed shots agree with forecasts, including spent props and terminal frames',()=>{
    let rnd=2918;
    const roll=()=>((rnd=(Math.imul(rnd,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<1000;){
        const s=new SlingCore(1+Math.floor(roll()*COURSES.length));
        while(s.status==='play'){
            fire(s,ORIGIN,grip(340*roll()-170,-16-117*roll()),40);
            i++;
        }
    }
});

test('The first lesson stays simple. After that the wave can be used once per live frog',()=>{
    const first=new SlingCore(1);
    first.strike(ORIGIN,grip(0,-112));
    first.update(.1,true);
    assert.equal(first.surge(),false);
    assert.equal(first.focus,0);
    const level=new SlingCore(2);
    assert.equal(level.surge(),false);
    assert.ok(level.strike(ORIGIN,grip(0,-112)));
    for(let i=0;i<18;i++)level.update(1/60);
    assert.equal(level.count,0);
    assert.equal(level.surge(),true);
    assert.equal(level.count,1);
    assert.equal(level.surge(),false);
    assert.equal(level.shots,1);
    while(level.moving)level.update(1/60);
    assert.equal(level.surge(),false);
    assert.equal(level.count,1);
    assert.ok(level.strike(ORIGIN,grip(67,-112)));
    assert.equal(level.focus,1);
    assert.ok(level.charged);
});

test('Holding gives bounded slow motion. Releasing, regripping or invalid ticks cannot refill time',()=>{
    const level=new SlingCore(2),normal=new SlingCore(2);
    for(const s of [level,normal])s.strike(ORIGIN,grip(0,-112));
    for(let i=0;i<15;i++){
        level.update(1/60,true);
        normal.update(1/60);
    }
    assert.ok(level.focus<1&&level.focus>0);
    assert.ok(level.frog.y<normal.frog.y-80);
    const left=level.focus;
    for(const dt of [0,-1,Infinity,NaN])level.update(dt,true);
    level.update(1/60);
    assert.equal(level.focus,left);
    for(let i=0;i<37;i++)level.update(1/60,true);
    assert.equal(level.focus,0);
    assert.equal(level.charged,true);
    for(let i=0;i<120&&level.moving;i++)level.update(1/60,true);
    assert.equal(level.moving,false);
    assert.equal(level.shots,1);
    assert.equal(level.count,0);
});

test('A well-timed pulse breaks the bridge before the frog arrives, avoiding the slowdown',()=>{
    const s=new SlingCore(3);
    s.strike(ORIGIN,grip(0,-112));
    for(let i=0;i<10;i++)s.update(1/60);
    assert.equal(s.last.length,0);
    const before={...s.frog};
    assert.ok(s.surge());
    assert.equal(s.last[0].kind,'wafer');
    assert.equal(s.last[0].wind,true);
    assert.deepEqual(s.frog,before);
    while(s.moving)s.update(1/60);
    assert.equal(s.count,2);
});

test('A fan chain from a pulse clears the fourth stage in one shot without double-counting',()=>{
    const s=new SlingCore(4);
    s.strike(ORIGIN,grip(0,-112));
    for(let i=0;i<20;i++)s.update(1/60);
    assert.ok(s.surge());
    while(s.moving)s.update(1/60);
    assert.equal(s.status,'won');
    assert.equal(s.shots,1);
    assert.equal(s.best,5);
    assert.equal(s.last.filter(h=>h.kind==='fan').length,2);
    assert.equal(s.count,s.goal);
    assert.equal(s.surge(),false);
});

test('Collecting the final star with the wave ends immediately and ignores subsequent inputs',()=>{
    const s=new SlingCore(2);
    fire(s,ORIGIN,grip(67,-112));
    assert.equal(s.count,2);
    s.strike(ORIGIN,grip(-56,-112));
    for(let i=0;i<22;i++)s.update(1/60);
    assert.equal(s.count,2);
    assert.ok(s.surge());
    assert.equal(s.moving,false);
    assert.equal(s.status,'won');
    const outcome=structuredClone(s.last);
    s.update(.1,true);
    assert.equal(s.surge(),false);
    assert.equal(s.strike(ORIGIN,grip(-56,-112)),false);
    assert.deepEqual(s.last,outcome);
    assert.equal(s.count,s.goal);
    assert.equal(s.shots,2);
});

test('Each sunset level has a usable pair of gates. Warping happens at most once per flight',()=>{
    for(let i=7;i<=12;i++){
        const s=new SlingCore(i);
        const gate=s.pieces.find(p=>p.kind==='gate'),exit=s.pieces.find(p=>p.kind==='exit');
        assert.ok(gate&&exit);
        const first=routes[i-1].shots[0];
        const view=fire(s,point(first[0]),point(first[1]));
        assert.equal(view.hits.filter(h=>h.kind==='gate').length,1);
        assert.equal(view.hits.filter(h=>h.kind==='exit').length,1);
        const index=view.hits.findIndex(h=>h.kind==='gate');
        assert.equal(view.hits[index+1].kind,'exit');
        assert.equal(gate.gone||exit.gone,false);
        assert.ok(view.path.some((p,k)=>k>0&&Math.hypot(p.x-view.path[k-1].x,p.y-view.path[k-1].y)>45));
    }
});

test('Finale can be cleared with a single timed pulse across different update rates',()=>{
    for(const hz of [20,30,60,120]){
        const s=new SlingCore(12);
        s.strike(ORIGIN,grip(0,-112));
        for(let i=0;i<.4*hz;i++)s.update(1/hz);
        assert.ok(s.surge());
        while(s.moving)s.update(1/hz);
        assert.equal(s.count,9);
        assert.equal(s.status,'won');
        assert.equal(s.shots,1);
        assert.equal(s.best,9);
        assert.equal(s.last.filter(h=>h.kind==='gate').length,1);
        assert.equal(s.last.filter(h=>h.kind==='fan').length,3);
    }
});

test('Advanced courses stay inside the safe board with space for each prop and star',()=>{
    const radius={star:30,fan:25,gate:32,exit:32,drum:33,wafer:0};
    for(let i=12;i<COURSES.length;i++){
        const {layout,name}=COURSES[i];
        for(const [k,p] of layout.entries()){
            const r=radius[p.kind];
            assert.ok(Math.abs(p.x)+(r||p.width/2)<=184,name+' horizontal edge');
            assert.ok(p.y+(r||13)<=247&&p.y-(r||13)>=-140,name+' vertical edge');
            for(const q of layout.slice(k+1)){
                const w=p.width||q.width||0;
                const dx=Math.max(0,Math.abs(p.x-q.x)-w/2),dy=Math.max(0,Math.abs(p.y-q.y)-(w?13:0));
                assert.ok(Math.hypot(dx,dy)>=r+radius[q.kind],name+' '+p.kind+' '+p.x+' overlaps '+q.kind+' '+q.x);
            }
        }
    }
});
