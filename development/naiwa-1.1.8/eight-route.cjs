'use strict';
require('./cue-test-loader.cjs');
// Node 24. Generate table-relative integer touch gestures, then independently
// replay them through the eight-ball simulation before saving the test data.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {EightCore}=require('./EightCore.ts');

function gesture(g){
    const plan=g.plan(true);
    const shot={turn:g.turn};
    if(plan.place){
        const x=Math.round(plan.place.x),y=Math.round(plan.place.y);
        assert.ok(g.canPlace({x,y}),'rounded free-ball placement is obstructed');
        shot.place=[x,y];
    }
    const length=plan.power===1?140:plan.power*115;
    shot.drag=[[0,0],[Math.round(plan.dx*length),Math.round(plan.dy*length)]];
    shot.pull=Math.min(100,Math.round(100*Math.hypot(...shot.drag[1])/115));
    return shot;
}

function play(g,row,hz){
    assert.equal(row.turn,g.turn);
    if(row.place)assert.ok(g.place({x:row.place[0],y:row.place[1]}));
    const [[x,y],[u,v]]=row.drag;
    const d=Math.hypot(u-x,v-y);
    assert.ok(d>=12);
    const shot={dx:(u-x)/d,dy:(v-y)/d,power:row.pull/100};
    let best=Math.cos(.024),snap=null;
    for(const line of g.guides()){
        const dot=line.dx*shot.dx+line.dy*shot.dy;
        if(dot>best){best=dot;snap=line;}
    }
    if(snap){shot.dx=snap.dx;shot.dy=snap.dy;}
    assert.ok(g.strike(shot));
    for(let frame=0;g.moving;frame++){
        assert.ok(frame<hz*7);
        g.update(1/hz);
    }
    const {first,pots,foul}=g.last;
    return {...row,first,pots,foul};
}
function generate(){
    const seed=1,g=new EightCore(undefined,seed),shots=[];
    while(g.winner===null&&shots.length<60)shots.push(play(g,gesture(g),60));
    assert.equal(g.last.reason,'黑八入袋');
    assert.deepEqual(new Set(shots.map(s=>s.turn)),new Set([0,1]));
    return {seed,winner:g.winner,shots};
}
function replay(route,hz){
    const g=new EightCore(undefined,route.seed);
    for(const row of route.shots)assert.deepEqual(play(g,row,hz),row);
    assert.equal(g.winner,route.winner);
    assert.equal(g.last.reason,'黑八入袋');
    return g;
}
module.exports={generate,replay};
if(require.main===module){
    const route=generate();
    for(const hz of [20,30,60,120])replay(route,hz);
    const lines=route.shots.map(row=>'    '+JSON.stringify(row));
    const data=['{','  "seed": '+route.seed+',','  "winner": '+route.winner+',','  "shots": [',
        lines.join(',\n'),'  ]','}',''].join('\n');
    fs.writeFileSync(path.join(__dirname,'eight-route.json'),data);
    console.log('Full game replayed, shots',route.shots.length,'winner',route.winner);
}
