// Independent of Cocos. The guide, hint and live shot all step the same model.
type Point = Readonly<{x:number; y:number}>;
export const ORIGIN = { x:0, y:-167 } as const;
export const FROG = 20, STAR = 20, FAN = 21, DRUM = 31, CRUST = 12;
export const SURGE=91, GATE=26;
const FOCUS_SECONDS=.85;
const STEP = 1/120, GRAVITY = 850, STRETCH = 111, TENSION = 7.43;

type Piece = Point & (
    { kind:'star'|'fan'|'drum'|'gate' } | { kind:'wafer'; width:number } | {kind:'exit';dir:-1|1}
);
export type Prop = Piece & { gone:boolean };
export type Aim = Point & { vx:number; vy:number; power:number };
export type Hit = Point & { kind:Piece['kind']; wind:boolean };
export type Preview = { path:Point[]; gusts:Point[][]; hits:Hit[]; stars:number };
type Course = {
    name:string; tip:string; shots:number; layout:Piece[];
    // Candidate pull vectors for the hint button, evaluated against the current field.
    guides:[number,number][];
    // The first vector opens a crucial gap. Most stars in shot one may trap later shots.
    opening?:boolean;
};
const star=(x:number,y:number):Piece=>({x,y,kind:'star'});
const fan=(x:number,y:number):Piece=>({x,y,kind:'fan'});
const drum=(x:number,y:number):Piece=>({x,y,kind:'drum'});
const wafer=(x:number,y:number,width:number):Piece=>({x,y,width,kind:'wafer'});
const gate=(x:number,y:number):Piece=>({x,y,kind:'gate'});
const exit=(x:number,y:number,dir:-1|1):Piece=>({x,y,kind:'exit',dir});

