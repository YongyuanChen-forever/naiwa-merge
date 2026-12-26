'use strict';
require('./cue-test-loader.cjs');
// Node 24. Exercise the same ball trajectories and adjudication as EightGame,
// including rare rulings via small tables, without scripted result callbacks.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EightCore,X,Y,R,HEAD,FOOT,POCKETS}=require('./EightCore.ts');
const up={dx:0,dy:1,power:1},right={dx:1,dy:0,power:.32};
const pos=(x,y)=>({x,y});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const cut=2*R/Math.SQRT2;

function setup(rows,group='open',hand='none'){
    const g=new EightCore();
    g.groups=group==='open'?['open','open']:[group,group==='solid'?'stripe':'solid'];
    g.isBreak=false;g.hand=hand;
    for(const b of g.balls)b.potted=true;
    for(const [id,x,y] of rows)Object.assign(g.balls[id],{x,y,potted:false});
    validate(g);
    return g;
}
function validate(g){
    assert.equal(g.balls.length,16);
    for(const b of g.balls){
        assert.equal(g.balls[b.id],b);
        assert.ok([b.x,b.y,b.vx,b.vy].every(Number.isFinite));
        if(!g.moving||b.potted)assert.ok(!b.vx&&!b.vy);
        if(b.potted)continue;
        assert.ok(Math.abs(b.x)<=X-R+1e-6&&Math.abs(b.y)<=Y-R+1e-6);
        for(const c of g.balls){
            if(!c.potted&&c.id>b.id)assert.ok(distance(b,c)>=2*R-1e-6,'overlap '+b.id+' and '+c.id);
        }
    }
    if(!g.moving&&g.winner===null)assert.equal(g.balls[0].potted,false);
}
function hit(g,shot=up,hz=60,checkFrames=false){
    const n=g.shots,turn=g.turn;
    assert.equal(g.winner,null);
    assert.ok(!g.moving);
    if(shot.place)assert.ok(g.place(shot.place));
    const preview=g.aim(shot);
    assert.ok(g.strike(shot));
    assert.equal(g.strike(shot),false);
    assert.equal(g.place(pos(0,-135)),false);
    for(let tick=0;g.moving;tick++){
        assert.ok(tick/hz<7,'shot did not come to rest');
        g.update(1/hz);
        if(checkFrames)validate(g);
    }
    validate(g);
    assert.equal(g.shots,n+1);
    assert.equal(g.last.shooter,turn);
    assert.equal(new Set(g.last.rails).size,g.last.rails.length);
    assert.equal(new Set(g.last.pots).size,g.last.pots.length);
    if(preview.first!==null||preview.short)assert.equal(g.last.first,preview.first);
    return g.last;
}

test('Six pockets, fifteen numbers, a centered eight, opposite rear corners and repeatable draws',()=>{
    assert.equal(POCKETS.length,6);
    for(let seed=0;seed<20;seed++){
        const g=new EightCore(undefined,seed);
        validate(g);
        assert.deepEqual(g.balls,new EightCore(undefined,seed).balls);
        assert.notDeepEqual(g.balls,new EightCore(undefined,seed+1).balls);
        assert.equal(g.turn,0);
        assert.equal(g.hand,'head');
        assert.equal(g.isBreak,true);
        assert.equal(g.targets().length,15);
        assert.equal(g.balls[1].y,FOOT);
        assert.equal(g.balls[8].x,0);
        const rows=[...new Set(g.balls.slice(1).map(b=>b.y))].sort((a,b)=>a-b);
        const levels=rows.map(y=>g.balls.filter(b=>b.y===y).sort((a,b)=>a.x-b.x));
        assert.deepEqual(levels.map(r=>r.length),[1,2,3,4,5]);
        assert.equal(levels[2][1].id,8);
        assert.notEqual(levels[4][0].id<8,levels[4][4].id<8);
    }
});

