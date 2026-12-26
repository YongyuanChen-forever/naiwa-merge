import type { FruitRank } from './model/FruitRules';

export const COLS=5, ROWS=6;

interface Sky {
    readonly name:string;
    readonly moves:number;
    readonly stars:readonly number[];
    readonly lines:readonly number[];
    readonly ice:readonly number[];
    readonly comets:readonly number[];
    readonly rows:readonly string[];
}

// Trace a constellation in chart order. A return to a joint in the drawing
// does not create another objective. This order also breaks four-link ties.
function sky(name:string,moves:number,lines:number[],rows:string[],ice:number[]=[],comets:number[]=[]):Sky {
    return {name,moves,stars:Array.from(new Set(lines)),lines,rows,ice,comets};
}

export const SKIES:readonly Sky[]=[
    {name:'纸鸢座',moves:6,stars:[2,8,12,6,21],lines:[2,8,12,6,2,12,21],ice:[],comets:[],
        rows:['12423','13342','42132','31234','34243','12123']},
    {name:'仙后座',moves:6,stars:[5,16,7,18,9],lines:[5,16,7,18,9],ice:[],comets:[],
        rows:['41334','14314','32142','43132','44241','12231']},
    {name:'北斗七星',moves:7,stars:[0,1,6,12,14,24,22],lines:[0,1,6,12,14,24,22,12],ice:[],comets:[],
        rows:['11241','22341','41144','24413','41214','33131']},
    sky('弯月座',7,[3,1,5,10,16,18,14,12,7,3],
        ['31322','21512','55321','13135','11255','33252']),
    sky('帆船座',8,[2,7,12,10,2,14,12,17,15,21,23,19,17],
        ['64631','43611','64346','16143','43146','31313']),
    sky('飞燕座',8,[2,7,12,5,10,16,17,18,14,9,12,17,21,17,23],
        ['12543','15531','21424','55322','23444','11353']),
    // Frozen stars need two different turns.
    sky('初霜座',7,[1,7,3,7,12,16,12,18,12,17,22],
        ['35444','45534','23225','23542','22545','32333'], [7]),
    sky('冰铃座',8,[2,7,11,16,20,22,27,22,24,18,13,7],
        ['46262','14264','61421','24161','16621','14242'], [11,13]),
    sky('雪松座',9,[2,10,11,15,16,20,22,27,22,24,18,19,13,14,2],
        ['51236','22335','62611','56135','61326','51325'], [2,16,18]),
    sky('霜花座',8,[2,12,22,12,10,12,14,12,6,12,18,12,8,12,16],
        ['26472','77774','26463','22327','33363','46446'], [6,8,16,18]),
    sky('飞鱼座',9,[1,7,3,8,12,14,18,22,16,10,12,6,1],
        ['43547','53754','75775','71114','35334','14113'], [7,12,18,16,22]),
    sky('冰晶冠',9,[10,0,6,2,8,4,14,18,16,10,12,14,12,17,12,2],
        ['52233','32765','65637','67372','65726','23557'], [6,2,8,16,18]),
    // Comets light a whole row. Mix them with frost from the next sky.
    sky('流星雨',8,[3,7,11,15,17,19,23,27,21,15,21,17,13,9,7,5,11],
        ['65356','53344','46451','56113','33654','16411'], [], [17,7]),
    sky('追光箭',8,[0,1,6,12,16,15,27,19,18,12,8,3,4,0],
        ['32332','77676','12717','36621','16732','61321'], [6,18], [8,16]),
    sky('霓虹桥',9,[20,10,6,2,8,14,24,19,18,13,7,11,16,15,20],
        ['86811','61662','82281','64484','46124','24281'], [2,11,13], [7,18]),
    sky('天鹅座',9,[0,6,7,2,3,8,7,12,18,14,9,13,12,11,5,10,16,22,18],
        ['68625','33663','83683','22825','65838','52552'], [6,8,16,18], [7,12]),
    sky('星轨环',10,[1,3,9,14,19,23,21,15,10,5,1,6,12,18,23,21,16,12,8,3],
        ['75334','48238','47487','25352','58772','25843'], [1,3,6,18,12], [5,19]),
    sky('奶蛙座',10,[0,1,7,3,4,9,14,19,23,21,15,10,5,0,6,5,10,16,18,14,9,8,4],
        ['63363','18787','88657','71565','61817','53513'], [0,4,6,8,16,18], [1,7,15]),
];

// Each new sky replenishes its own cast. Sorted order preserves the seeded
// drops in the three original skies, whose starting ranks were all 1–4.
const casts=SKIES.map(s=>Array.from(new Set(s.rows.join('').split('').map(n=>Number(n) as FruitRank))).sort());

export interface StarState {
    readonly level:number;
    readonly board:readonly FruitRank[];
    readonly stars:readonly number[];
    readonly ice:readonly number[];
    readonly comets:readonly number[];
    readonly history:readonly (readonly number[])[];
    readonly moves:number;
    readonly score:number;
    readonly seed:number;
    readonly status:'play'|'won'|'lost';
}

export function openStar(level=1):StarState {
    const sky=SKIES[level-1];
    if(!sky)throw new RangeError('Unknown constellation');
    return {level,board:sky.rows.join('').split('').map(n=>Number(n) as FruitRank),
        stars:sky.stars.slice(),ice:sky.ice.slice(),comets:sky.comets.slice(),history:[],
        moves:sky.moves,score:0,seed:level*719,status:'play'};
}