export const COURSES:readonly Course[] = [
    {name:'初次起飞',tip:'按住奶蛙往下拉，松手摘星',shots:3,
        layout:[star(0,13),star(0,192)],guides:[[0,-112]]},
    {name:'双子星',tip:'斜着拉，奶蛙会往反方向飞',shots:3,
        layout:[star(-76,48),star(-127,157),star(99,129)],guides:[[67,-112],[-56,-112]]},
    {name:'威化桥',tip:'撞碎威化会减速，再飞一次',shots:4,
        layout:[wafer(0,-7,180),star(0,81),star(0,205),star(123,125)],guides:[[0,-112],[-69,-112]]},
    {name:'风车接力',tip:'撞风车，风会沿十字方向吹',shots:3,
        layout:[fan(-86,52),fan(98,52),star(-86,183),star(98,183),star(98,-51),star(0,52),star(0,199)],
        guides:[[68,-112],[0,-112]]},
    {name:'云鼓回弹',tip:'擦过云鼓两侧，借力弹向星星',shots:3,
        layout:[drum(0,75),star(-78,34),star(78,34),star(-145,34),star(145,34)],
        guides:[[31,-112],[-31,-112]]},
    {name:'晴空乐队',tip:'打通威化桥，让风车接力',shots:4,
        layout:[drum(-87,0),drum(87,0),wafer(0,68,102),fan(0,178),fan(-112,178),fan(112,178),
            star(-112,89),star(112,89),star(-58,178),star(58,178),star(-147,-36),star(147,-36)],
        guides:[[0,-112],[125,-75],[-125,-75]]},
    {name:'彩虹星门',tip:'飞进蓝门，从粉门加速飞出',shots:3,
        layout:[gate(-56,2),exit(-131,127,1),star(-63,160),star(8,176),star(81,177),star(150,159),star(111,20)],
        guides:[[70,-112],[-118,-103]]},
    {name:'穿云信使',tip:'穿过蓝门，触发两座风车',shots:2,
        layout:[gate(95,34),exit(138,109,-1),star(55,145),fan(-46,157),fan(-46,-25),
            star(-139,157),star(-46,62),star(44,-25),star(-140,-25),star(-140,61)],
        guides:[[-89,-112],[102,-112]]},
    {name:'星河隧道',tip:'穿过威化桥，跃进蓝门',shots:3,
        layout:[gate(0,88),wafer(0,-10,115),exit(-143,157,1),fan(123,198),star(-74,187),star(27,206),
            star(123,116),star(123,37),drum(-103,49),star(-145,-41),star(55,93)],
        guides:[[0,-112],[156,-80],[-34,-112]]},
    {name:'云端跳板',tip:'从粉门借力，撞鼓再弹跳',shots:3,
        layout:[gate(-108,40),exit(-143,82,1),drum(60,158),star(-75,113),star(-7,133),star(0,37),
            star(128,62),star(143,-10),star(-110,-51),star(46,-29)],
        guides:[[96,-112],[0,-112],[-124,-112],[139,-79]]},
    {name:'风的回廊',tip:'撞碎威化，让风沿两侧传播',shots:3,
        layout:[gate(0,76),exit(143,160,-1),fan(-128,199),fan(-128,-33),fan(127,-33),
            wafer(0,-33,96),star(70,198),star(-18,209),star(-128,105),star(-128,37),
            star(127,59),star(-70,-33),star(70,-33),star(65,114),star(-60,124)],
        guides:[[0,-112],[44,-112],[-44,-112],[153,-76],[-153,-76]]},
    {name:'银河礼炮',tip:'飞进蓝门，点按摘下散星',shots:3,
        layout:[gate(0,125),exit(-147,160,1),wafer(0,48,88),drum(-83,-10),drum(83,-10),
            fan(137,182),fan(137,40),fan(-137,40),star(-75,196),star(7,202),star(76,199),
            star(137,110),star(143,-63),star(-143,-63),star(-137,105),star(72,108),star(-72,108)],
        guides:[[0,-112],[24,-93],[-24,-93],[160,-71],[-160,-71]]},
    {name:'双风回廊',tip:'两座风车接力，别漏掉底层星星',shots:3,
        layout:[fan(-82,55),fan(82,55),wafer(0,142,108),star(-129,176),star(0,204),star(129,176),
            star(-89,-24),star(0,8),star(89,-24)],guides:[[-55,-115],[55,-115],[0,-115]]},
    {name:'交错威化',tip:'分层击碎威化，再从缺口穿过',shots:4,
        layout:[wafer(-48,57,110),wafer(57,131,92),fan(-126,138),fan(133,-45),
            star(-133,198),star(-4,191),star(127,187),star(-134,-15),star(4,5),star(139,19)],
        guides:[[-30,-100],[45,-115],[-3,-115]]},
    {name:'云鼓转向',tip:'点亮右风车，再借鼓反弹',shots:2,
        layout:[drum(-76,89),drum(77,2),fan(132,149),star(-137,158),star(-7,155),star(129,207),
            star(127,72),star(-130,3),star(3,-42)],guides:[[-24,-115],[-48,-115]]},
    {name:'星门风暴',tip:'先走右侧，击碎威化再向左',shots:2,opening:true,
        layout:[gate(-64,69),exit(139,154,-1),fan(121,19),fan(-132,-19),wafer(0,145,98),
            star(-138,195),star(-37,205),star(72,185),star(130,84),star(18,23),star(-137,-85)],
        guides:[[-30,-115],[21,-115]]},
    {name:'星浪拆桥',tip:'先摘右侧星，再让风车接力',shots:2,opening:true,
        layout:[wafer(0,-34,82),fan(0,85),drum(-145,155),
            star(0,24),star(0,145),star(0,209),
            star(-73,-8),star(-104,45),star(-153,85),
            star(73,-8),star(104,45),star(153,85)],
        guides:[[-93,-115],[15,-115]]},
    {name:'云海总决战',tip:'组合风车、星门和云鼓，规划每发',shots:4,
        layout:[gate(0,141),exit(-143,144,1),fan(127,61),fan(-127,10),wafer(0,73,94),
            drum(-78,-77),drum(75,-69),star(-143,208),star(-46,203),star(49,205),star(143,199),
            star(-137,79),star(130,125),star(-143,-52),star(0,-106),star(141,-59)],
        guides:[[-36,-115],[21,-112],[-21,-115]]},
    {name:'剪刀双翼',tip:'穿过狭缝，再向两侧点亮风车',shots:3,
        layout:[fan(-140,71),fan(140,135),drum(-138,-68),drum(138,-68),wafer(0,118,70),
            star(-140,1),star(-140,196),star(-69,76),star(0,178),star(70,140),
            star(140,205),star(140,23),star(0,-44)],guides:[[-60,-115],[84,-115],[-6,-115]]},
    {name:'鼓面折返',tip:'瞄准蓝门，借鼓面折向下层',shots:2,
        layout:[gate(-90,28),exit(-139,95,1),drum(55,175),fan(0,44),fan(135,44),
            star(-143,-33),star(-86,-84),star(-70,135),star(-7,148),star(0,-43),star(73,44),star(135,128),star(135,-44)],
        guides:[[75,-115],[153,-115]]},
    {name:'左岸信差',tip:'左路破桥，右路穿门搭上横风',shots:2,
        layout:[wafer(-94,16,127),gate(87,23),exit(-144,154,1),fan(137,176),fan(-103,83),
            drum(29,77),star(-135,-65),star(-38,-33),star(-36,89),star(-78,188),star(0,205),star(72,197),
            star(139,96),star(142,-52),star(28,-8)],guides:[[-75,-115],[36,-115]]},
    {name:'双层风锁',tip:'拆开两层威化，风车就能接力',shots:2,
        layout:[fan(-133,-55),fan(-133,169),fan(126,169),fan(126,-55),
            wafer(-129,58,71),wafer(129,58,71),drum(0,97),
            star(-133,8),star(-133,107),star(-69,169),star(0,169),star(66,169),star(61,72),star(-61,72),
            star(126,107),star(126,8),star(62,-55),star(0,-55),star(-65,-55)],
        guides:[[30,-86],[-66,-115]]},
    {name:'星海合奏',tip:'先打通星门，再借两翼的风收尾',shots:3,opening:true,
        layout:[gate(0,124),exit(145,138,-1),wafer(0,49,103),drum(-100,-22),drum(100,-22),
            fan(-134,178),fan(145,17),wafer(-131,51,74),fan(-141,-73),
            star(-61,-83),star(-133,107),star(-70,179),star(0,193),star(76,173),star(147,201),
            star(148,74),star(146,-73),star(0,-76),star(-74,92),star(71,91)],
        guides:[[0,-115],[-27,-100],[57,-115]]}
];