test('Ball in hand checks the center, string, pocket mouths, rails and occupied space',()=>{
    const g=new EightCore();
    const before=structuredClone(g.balls);
    for(const p of [pos(NaN,0),pos(0,HEAD),pos(15,HEAD+1),pos(X-R+1,-140),
        pos(X-R,-Y+R),pos(0,-Y),pos(Infinity,-150)]){
        assert.equal(g.canPlace(p),false);
        assert.equal(g.place(p),false);
    }
    assert.deepEqual(g.balls,before);
    assert.ok(g.place(pos(66,HEAD-.1)));
    assert.ok(g.place(pos(-50,-160)));
    const free=setup([[0,-120,-85],[1,0,80],[8,20,-5]],'solid','any');
    assert.equal(free.place(pos(0,80)),false);
    assert.equal(free.place(pos(0,80-2*R+1)),false);
    assert.ok(free.place(pos(0,80-2*R-1)));
    assert.ok(free.place(pos(60,120)));
});

test('Invalid gestures, invalid time and duplicate strikes do not advance play',()=>{
    const g=new EightCore();
    for(const s of [{...up,dx:NaN},{...up,dy:Infinity},{...up,dy:0},{...up,power:NaN},
        {...up,power:0},{...up,power:-1},{...up,power:1.1}])assert.equal(g.strike(s),false);
    assert.equal(g.shots,0);
    assert.ok(g.strike(up));
    const before=structuredClone(g.balls);
    for(const dt of [0,-.1,Infinity,NaN])g.update(dt);
    assert.deepEqual(g.balls,before);
    assert.equal(g.shots,1);
    assert.equal(g.strike(up),false);
    assert.equal(g.place(pos(0,-150)),false);
});

test('Straight break scores, keeps an open table, then a legal cut selects stripes',()=>{
    let first,contact;
    const pots=[];
    const g=new EightCore(e=>{
        if(e.kind==='hit'&&e.a.id===0&&e.b&&!first){first=e.b.id;contact=pos(e.a.x,e.a.y);}
        if(e.kind==='pot'){
            assert.ok(POCKETS.includes(e.pocket));
            pots.push(e.ball.id);
        }
    });
    const forecast=g.aim(up);
    assert.equal(forecast.first,1);
    assert.equal(forecast.legal,true);
    const out=hit(g,up,60,true);
    assert.equal(first,forecast.first);
    assert.ok(distance(forecast.contact,contact)<1e-6);
    assert.deepEqual(out.pots,[5]);
    assert.deepEqual(pots,out.pots);
    assert.ok(out.rails.length>=4);
    assert.equal(out.foul,'');
    assert.equal(out.continued,true);
    assert.equal(g.turn,0);
    assert.equal(g.isBreak,false);
    assert.equal(g.hand,'none');
    assert.deepEqual(g.groups,['open','open']);
    assert.equal(g.targets().includes(8),false);
    const shot=g.guides()[0],a=g.aim(shot);
    assert.equal(a.first,9);
    assert.ok(a.legal&&a.objectEnd&&a.pocket&&a.cueEnd);
    assert.deepEqual(hit(g,shot).pots,[9]);
    assert.deepEqual(g.groups,['stripe','solid']);
    assert.equal(g.turn,0);
    assert.equal(g.targets().length,6);
    assert.equal(g.targets(1).length,6);
});

test('A soft or missed break re-racks. Four distinct object rails without a pot switch sides',()=>{
    for(const power of [.01,.22]){
        const g=new EightCore(),initial=structuredClone(g.balls);
        const out=hit(g,{...up,power});
        assert.ok(out.foul);
        assert.ok(out.rails.length<4);
        assert.equal(g.isBreak,true);
        assert.equal(g.turn,1);
        assert.equal(g.hand,'head');
        assert.deepEqual(g.balls,initial);
        assert.ok(hit(g,g.plan()).continued);
        assert.equal(g.turn,1);
    }
    const dry=new EightCore();
    const out=hit(dry,{...up,dx:.008});
    assert.equal(out.rails.length,4);
    assert.equal(out.pots.length,0);
    assert.equal(out.foul,'');
    assert.equal(dry.turn,1);
    assert.equal(dry.isBreak,false);
    assert.equal(dry.hand,'none');
});

