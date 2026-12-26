'use strict';
// Run directly on Node 24, or set STAR_COMPILED=1 to run on the staged project.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {existsSync}=require('node:fs');
const {resolve}=require('node:path');
const staged=resolve(__dirname,require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'temp/naiwa-1.1.8/assets/scripts/physics-v2/StarCore'));
const entry=process.env.STAR_COMPILED==='1'?(existsSync(staged+'.js')?staged+'.js':staged+'.ts'):'./StarCore.ts';
const {COLS,ROWS,SKIES,openStar,link,forecast,starStep,starHint,restoreStar}=require(entry);
const routes=require('./star-routes.json');
function freeze(s){
    for(const path of s.history)Object.freeze(path);
    for(const key of ['board','stars','ice','comets','history'])Object.freeze(s[key]);
    return Object.freeze(s);
}
const drag=(s,visits)=>visits.reduce((p,i)=>link(s.board,p,i),[]);
const reload=s=>restoreStar(JSON.parse(JSON.stringify(s)));
function pairs(s){
    const choices=[];
    for(let i=0;i<s.board.length;i++)for(const j of [i+1,i+4,i+5,i+6]){
        if(link(s.board,[i],j).length===2)choices.push([i,j]);
    }
    return choices;
}

test('Twenty-three distinct constellations introduce frost, then comets, then both',()=>{
    assert.equal(SKIES.length,23);
    assert.equal(routes.length,SKIES.length);
    assert.equal(new Set(SKIES.map(s=>s.name)).size,SKIES.length);
    assert.equal(new Set(SKIES.map(s=>s.rows.join(''))).size,SKIES.length);
    assert.deepEqual(SKIES.slice(0,3).map(s=>s.name),['纸鸢座','仙后座','北斗七星']);
    const cast=new Set();
    for(const [idx,sky] of SKIES.entries()){
        assert.equal(sky.rows.length,ROWS);
        assert.ok(sky.rows.every(row=>row.length===COLS&&/^[1-8]+$/.test(row)));
        assert.ok(sky.stars.every(i=>Number.isInteger(i)&&i>=0&&i<COLS*ROWS));
        assert.equal(new Set(sky.ice).size,sky.ice.length);
        assert.equal(new Set(sky.comets).size,sky.comets.length);
        assert.ok(sky.ice.every(i=>sky.stars.includes(i)&&!sky.comets.includes(i)));
        assert.ok(sky.comets.every(i=>sky.stars.includes(i)));
        assert.equal(sky.ice.length>0,idx>=6&&idx!==12);
        assert.equal(sky.comets.length>0,idx>=12);
        for(const rank of openStar(idx+1).board)cast.add(rank);
    }
    assert.equal(cast.size,8);
    assert.equal(routes[17].length,SKIES[17].moves);
    assert.throws(()=>openStar(24),RangeError);
});

test('Eight directions, backtracking and duplicate touch samples',()=>{
    const s={...openStar(1),board:Array(30).fill(3)};
    for(const i of [6,7,8,11,13,16,17,18])assert.deepEqual(drag(s,[12,i]),[12,i]);
    assert.deepEqual(drag(s,[7,7,8,13,13,8,7]),[7]);
    assert.deepEqual(drag(s,[7,8,13,7,18]),[7,8,13,18]);
    assert.deepEqual(drag(s,[9,10,14,15]),[9,14]);
});

test('A tap, mixed ranks, wraparound, jumps and invalid paths never cost a turn',()=>{
    const s=freeze(openStar(1)),same={...s,board:Array(30).fill(2)};
    assert.equal(starStep(s,[6,11]),null);
    for(const p of [[],[1],[1,1],[4,5],[6,8],[6,7,6],[6,7,12,6],[0,-1],[30,25],[1,1.5],[NaN,1]])
        assert.equal(starStep(same,p),null,p.join());
    assert.deepEqual(s,openStar(1));
});

test('A four-link lights the touched star plus one extra and agrees with its preview',()=>{
    const s=freeze(openStar(1)),p=routes[0][0],f=forecast(s,p),m=starStep(s,p);
    assert.deepEqual(f,{stars:[8,12,21],lit:2,bonus:true,rank:4,points:340,ice:[],comets:[],thawed:[],swept:[]});
    assert.deepEqual(m.state.stars,f.stars);
    assert.deepEqual([m.merged,m.state.board[18],m.state.moves,m.state.score],[18,4,5,340]);
    assert.deepEqual(starStep(s,p),m);
    assert.equal(forecast(s,p.slice(0,3)).bonus,false);
});