export function pull(from:Point,to:Point):Aim|null{
    if(![from.x,from.y,to.x,to.y].every(Number.isFinite))return null;
    const down=from.y-to.y;
    if(down<16)return null;
    // Half sensitivity on the short axis for fine corrections on a phone.
    const x=(from.x-to.x)*.5;
    const length=Math.hypot(x,down);
    const gain=TENSION*Math.min(1,STRETCH/length);
    const vx=x*gain,vy=down*gain;
    if(!Number.isFinite(vx+vy))return null;
    return {x:ORIGIN.x-Math.min(158,Math.max(-158,2*vx/TENSION)),y:ORIGIN.y-vy/TENSION,
        vx,vy,power:Math.min(1,length/STRETCH)};
}

type Body = {x:number;y:number;vx:number;vy:number;alive:boolean};
class Flight {
    readonly frog:Body;
    readonly wind:Body[]=[];
    readonly hits:Hit[]=[];
    stars=0;
    ticks=0;
    surged=false;
    warped=false;
    focus=FOCUS_SECONDS;
    constructor(aim:Aim){
        this.frog={...ORIGIN,vx:aim.vx,vy:aim.vy,alive:true};
    }
    get active(){return this.frog.alive||this.wind.some(w=>w.alive);}
    pulse(pieces:Prop[]){
        if(!this.frog.alive||this.surged)return;
        this.surged=true;
        // A single shock wave wakes fans and cracks wafers, never teleports the frog.
        for(const p of pieces){
            if(p.gone||p.kind!=='fan'&&p.kind!=='star'&&p.kind!=='wafer')continue;
            if(Math.hypot(this.frog.x-p.x,this.frog.y-p.y)>SURGE)continue;
            this.contact(p,{x:p.x,y:p.y,vx:0,vy:0,alive:true},true,pieces);
        }
    }
    private contact(p:Prop,b:Body,wind:boolean,pieces:Prop[]){
        if(p.gone||p.kind==='exit'||wind&&p.kind==='drum')return;
        const dx=b.x-p.x,dy=b.y-p.y,r=wind?8:FROG;
        if(p.kind==='gate'){
            if(wind||this.warped||dx*dx+dy*dy>GATE*GATE)return;
            const out=pieces.find(q=>q.kind==='exit');
            if(out?.kind!=='exit')return;
            this.warped=true;
            b.x=out.x;b.y=out.y;b.vx=out.dir*520;b.vy=300;
            this.hits.push({x:p.x,y:p.y,kind:p.kind,wind},{x:b.x,y:b.y,kind:'exit',wind});
            return;
        }
        if(p.kind==='wafer'){
            const u=Math.max(0,Math.abs(dx)-p.width/2),v=Math.max(0,Math.abs(dy)-CRUST);
            if(u*u+v*v>r*r)return;
            if(wind)b.alive=false;
            else {b.vx*=.72;b.vy*=.72;}
        }else{
            const reach=r+(p.kind==='star'?STAR:p.kind==='fan'?FAN:DRUM);
            const dist=Math.hypot(dx,dy);
            if(dist>reach)return;
            if(p.kind==='drum'){
                // Resolve penetration before reflecting about the round drum's normal.
                const nx=dist?dx/dist:0,ny=dist?dy/dist:-1;
                b.x=p.x+nx*(reach+.05);b.y=p.y+ny*(reach+.05);
                const normal=b.vx*nx+b.vy*ny;
                if(normal>=0)return;
                const impulse=-normal+Math.max(375,-normal*.98);
                b.vx+=impulse*nx;b.vy+=impulse*ny;
            }else if(p.kind==='fan'){
                for(const side of [-1,1]){
                    this.wind.push({x:p.x,y:p.y,vx:side*460,vy:0,alive:true});
                    this.wind.push({x:p.x,y:p.y,vx:0,vy:side*460,alive:true});
                }
            }else this.stars++;
        }
        if(p.kind!=='drum')p.gone=true;
        this.hits.push({x:p.x,y:p.y,kind:p.kind,wind});
    }
    private advance(b:Body,wind:boolean,pieces:Prop[]){
        if(!b.alive)return;
        if(!wind)b.vy-=GRAVITY*STEP;
        b.x+=b.vx*STEP;b.y+=b.vy*STEP;
        if(Math.abs(b.x)>210||b.y>251||b.y<ORIGIN.y-58||this.ticks>360){b.alive=false;return;}
        for(const p of pieces){
            this.contact(p,b,wind,pieces);
            if(!b.alive)break;
        }
    }
    step(pieces:Prop[]){
        this.ticks++;
        // Gusts created on this tick first move on the next tick.
        const n=this.wind.length;
        this.advance(this.frog,false,pieces);
        for(let i=0;i<n;i++)this.advance(this.wind[i],true,pieces);
    }
}