test('Break scratches give the opponent a cue behind the string without taking away the layout',()=>{
    const g=new EightCore();
    const out=hit(g,{...up,dx:.015});
    assert.deepEqual(out.pots,[0]);
    assert.equal(g.isBreak,false);
    assert.equal(g.hand,'head');
    assert.equal(g.turn,1);
    assert.ok(g.balls[0].y<HEAD);
    assert.equal(g.place(pos(0,HEAD)),false);
    assert.ok(g.place(pos(0,-150)));
    assert.ok(g.balls[1].y!==FOOT);
    assert.deepEqual(g.groups,['open','open']);
});

test('Eight on a real break is re-spotted even when the foot spot is obstructed',()=>{
    const g=new EightCore();
    assert.ok(g.place(pos(-97,-192)));
    const out=hit(g,{dx:113,dy:304.5,power:1},30,true);
    assert.deepEqual(out.pots,[8]);
    assert.equal(out.continued,true);
    assert.equal(g.turn,0);
    assert.equal(g.hand,'none');
    assert.equal(g.balls[8].potted,false);
    assert.equal(g.balls[8].x,0);
    assert.ok(g.balls[8].y>FOOT);
    assert.deepEqual(g.groups,['open','open']);
    const foul=setup([[0,0,-140],[8,cut,72+cut],[1,0,FOOT]],'open','head');
    foul.isBreak=true;
    assert.deepEqual(hit(foul,{...up,power:.34}).pots,[8,0]);
    assert.equal(foul.winner,null);
    assert.equal(foul.turn,1);
    assert.equal(foul.hand,'head');
    assert.equal(foul.balls[8].potted,false);
    assert.equal(foul.balls[8].x,0);
    assert.ok(Math.abs(foul.balls[8].y-FOOT-2*R)<.1);
});

test('Behind the string, a legal return off a cushion differs from a direct hit behind the line',()=>{
    const layout=[[0,30,-160],[1,30,-196],[8,-90,110]];
    const direct=setup(layout,'open','head');
    const down={dx:0,dy:-1,power:.25};
    assert.equal(direct.aim(down).legal,false);
    assert.equal(hit(direct,down).foul,'直接碰线后球');
    assert.equal(direct.hand,'any');
    const bank=setup(layout,'open','head');
    assert.equal(bank.aim(up).first,null);
    assert.ok(bank.aim(up).cueEnd);
    const out=hit(bank,{...up,power:.8});
    assert.equal(out.first,1);
    assert.equal(out.foul,'');
    assert.equal(bank.hand,'none');
});

test('Only a ball from the first-contact group closes an open table. Other pots stay down',()=>{
    for(const group of ['open','solid']){
        const g=setup([[0,-70,0],[1,0,0],[9,70,0],[8,10,55]],group);
        const out=hit(g,right);
        assert.equal(out.first,1);
        assert.deepEqual(out.pots,[9]);
        assert.equal(out.foul,'');
        assert.equal(g.groups[0],group);
        assert.equal(g.balls[9].potted,true);
        assert.equal(g.turn,1);
        assert.equal(g.hand,'none');
    }
    const h=setup([[0,0,-70],[1,cut,72+cut],[9,-55,129],[8,100,45]]);
    assert.deepEqual(hit(h,{...up,power:.64}).pots,[9,1]);
    assert.deepEqual(h.groups,['solid','stripe']);
    assert.equal(h.turn,0);
    assert.deepEqual(h.targets(),[8]);
});