// Only accept a snapshot that can be reproduced by legal, bounded strokes.
// Return the replayed copy, so no mutable arrays from storage escape.
export function restoreStar(value:unknown):StarState|null {
    if(!value||typeof value!=='object')return null;
    const data=value as Record<string,unknown>;
    const {level,history}=data;
    if(typeof level!=='number'||!Number.isInteger(level)||level<1||level>SKIES.length)return null;
    let state=openStar(level);
    if(!Array.isArray(history)||history.length>state.moves)return null;
    for(const path of history){
        if(!Array.isArray(path)||path.length>COLS*ROWS||!path.every(Number.isInteger))return null;
        const step=starStep(state,path);
        if(!step)return null;
        state=step.state;
    }
    for(const k of ['moves','score','seed','status'] as const)if(data[k]!==state[k])return null;
    for(const k of ['board','stars','ice','comets'] as const){
        const xs=data[k];
        if(!Array.isArray(xs)||xs.length!==state[k].length||state[k].some((v,i)=>v!==xs[i]))return null;
    }
    return state;
}

function adjacent(a:number,b:number){
    return a!==b && Math.abs(a%COLS-b%COLS)<=1 && Math.abs(Math.floor(a/COLS)-Math.floor(b/COLS))<=1;
}
const around=Array.from({length:ROWS*COLS},(_,i)=>
    Array.from({length:ROWS*COLS},(_,j)=>j).filter(j=>adjacent(i,j)));

// A stroke may undo one edge by retracing it. A submitted path must be simple.
export function link(board:StarState['board'],path:readonly number[],i:number):readonly number[]{
    if(!Number.isInteger(i)||i<0||i>=board.length)return path;
    if(path.length===0)return [i];
    if(i===path[path.length-2])return path.slice(0,-1);
    if(board[i]!==board[path[0]]||!adjacent(path[path.length-1],i)||path.includes(i))return path;
    return [...path,i];
}

export function forecast(s:StarState,path:readonly number[]){
    // A sweep uses fixed board coordinates before gravity. Hits from the
    // stroke, a sweep and the extra star can break at most one layer each.
    const swept=s.comets.filter(i=>path.includes(i));
    const hit=(i:number)=>path.includes(i)||swept.some(j=>Math.floor(i/COLS)===Math.floor(j/COLS));
    const extra=path.length>=4?s.stars.find(i=>!hit(i)):undefined;
    const bonus=extra!==undefined;
    if(extra!==undefined&&s.comets.includes(extra))swept.push(extra);
    const touched=(i:number)=>i===extra||hit(i);
    const thawed=s.ice.filter(touched);
    const ice=s.ice.filter(i=>!touched(i));
    const comets=s.comets.filter(i=>!touched(i));
    const stars=s.stars.filter(i=>s.ice.includes(i)||!touched(i));
    const lit=s.stars.length-stars.length;
    const rank=Math.min(8,s.board[path[0]]+1) as FruitRank;
    const points=path.length*path.length*5*s.board[path[0]]+lit*50+thawed.length*25;
    return {stars,ice,comets,lit,bonus,rank,points,thawed,swept};
}

export interface StarStep {
    readonly state:StarState;
    readonly points:number;
    readonly merged:number;
    // Destination to source mapping. Negative source indices are new drops.
    readonly from:readonly number[];
    readonly repaired:boolean;
}

export function starStep(s:StarState,path:readonly number[]):StarStep|null{
    if(s.status!=='play'||path.length<2||path.length>s.board.length)return null;
    let checked:readonly number[]=[];
    for(const i of path)checked=link(s.board,checked,i);
    if(checked.length!==path.length)return null;
    const {stars,ice,comets,rank,points}=forecast(s,path),end=path[path.length-1];
    const cast=casts[s.level-1];
    const from:number[]=[],board:FruitRank[]=[];
    let seed=s.seed,merged=end;
    for(let x=0;x<COLS;x++){
        let dest=(ROWS-1)*COLS+x;
        for(let i=dest;i>=0;i-=COLS){
            if(i!==end&&path.includes(i))continue;
            if(i===end)merged=dest;
            board[dest]=i===end?rank:s.board[i];
            from[dest]=i;
            dest-=COLS;
        }
        for(let spawn=x-COLS;dest>=0;dest-=COLS,spawn-=COLS){
            seed=(Math.imul(1664525,seed)+1013904223)>>>0;
            board[dest]=cast[Math.floor(seed*cast.length/4294967296)];
            from[dest]=spawn;
        }
    }
    // If no adjacent pair survived, change only a newly spawned tile.
    const repaired=!board.some((r,i)=>around[i].some(j=>board[j]===r));
    if(repaired){
        const fresh=from.findIndex(i=>i<0);
        board[fresh]=board[fresh+COLS];
    }
    const moves=s.moves-1;
    return {from,merged,points,repaired,state:{level:s.level,board,stars,ice,comets,moves,seed,score:s.score+points,
        history:[...s.history,path.slice()],
        status:!stars.length?'won':moves===0?'lost':'play'}};
}

// Short, local suggestions, even after a detour. Count thawing and comets
// using exactly the same pre-gravity preview the player sees while dragging.
export function starHint(s:StarState):number[]{
    if(s.status!=='play')return [];
    let best:number[]=[],value=0;
    function tryPath(path:number[]){
        const n=path.length,i=path[n-1];
        if(n>=2){
            const f=forecast(s,path);
            const gain=f.lit+f.thawed.length;
            const v=gain*20+n+(s.level>3&&!f.bonus?5:0);
            if(v>value){best=path;value=v;}
        }
        if(n<(s.level>3?5:4))for(const j of around[i]){
            if(s.board[j]===s.board[i]&&!path.includes(j))tryPath([...path,j]);
        }
    }
    for(let i=0;i<s.board.length;i++)tryPath([i]);
    return best;
}
