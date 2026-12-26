'use strict';
// Offline route finder. A candidate must give identical surviving objects across a
// square of independent x/y touch offsets, including every interior integer point.
const {SlingCore,COURSES,ORIGIN,pull,forecast}=require('./SlingCore.ts');
const id=h=>[h.kind,h.x,h.y].join('/');
const key=pieces=>pieces.map(p=>p.gone?'1':'0').join('');
function options(pieces,reach=3) {
    const memo=new Map(), results=new Map();
    const src=key(pieces);
    function see(x,y){
        const n=(x+200)*256+y;
        if(memo.has(n))return memo.get(n);
        const f=forecast(pieces,pull(ORIGIN,{x,y:ORIGIN.y-y}));
        const touches=new Set(f.hits.filter(h=>h.kind==='star'||h.kind==='fan'||h.kind==='wafer').map(id));
        const sig=touches.size?pieces.map(p=>p.gone||touches.has(id(p))?'1':'0').join(''):src;
        const item={sig,score:f.stars*10+f.hits.filter(h=>h.kind==='wafer').length,hits:f.hits.map(h=>h.kind[0]+(h.wind?'!':'')).join('')};
        memo.set(n,item);
        return item;
    }
    // Prefer fully stretched shots for repeatability, then consider weaker releases.
    const downs=[115,112,109,105,100,96,91,86,81,76,71,66,61,56,51];
    for(const down of downs)for(let x=-153;x<=153;x+=3){
        const opt=see(x,down);
        if(opt.sig===src||!opt.score)continue;
        const old=results.get(opt.sig);
        if(old?.margin>=8)continue;
        let margin=0;
        outer:for(let r=1;r<=8;r++){
            for(let d=-r;d<=r;d++){
                if(see(x+d,down+r).sig!==opt.sig||see(x+d,down-r).sig!==opt.sig||
                    see(x+r,down+d).sig!==opt.sig||see(x-r,down+d).sig!==opt.sig)break outer;
            }
            margin=r;
        }
        if(margin>=reach&&(!old||old.margin<margin))results.set(opt.sig,{...opt,margin,pull:[x,-down]});
    }
    return [...results.values()].sort((a,b)=>b.score-a.score||b.margin-a.margin);
}
function solve(level,reach=3){
    const s=new SlingCore(level),max=s.course.shots;
    const seen=new Map();
    function walk(pieces,route) {
        if(pieces.every(p=>p.kind!=='star'||p.gone))return route;
        if(route.length>=max)return;
        const k=key(pieces);
        if(seen.has(k)&&seen.get(k)<=route.length)return;
        seen.set(k,route.length);
        const opts=options(pieces,reach);
        if(!route.length)console.log('initial',level,opts.map(o=>o.pull+' '+o.margin+' '+o.hits));
        for(const o of opts){
            const next=pieces.map((p,i)=>({...p,gone:o.sig[i]==='1'}));
            const win=walk(next,[...route,o]);
            if(win)return win;
        }
    }
    const r=walk(s.pieces,[]);
    console.log('solve',level,seen.size,r&&JSON.stringify(r.map(o=>o.pull)),r&&r.map(o=>[o.margin,o.hits]));
    if(r){
        const guides=s.course.guides;s.course.guides=r.map(o=>o.pull);
        const shots=[];while(s.status==='play'){
            const to=s.hint();if(!to)break;shots.push([to.x,to.y-ORIGIN.y]);
            s.strike(ORIGIN,to);while(s.moving)s.update(.1);
        }
        console.log('hint',s.status,s.best,JSON.stringify(shots));s.course.guides=guides;
    }
}
if(require.main===module)for(const l of process.argv.slice(2))solve(+l);
module.exports={solve,options};