test('A pre-contact bank is insufficient. Scratch, wrong group, black first or miss gives free placement',()=>{
    const pre=setup([[0,111,70],[1,43,70],[8,0,0]]);
    const bank=hit(pre,{...right,power:.205});
    assert.equal(bank.first,1);
    assert.equal(bank.afterRail,false);
    assert.equal(bank.foul,'碰球后未碰库');
    for(const [layout,group,reason] of [
        [[[0,-70,0],[9,0,0],[1,0,80],[8,20,-50]],'solid','先碰对方球'],
        [[[0,-70,0],[8,0,0],[1,0,80]],'open','先碰黑八'],
        [[[0,-70,0],[8,0,100]],'solid','白球入袋'],
        [[[0,-70,70],[1,0,0],[8,-60,-60]],'solid','未碰到目标球'],
    ]){
        const g=setup(layout,group);
        const shot=reason==='先碰黑八'?{...right,power:.12}:right;
        const out=hit(g,shot);
        assert.equal(out.foul,reason);
        assert.equal(g.winner,null);
        assert.equal(g.turn,1);
        assert.equal(g.hand,'any');
        assert.ok(g.place(pos(112,103)));
        assert.ok(g.place(pos(-50,-150)));
    }
});

test('Eight must be a separate legal shot, without a scratch, after the group is cleared',()=>{
    for(const [layout,shot,winner,reason] of [
        [[[0,-70,0],[8,0,0],[9,75,-60]],right,0,'黑八入袋'],
        [[[0,-70,0],[8,0,0],[1,75,-60]],right,1,'提前打进黑八'],
        [[[0,0,-70],[1,cut,72+cut],[8,-55,129]],{...up,power:.64},1,'提前打进黑八'],
        [[[0,0,-70],[8,cut,72+cut]],{...up,power:.64},1,'黑白同落'],
        [[[0,-70,0],[9,0,0],[8,70,0]],right,1,'犯规打进黑八'],
    ]){
        const g=setup(layout,'solid');
        const out=hit(g,shot);
        assert.equal(out.reason,reason);
        assert.equal(g.winner,winner);
        assert.equal(g.strike(shot),false);
        assert.equal(g.place(pos(0,-150)),false);
        assert.deepEqual(g.targets(),[]);
        assert.deepEqual(g.guides(),[]);
    }
});

test('A weak cue or object ball stops where its guide ends. A stronger stroke lights the pocket',()=>{
    const layout=[[0,-110,0],[1,0,0],[8,80,70]];
    const weak=setup(layout);
    const tap={...right,power:.06};
    const short=weak.aim(tap);
    assert.equal(short.short,true);
    assert.equal(short.first,null);
    hit(weak,tap);
    assert.ok(distance(short.contact,weak.balls[0])<1e-6);
    const medium=setup(layout);
    const roll={...right,power:.17};
    const forecast=medium.aim(roll);
    assert.equal(forecast.short,false);
    assert.equal(forecast.first,1);
    assert.equal(forecast.pocket,null);
    hit(medium,roll);
    assert.ok(distance(forecast.objectEnd,medium.balls[1])<1e-6);
    const hard=setup(layout);
    assert.ok(hard.aim(right).pocket);
    assert.deepEqual(hit(hard,right).pots,[1]);
});

test('All six mouths accept straight shots and register only one sink per ball',()=>{
    for(const p of POCKETS){
        const g=setup([[0,0,0],[1,p.x*.6,p.y*.6],[8,0,168]]);
        const shot={dx:p.x,dy:p.y,power:.52};
        const a=g.aim(shot);
        assert.equal(a.pocket,p);
        assert.equal(a.first,1);
        assert.deepEqual(hit(g,shot).pots,[1]);
    }
});

test('Two-player integer touch route finishes on a legal eight at 20, 30, 60 and 120 Hz',()=>{
    const {generate,replay}=require('./eight-route.cjs');
    const route=require('./eight-route.json');
    assert.deepEqual(JSON.parse(JSON.stringify(generate())),route);
    assert.equal(route.shots.length,22);
    assert.ok(route.shots.every(r=>r.pull>0&&r.pull<=100));
    assert.equal(route.winner,0);
    assert.equal(route.shots.some(r=>r.foul),false);
    let reference;
    for(const hz of [20,30,60,120]){
        const g=replay(route,hz);
        validate(g);
        assert.equal(g.balls[8].potted,true);
        if(reference)assert.deepEqual(g.balls,reference);
        reference=g.balls;
    }
});

