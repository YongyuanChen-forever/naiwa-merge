'use strict';
const {SlingCore,COURSES,ORIGIN,pull,forecast}=require('./SlingCore.ts');
function detail(level,shots) {
    const s=new SlingCore(level);
    for (const [x,y=115] of shots) {
        const to={x,y:ORIGIN.y-y};
        if(!s.strike(ORIGIN,to))break;
        while(s.moving)s.update(.1);
        console.log(level,x,y,s.last.map(h=>h.kind[0]+(h.wind?'!':'')+h.x+'/'+h.y).join(' '));
    }
    console.log('left:',s.pieces.filter(h=>!h.gone&&h.kind==='star').map(h=>[h.x,h.y]));
}
if(require.main===module)for(const arg of process.argv.slice(2)){
    const [level,...shots]=arg.split(' ');
    detail(+level,shots.map(a=>a.split(',').map(Number)));
}
module.exports=detail;
