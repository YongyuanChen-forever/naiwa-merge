'use strict';
// Exercise control hand-offs on actual game controllers using Node 24.
// Substitute only Cocos draw/node primitives, never shot solving or gameplay.
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path');
const ts=require(process.env.TYPESCRIPT_MODULE||'D:/Software/CocosCreator-3.8.8/resources/app.asar.unpacked/node_modules/typescript');
const no=()=>{};
function uiNode(parent,name){
    return {name,active:true,setScale:no,setPosition:no,destroy:no,
        addComponent:()=>new Proxy({node:uiNode(parent,name)},{get:(obj,k)=>obj[k]??no})};
}
const modules={'cc':{Graphics:{LineJoin:{ROUND:0},LineCap:{ROUND:0}}},
    '../render/UIPrimitives':{title:()=>({node:uiNode()}),paint:s=>s,uiNode,fillBox:no}};
function load(id){
    if(!modules[id]){
        const input=fs.readFileSync(path.resolve(__dirname,id+'.ts'),'utf8'),exports=modules[id]={};
        const js=ts.transpileModule(input,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
        Function('require','exports',js)(load,exports);
    }
    return modules[id];
}
const {CueRoom}=load('./CueRoom');
const {spinAt}=load('./CueSpin');
const point=([x,y])=>({x,y});
function make(){
    const sound=[];
    const audio={unlock:no,billiards:(kind,power)=>sound.push({kind,power}),record:no};
    const game=new CueRoom(uiNode(),{mountPortrait:()=>({node:uiNode()})},audio,1,no,()=>true);
    const press=(...points)=>{
        assert.equal(game.begin(point(points[0])),true);
        for(const p of points.slice(1))game.move(point(p));
    };
    const release=p=>game.release(point(p));
    const drag=(...points)=>{press(...points);release(points.at(-1));};
    const pull=(force=100)=>drag([155,85],[155,85-force*2]);
    const tap=p=>drag(p);
    const settle=()=>{for(let i=0;i<500&&game.active.state.moving;i++)game.tick(1/60);assert(!game.active.state.moving);};
    return {game,press,release,drag,pull,tap,settle,sound};
}
for(const [mode,y] of [['cpu',-68],['local',-154],['practice',-240]]){
    test(mode+' controls lock aim, allow spin, cancel safely and submit power once',()=>{
        const {game,press,release,drag,pull,tap,settle,sound}=make();
        tap([0,y]);assert.equal(game.mode,mode);
        const s=game.active.state,a=game.active;
        assert(a.locked);assert.equal(s.shots,0);
        drag([0,-80],[0,132]);assert(a.locked);assert.equal(s.shots,0);
        tap([155,184]);assert(a.dial.modal);
        press([0,4],[48,23]);game.clear();release([48,23]);assert.deepEqual(a.dial.spin,spinAt());
        tap([155,184]);drag([0,4],[48,-32]);assert.deepEqual(a.dial.spin,spinAt(48/66,-36/66));
        drag([155,85],[155,-80],[155,86]);assert.equal(s.shots,0);
        press([155,85],[155,-94]);game.clear();release([155,-94]);assert.equal(s.shots,0);
        assert(a.locked);pull(51);assert.equal(s.shots,1);assert.deepEqual(sound[0],{kind:'cue',power:.51});
        release([155,-80]);assert.equal(s.shots,1);assert(!a.locked);assert.deepEqual(a.dial.spin,spinAt());
        assert(!game.begin(point([155,85])));settle();
        assert(sound.length>1);for(const s of sound)assert(s.power>=0&&s.power<=1);
    });
    test(mode+' starts with the stick out and can pull immediately, without touching the cloth',()=>{
        const {game,pull,tap,settle}=make();tap([0,y]);
        const a=game.active,s=a.state;
        assert(a.locked);assert(a.dial.fine.node.active);
        const {dx,dy}=a.locked;
        pull(27);assert(s.moving);assert.equal(s.shots,1);assert(!a.locked);
        assert.equal(a.dial.fine.node.active,false);
        assert(!game.begin(point([148,-244])));
        const b=s.balls[0];assert(Math.abs(b.vx*dy-b.vy*dx)<1e-8);
        settle();
        if(mode==='cpu'){
            assert.equal(s.turn,1);assert.equal(a.locked,null);
            assert(!game.begin(point([148,-244])));assert(!game.begin(point([155,85])));
            for(let i=0;i<3000&&s.turn===1&&s.winner===null;i++)game.tick(1/60);
            assert.equal(s.turn,0);assert(s.shots>=2);
        }
        assert(a.locked);assert(a.dial.fine.node.active);
    });
    test(mode+' taps rotate by 0.1 degree, drags rotate precisely, cancelled moves preserve the lock',()=>{
        const {game,press,release,tap,drag,pull}=make();tap([0,y]);
        const a=game.active,s=a.state;
        const axis=a.locked;
        const angle=()=>Math.atan2(axis.dy*a.locked.dx-axis.dx*a.locked.dy,axis.dx*a.locked.dx+axis.dy*a.locked.dy)*180/Math.PI;
        const check=expected=>{
            assert(Math.abs(angle()-expected)<1e-8);
            assert(Math.abs(Math.hypot(a.locked.dx,a.locked.dy)-1)<1e-8);
            assert.equal(s.shots,0);
        };
        tap([148,-244]);check(.1);tap([148,-244]);check(.2);tap([-148,-244]);check(.1);
        drag([0,-244],[24,-242],[24,-242],[80,-244]);check(1.7);
        press([0,-244],[-82,-244]);check(1.7);game.clear();release([-82,-244]);check(1.7);
        drag([0,-244],[20,-245],[155,85],[155,-115]);check(1.7);
        tap([155,184]);assert(a.dial.modal);tap([148,-244]);check(1.7);
        drag([0,4],[30,14]);assert(!a.dial.modal);tap([-148,-244]);check(1.6);
        assert.deepEqual(a.dial.spin,spinAt(30/66,10/66));
        const dir=a.locked;
        pull(76);assert.equal(s.shots,1);
        const b=s.balls[0];assert(Math.abs(b.vx*dir.dy-b.vy*dir.dx)<1e-8);
    });
}
test('ball in hand suspends fine aim and brings back the stick at the new white-ball position',()=>{
    const {game,tap}=make();tap([0,-154]);const a=game.active;
    tap([126,-345]);assert(a.placing);assert(!a.locked);assert(!a.dial.fine.node.active);
    assert(!game.begin(point([148,-244])));assert(!game.begin(point([155,85])));
    tap([40,-130]);assert(!a.placing);assert(a.locked);assert(a.dial.fine.node.active);
    assert(a.locked.dx<0);assert.equal(a.state.shots,0);
});
test('22 separate aims and pulls finish the match, extra rack retains the score',()=>{
    const {game,drag,pull,tap,settle,sound}=make();
    tap([0,-154]);const a=game.active,s=a.state;
    const route=require('./eight-route.json');
    for(const shot of route.shots){
        assert.equal(s.turn,shot.turn);
        assert(a.locked);assert(a.dial.fine.node.active);
        drag(...shot.drag);pull(shot.pull);settle();
        assert.deepEqual([s.last.first,s.last.pots,s.last.foul],[shot.first,shot.pots,shot.foul]);
    }
    assert.equal(s.winner,route.winner);
    assert.deepEqual(a.wins,[1,0]);tap([76,-96]);assert.equal(game.active.state.shots,0);assert.deepEqual(a.wins,[1,0]);
    assert.deepEqual([...new Set(sound.map(s=>s.kind))].sort(),['ball','cue','pocket','rail']);
});
test('all five practice layouts can be cleared with the power slider',()=>{
    const {game,drag,pull,tap,settle}=make();tap([0,-240]);
    for(const stage of require('./cue-routes.json')){
        const s=game.active.state;assert.equal(s.level,stage.level);
        for(const points of stage.shots){drag(...points);pull();settle();}
        assert.equal(s.status,'won');tap([69,-90]);
    }
});