test('Repeatable computer opponents can play both sides, find placements and finish from a fresh rack',()=>{
    const winners=new Set();
    let total=0,placements=0,finishes=0;
    for(let seed=1;seed<=32;seed++){
        const g=new EightCore(undefined,seed);
        while(g.winner===null){
            assert.ok(g.shots<100,'match did not finish for seed '+seed);
            const before=structuredClone(g.balls);
            const plan=g.plan();
            assert.deepEqual(plan,g.plan());
            if(plan.place){
                placements++;
                assert.ok(g.canPlace(plan.place));
            }
            g.aim(plan);g.guides();
            assert.deepEqual(g.balls,before);
            hit(g,plan,30,seed<=2);
            total++;
        }
        if(g.last.reason==='黑八入袋')finishes++;
        winners.add(g.winner);
    }
    assert.deepEqual(winners,new Set([0,1]));
    assert.ok(total>700);
    assert.ok(placements>0);
    assert.ok(finishes>16);
});

test('Random full-power breaks and cuts never overlap, leave the cloth or disagree with the first direct hit',()=>{
    let state=987654321,contacts=0,shots=0;
    const random=()=>{
        state=(Math.imul(1664525,state)+1013904223)>>>0;
        return state/4294967296;
    };
    for(let seed=0;seed<36;seed++){
        const g=new EightCore(undefined,seed);
        for(let i=0;i<22&&g.winner===null;i++){
            if(g.hand!=='none'&&random()<.35)g.place(pos(random()*260-130,-130-random()*72));
            const angle=random()*Math.PI*2;
            const shot=g.isBreak?{...up,dx:(-g.balls[0].x+random()*48-24)/(FOOT-g.balls[0].y)}:
                {dx:Math.sin(angle),dy:Math.cos(angle),power:random()*.95+.05};
            const aim=g.aim(shot);
            if(aim.first!==null)contacts++;
            hit(g,shot,20,true);
            shots++;
        }
    }
    assert.ok(contacts>140);
    assert.ok(shots>500);
});

test('Cue spin changes follow, draw and deflection without moving the first contact',()=>{
    const contact=(side,top)=>{
        const g=setup([[0,0,-82],[1,0,0],[8,110,-170]]);
        const s={dx:0,dy:1,power:.47,spin:{side,top}};
        const a=g.aim(s);assert.equal(a.first,1);
        assert(g.strike(s));
        for(let i=0;i<90&&g.last.first===null;i++)g.update(1/120);
        assert.equal(g.last.first,1);assert.deepEqual(s.spin,{side,top});
        return [g.balls[0].vx,g.balls[0].vy,a.cueEnd];
    };
    const low=contact(0,-1), high=contact(0,1);
    assert(low[1]<0&&low[2].y<-22&&high[1]>0);
    const left=contact(-1,0),right=contact(1,0);
    assert(left[0]<0&&right[0]>0&&left[2].x<0&&right[2].x>0);
    assert.deepEqual(contact(0,0),contact(NaN,0));
});
test('Side spin changes the cushion angle and remains deterministic',()=>{
    function launch(side,hz){
        const g=setup([[0,39,130],[1,-83,145],[8,111,-141]]);
        const shot={dx:0,dy:1,power:.42,spin:{side,top:0}};
        assert(g.strike(shot));
        for(let i=0;i<hz*6&&g.moving;i++)g.update(1/hz);
        validate(g);
        assert(!g.moving);return g.balls[0].x;
    }
    const a=launch(1,30),b=launch(-1,60);
    assert(a>39&&b<39);assert.equal(a,launch(1,120));
});