test('Frost breaks first, leaving the same target on its fixed cell for another turn',()=>{
    const s=freeze(openStar(7)),[first,second,third]=routes[6];
    const preview=forecast(s,first);
    assert.deepEqual([preview.thawed,preview.lit,preview.points],[[7],1,300]);
    const thaw=starStep(s,first).state;
    assert.deepEqual(thaw.ice,[]);
    assert.ok(thaw.stars.includes(7));
    const moved=starStep(reload(thaw),second).state;
    assert.ok(moved.stars.includes(7));
    assert.ok(!starStep(moved,third).state.stars.includes(7));
    const remote=forecast(openStar(9),[13,17,21,26]);
    assert.deepEqual([remote.bonus,remote.thawed,remote.lit],[true,[2],1]);
    assert.ok(remote.stars.includes(2));
});

test('A four-link can also reach a comet, which sweeps only its own row',()=>{
    const s=starStep(openStar(13),[11,16,22,26]).state;
    const p=[12,16,20,21],f=forecast(s,p);
    assert.deepEqual([f.swept,f.comets,f.bonus,f.lit],[[7],[17],true,4]);
    assert.deepEqual(starStep(s,p).state.stars,[15,17,19,23,27,13]);
});

test('Touching an icy star in a double sweep removes just one layer, with no double score',()=>{
    const s=freeze(openStar(16)),p=[2,7,8,12],f=forecast(s,p);
    assert.deepEqual([f.swept,f.thawed,f.lit,f.points],[[7,12],[6,8],10,1030]);
    assert.deepEqual(f.stars,[6,3,8,18,16,22]);
    const next=starStep(s,p).state;
    assert.deepEqual(next.ice,[16,18]);
    assert.deepEqual(next.comets,[]);
    assert.equal(next.score,f.points);
});

test('The last tile upgrades first, then falls into vacancies below it',()=>{
    const s=freeze(openStar(1)),p=[18,13],m=starStep(s,p);
    assert.equal(m.merged,18);
    assert.equal(m.state.board[18],4);
    assert.deepEqual([3,8,13,18,23,28].map(i=>m.from[i]),[-2,3,8,13,23,28]);
    const capped={...s,board:s.board.map((r,i)=>p.includes(i)?8:r)};
    assert.equal(starStep(capped,p).state.board[18],8);
});

for(const [idx,route] of routes.entries()){
    const level=idx+1;
    test('A reproducible win for '+SKIES[idx].name,()=>{
        let s=openStar(level);
        const sky=SKIES[idx];
        assert.deepEqual(reload(s),s);
        assert.equal(s.board.length,ROWS*COLS);
        assert.deepEqual(new Set(sky.lines),new Set(s.stars));
        assert.equal(s.stars.length,new Set(s.stars).size);
        for(const path of route){
            assert.equal(s.status,'play');
            assert.deepEqual(drag(s,path),path);
            assert.deepEqual(starHint(freeze(s)),path);
            if(level>3)assert.ok(path.some(i=>s.stars.includes(i)),'New routes must touch a target');
            const f=forecast(s,path);
            const next=starStep(s,path).state;
            for(const key of ['stars','ice','comets'])assert.deepEqual(next[key],f[key]);
            assert.equal(next.score,s.score+f.points);
            assert.deepEqual(reload(next),next);
            if(next.status==='won'){
                const alt=starStep(s,path.slice().reverse()).state;
                assert.equal(alt.status,'won','Victory cannot depend on a prescribed route');
                assert.deepEqual(reload(alt),alt);
            }
            s=next;
        }
        assert.equal(s.status,'won');
        assert.equal(s.moves,sky.moves-route.length);
        assert.deepEqual(s.stars,[]);
        assert.deepEqual(s.history,route);
        assert.deepEqual(s.ice,[]);
        assert.deepEqual(s.comets,[]);
        assert.equal(starStep(s,route[0]),null);
        assert.deepEqual(starHint(s),[]);
    });
}

test('Every level can be lost by spending turns away from its targets, then reopened',()=>{
    for(let level=1;level<=SKIES.length;level++){
        const start=freeze(openStar(level));
        let s=start;
        while(s.status==='play'){
            const available=pairs(s);
            const path=available.find(p=>p.every(i=>!s.stars.includes(i)))||available[0];
            s=starStep(s,path).state;
        }
        assert.deepEqual([s.moves,s.status],[0,'lost']);
        assert.ok(s.stars.length>0);
        assert.deepEqual(reload(s),s);
        assert.equal(starStep(s,routes[level-1][0]),null);
        assert.deepEqual(starHint(s),[]);
        assert.deepEqual(openStar(level),start);
    }
});

