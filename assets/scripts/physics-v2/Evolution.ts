// B2 progression has its own draw stream: opening the picker never changes the refill sequence.
export const ALL = ['spring','magnet','twin','blast','combo','guard'] as const;
export type Skill = typeof ALL[number];
export const SKILLS:Record<Skill,{name:string;short:string;detail:string}>={
    spring:{name:'弹力奶蛙',short:'弹力',detail:'反弹保留全部撞墙速度，多预判一面墙'},
    magnet:{name:'磁力奶蛙',short:'磁力',detail:'移动时靠近同级伙伴，会被轻轻吸过去'},
    twin:{name:'分身奶蛙',short:'分身',detail:'每5次弹射追加临时分身，最高四级'},
    blast:{name:'爆笑冲击',short:'冲击',detail:'合出五级及以上角色，震开附近伙伴'},
    combo:{name:'连锁大师',short:'连锁',detail:'同一手从第2次合成起，合成分数加50%'},
    guard:{name:'幸运奶蛙',short:'幸运',detail:'免去下一次失误扣心，本局限一次'},
};
export const FLOW_COST=3, FIRST_PICK=3, PICK_GAP=5, LIMIT=4;
export const GATE_R=30;
const CENTER=[{x:0,y:0}], DOUBLE=[{x:-81,y:49},{x:81,y:-49}], NONE:typeof CENTER=[];
export const STAGES=[
    ['清凉池','撞墙后合成，得分翻倍'],
    ['黄金岸','撞过金色池岸再合成，得分三倍'],
    ['加速圈','经过光圈提速35%，每只每手限一次'],
    ['明星挑战','合成带星伙伴，额外得300分并回1心'],
    ['双环竞速','双环加速35%，每只每手限一次'],
    ['烟花派对','反弹三倍、双环加速、明星奖励同时开启'],
] as const;

export class Evolution {
    readonly owned:Skill[]=[];
    readonly options:Skill[]=[];
    charge=0;
    stage=0;
    nextPick=FIRST_PICK;
    guardLeft=false;
    twinIn=5;
    private seed:number;
    constructor(seed:number){this.seed=(seed^0x64718aab)>>>0;}
    has(key:Skill){return this.owned.includes(key);}
    get full(){return this.charge===FLOW_COST;}
    get complete(){return this.owned.length>=LIMIT;}
    get triple(){return this.stage===1||this.stage===5;}
    get gates(){return this.stage===2?CENTER:this.stage>=4?DOUBLE:NONE;}
    get star(){return this.stage===3||this.stage===5;}
    get readyTwin(){return this.has('twin')&&this.twinIn===1;}
    get label(){return STAGES[this.stage][0];}
    get description(){return STAGES[this.stage][1];}
    choose(id:Skill){
        if(this.complete||this.has(id)||!this.options.includes(id))return false;
        this.owned.push(id);
        this.options.length=0;
        if(id==='guard')this.guardLeft=true;
        return true;
    }
    finish(shots:number,chain:number,laughs:number,flow:boolean,alive:boolean){
        if(!flow){
            this.charge=Math.min(FLOW_COST,this.charge+Math.max(1,chain));
            if(this.has('twin'))this.twinIn=this.twinIn>1?this.twinIn-1:5;
        }
        this.stage=laughs===0?0:(laughs-1)%5+1;
        if(!alive||this.options.length||this.complete)return;
        if(shots<this.nextPick&&(this.owned.length>0||!laughs))return;
        const available=ALL.filter(id=>!this.has(id));
        while(this.options.length<3){
            this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;
            const at=Math.floor(this.seed/4294967296*available.length);
            this.options.push(available.splice(at,1)[0]);
        }
        this.nextPick=shots+PICK_GAP;
    }
}