export function forecast(pieces:readonly Prop[],aim:Aim):Preview{
    const snapshot=pieces.map(p=>({...p})),flight=new Flight(aim);
    const path:Point[]=[],gusts:Point[][]=[];
    const remaining=snapshot.filter(p=>p.kind==='star'&&!p.gone).length;
    while(flight.active&&flight.stars<remaining){
        if(flight.frog.alive&&flight.ticks%3===0)path.push({x:flight.frog.x,y:flight.frog.y});
        flight.wind.forEach((w,i)=>{
            if(!gusts[i])gusts[i]=[{x:w.x,y:w.y}];
            else if(w.alive)gusts[i][1]={x:w.x,y:w.y};
        });
        flight.step(snapshot);
    }
    return {path,gusts,hits:flight.hits,stars:flight.stars};
}

export class SlingCore {
    readonly level:number;
    readonly course:Course;
    readonly pieces:Prop[];
    readonly goal:number;
    shots=0;
    count=0;
    best=0;
    last:Hit[]=[];
    status:'play'|'won'|'lost'='play';
    private time=0;
    private flight:Flight|null=null;

    constructor(level=1){
        this.level=Number.isInteger(level)&&level>=1&&level<=COURSES.length?level:1;
        this.course=COURSES[this.level-1];
        this.pieces=this.course.layout.map(p=>({...p,gone:false}));
        this.goal=this.pieces.filter(p=>p.kind==='star').length;
    }
    get remaining(){return this.course.shots-this.shots;}
    get moving(){return !!this.flight;}
    get frog(){return this.flight?.frog;}
    get wind(){return this.flight?.wind;}
    get charged(){return this.level>=2&&!!this.flight?.frog.alive&&!this.flight.surged;}
    get focus(){return this.charged&&this.flight?this.flight.focus/FOCUS_SECONDS:0;}
    surge(){
        const f=this.flight;
        if(!f||!this.charged)return false;
        const before=f.stars;
        f.pulse(this.pieces);
        this.count+=f.stars-before;
        this.finish(f);
        return true;
    }
    strike(from:Point,to:Point):boolean{
        if(this.moving||this.status!=='play')return false;
        const aim=pull(from,to);
        if(!aim)return false;
        this.flight=new Flight(aim);this.last=this.flight.hits;
        this.shots++;this.time=0;
        return true;
    }
    update(dt:number,holding=false){
        const f=this.flight;
        if(!f||!(dt>0)||!Number.isFinite(dt))return;
        // One bounded slow-motion budget per flight. Regripping cannot refill it.
        const delta=Math.min(.1,dt);
        const held=holding&&this.charged?Math.min(delta,f.focus):0;
        f.focus-=held;
        this.time+=delta-.72*held;
        while(this.time>=STEP&&f.active){
            this.time-=STEP;
            const before=f.stars;
            f.step(this.pieces);
            this.count+=f.stars-before;
            if(this.count===this.goal)break;
        }
        this.finish(f);
    }
    private finish(f:Flight){
        if(this.count===this.goal||!f.active){
            this.best=Math.max(this.best,f.stars);
            if(this.count===this.goal)this.status='won';
            else if(!this.remaining)this.status='lost';
            this.flight=null;
        }
    }
    hint():Point|null{
        if(this.moving||this.status!=='play')return null;
        let choice:Point|null=null,weight=0;
        for(const [dx,dy] of this.course.guides){
            const to={x:ORIGIN.x+dx,y:ORIGIN.y+dy},aim=pull(ORIGIN,to);
            if(!aim)continue;
            const f=forecast(this.pieces,aim);
            const score=f.stars*10+f.hits.filter(h=>h.kind==='wafer').length;
            if(score>0&&this.course.opening&&!this.pieces.some(p=>p.gone))return to;
            if(score>weight){choice=to;weight=score;}
        }
        return choice;
    }
}