test('Loading replays legal moves and rejects corrupt, forged and mismatched saves',()=>{
    const path=routes[15][0].slice(),s=starStep(openStar(16),path).state;
    path[0]=29;
    assert.deepEqual(s.history,[routes[15][0]]);
    const copy=restoreStar(s);
    assert.deepEqual(copy,s);
    for(const key of ['board','stars','ice','comets','history'])assert.notEqual(copy[key],s[key]);
    assert.notEqual(copy.history[0],s.history[0]);
    for(const bad of [null,false,[],{},'not a save',undefined])assert.equal(restoreStar(bad),null);
    for(const changes of [
        {level:0},{level:17},{level:1.5},{level:19},{level:'16'},{moves:s.moves+1},
        {seed:s.seed+1},{score:s.score+1},{score:NaN},{status:'won'},{board:s.board.slice(1)},
        {board:[9,...s.board.slice(1)]},{stars:[]},{ice:[]},{comets:[7]},{history:[]},
        {history:null},{history:[[7,7]]},{history:[['2',7,8,12]]},{history:[[2,7,12,8]]},
        {history:[Array(31).fill(2)]},{history:Array(100).fill([0,1])},{history:[null]},
    ])assert.equal(restoreStar({...s,...changes}),null,JSON.stringify(changes));
});

test('A win on the final turn takes priority, otherwise exhaustion ends the round',()=>{
    const last=starStep({...openStar(1),moves:1,stars:[6]},[6,7]).state;
    assert.deepEqual([last.moves,last.status],[0,'won']);
    let s=openStar(1);
    for(const p of [[0,5],[1,5],[0,5],[3,9],[4,9],[5,10]])s=starStep(s,p).state;
    assert.deepEqual([s.moves,s.status,s.score],[0,'lost',300]);
    assert.deepEqual(s.stars,openStar(1).stars);
    assert.equal(starStep(s,[0,1]),null);
    assert.deepEqual(starHint(s),[]);
});

test('A dead board is repaired using a new drop, preserving all survivors',()=>{
    const board=Array.from({length:30},(_,i)=>1+(i%5)%2+2*(Math.floor(i/5)%2));
    board[1]=1;
    const m=starStep(freeze({...openStar(1),seed:0,board}),[0,1]);
    assert.equal(m.repaired,true);
    assert.equal(m.state.board[0],m.state.board[5]);
    assert.equal(m.state.board[1],2);
    assert.deepEqual(m.state.board.slice(2),board.slice(2));
    assert.ok(starStep(m.state,starHint(m.state)));
});

test('Mixed public routes retain one full board, one legal next move and valid slide origins',()=>{
    let seed=481,turns=0;
    function select(xs){
        seed=(Math.imul(seed,1103515245)+12345)>>>0;
        return xs[(seed>>>8)%xs.length];
    }
    for(let run=0;run<180;run++){
        let s=openStar(1+run%SKIES.length);
        while(s.status==='play'){
            const hint=starHint(freeze(s));
            assert.ok(starStep(s,hint));
            const available=pairs(s);
            const p=select([hint,select(available),select(available).reverse()]);
            const m=starStep(s,p);
            assert.equal(m.from.length,30);
            assert.equal(new Set(m.from).size,30);
            assert.equal(m.from.filter(i=>i<0).length,p.length-1);
            assert.equal(m.from[m.merged],p.at(-1));
            for(const [i,src] of m.from.entries()){
                assert.ok(src<=i);
                assert.equal((i-src)%COLS,0);
                const rank=m.state.board[i];
                assert.ok(Number.isInteger(rank)&&rank>=1&&rank<=8);
                if(src>=0&&i!==m.merged){
                    assert.ok(!p.includes(src));
                    assert.equal(rank,s.board[src]);
                }
            }
            assert.equal(m.state.moves,s.moves-1);
            assert.ok(m.state.stars.every(i=>s.stars.includes(i)&&(!p.includes(i)||s.ice.includes(i))));
            for(const key of ['ice','comets']){
                assert.ok(m.state[key].every(i=>s[key].includes(i)&&m.state.stars.includes(i)&&!p.includes(i)));
            }
            assert.deepEqual(reload(m.state),m.state);
            s=m.state;
            turns++;
        }
    }
    assert.ok(turns>1000);
});
