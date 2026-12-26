import { Graphics, Label, Node, UITransform } from 'cc';
import { fillBox, paint, title, uiNode } from '../render/UIPrimitives';
import { SKILLS } from './Evolution';
import type { Skill } from './Evolution';

const INK='#164E46', TEAL='#12786C', PAPER='#FFF5D9', IVORY='#FFFEF5', GOLD='#FFDB70';
const ROWS=[101,-8,-117] as const;
const COLORS:Record<Skill,readonly [string,string,string]>={
    spring:['#9CEBD2','#118165','#F2FFF3'],
    magnet:['#B9E4FF','#256AA7','#ECF7FF'],
    twin:['#FFE297','#A35A18','#FFF7DD'],
    blast:['#FFC1A0','#BE4830','#FFF0E2'],
    combo:['#DCD0FF','#7350AB','#F6F1FF'],
    guard:['#FFAFC1','#AA3D5C','#FFF0F3'],
};
function dot(g:Graphics,x:number,y:number,r:number,c:string){
    g.fillColor=paint(c);g.circle(x,y,r);g.fill();
}
function star(g:Graphics,x:number,y:number,r:number,c:string){
    g.fillColor=paint(c);
    g.moveTo(x,y+r);g.lineTo(x+r*.22,y+r*.22);g.lineTo(x+.85*r,y);
    g.lineTo(x+r*.22,y-r*.22);g.lineTo(x,y-r);g.lineTo(x-r*.22,y-r*.22);
    g.lineTo(x-.85*r,y);g.lineTo(x-r*.22,y+r*.22);g.close();g.fill();
}
function strip(g:Graphics,x:number,y:number,w:number,h:number,r:number,c:string,shadow:string) {
    fillBox(g,x,y-3,w,h,r,shadow);
    fillBox(g,x,y,w,h,r,c);
}

/** Icons share one local 48-unit grid, including the rim. No extra nodes per icon. */
export function drawSkill(g:Graphics,id:Skill,x:number,y:number,r:number):void {
    if(!(r>0))return;
    const k=r/24,[bg,ink]=COLORS[id];
    const ball=(a:number,b:number,s:number,c:string)=>dot(g,x+a*k,y+b*k,s*k,c);
    const shine=(a:number,b:number,s:number)=>star(g,x+a*k,y+b*k,s*k,IVORY);
    const line=(w:number,c:string,...coords:number[])=>{
        g.lineWidth=w*k;g.strokeColor=paint(c);
        g.moveTo(x+coords[0]*k,y+coords[1]*k);
        for(let i=2;i<coords.length;i+=2)g.lineTo(x+coords[i]*k,y+coords[i+1]*k);
        g.stroke();
    };
    const cap=g.lineCap,join=g.lineJoin,width=g.lineWidth;
    g.lineCap=Graphics.LineCap.ROUND;g.lineJoin=Graphics.LineJoin.ROUND;
    ball(0,0,24,ink);ball(0,.8,22.2,bg);
    switch(id){
        case 'spring':
            line(4,ink,-11,-13,11,-13);
            line(3.1,ink,-5,-12,9,-7,-9,-3,7,1);
            ball(-2,9,8.6,ink);ball(-2,9,6.4,IVORY);ball(-.8,8,4.2,'#FFB738');
            shine(11,9,4);
            break;
        case 'magnet':
            for(const [w,c] of [[12,ink],[7.3,'#EC5963']] as const){
                g.lineWidth=w*k;g.strokeColor=paint(c);
                g.moveTo(x-9*k,y+9*k);g.lineTo(x-9*k,y-3*k);
                g.bezierCurveTo(x-9*k,y-16*k,x+9*k,y-16*k,x+9*k,y-3*k);
                g.lineTo(x+9*k,y+9*k);g.stroke();
            }
            for(const s of [-9,9])line(7.3,IVORY,s,6,s,9);
            star(g,x,y+9*k,4*k,ink);
            break;
        case 'twin':
            line(2.7,ink,-15,9,-9,9);line(2.7,ink,-11,14,-5,14);
            ball(6,5,10.8,ink);ball(6,5,8.3,IVORY);
            ball(-6,-6,11,ink);ball(-6,-6,8.5,'#FFA638');
            for(const a of [-9,-3])ball(a,-5,1.5,ink);
            ball(-9,-1,1.7,IVORY);ball(4,7,2.8,bg);
            break;
        case 'blast':
            for(const [size,c] of [[18,ink],[12,GOLD]] as const){
                g.fillColor=paint(c);
                for(let i=0;i<16;i++){
                    const a=i*Math.PI/8,d=k*size*(i%2?.54:1);
                    if(i===0)g.moveTo(x+d,y);else g.lineTo(x+d*Math.cos(a),y+d*Math.sin(a));
                }
                g.close();g.fill();
            }
            shine(0,0,6);
            break;
        case 'combo':
            for(const a of [-6,6]){
                ball(a,a,10,ink);ball(a,a,6,bg);
            }
            line(4,ink,-6,-6,6,6);shine(-10,10,5);shine(10,-10,4);
            break;
        case 'guard':
            g.fillColor=paint(ink);g.moveTo(x,y+16*k);
            g.lineTo(x+13*k,y+10*k);
            g.quadraticCurveTo(x+14*k,y-10*k,x,y-17*k);
            g.quadraticCurveTo(x-14*k,y-10*k,x-13*k,y+10*k);
            g.close();g.fill();
            g.fillColor=paint(IVORY);g.moveTo(x,y-8*k);
            g.bezierCurveTo(x-16*k,y+4*k,x-5*k,y+11*k,x,y+5*k);
            g.bezierCurveTo(x+5*k,y+11*k,x+16*k,y+4*k,x,y-8*k);g.fill();
            break;
    }
    g.lineCap=cap;g.lineJoin=join;g.lineWidth=width;
}

// Keep numerals, punctuation and short clauses together on the two lines.
function splitDetail(s:string):string[] {
    if(s.length<=13)return [s];
    for(const mark of ['，','、','。']){
        const at=s.indexOf(mark);
        if(at>=4&&at<14&&s.length-at<=15)return [s.slice(0,at+1),s.slice(at+1)];
    }
    let cut=Math.ceil(s.length/2);
    while(cut<s.length&&/[，。！？、%）]/.test(s[cut]))cut++;
    if(cut>1&&/[0-9]/.test(s[cut-1]))cut--;
    return [s.slice(0,cut),s.slice(cut)];
}

export class EvolutionPanel {
    private readonly host:Node;
    private readonly g:Graphics;
    private readonly labels:Label[]=[];
    private count=0;
    private options:readonly Skill[]=[];
    private book=false;
    constructor(root:Node){
        this.host=uiNode(root,'PoolEvolution');
        this.g=this.host.addComponent(Graphics);
        this.host.active=false;
    }
    get visible():boolean {return this.host.active;}
    close():void {this.host.active=false;this.options=[];}
    private word(value:string,x:number,y:number,w:number,size:number,c:string,bold=true,left=false){
        let l=this.labels[this.count];
        if(!l){
            l=title(this.host,'SkillLabel'+this.count,'',w,size,c);
            this.labels.push(l);
        }
        this.count++;
        l.node.active=true;l.node.setPosition(x,y);
        l.string=value;l.fontSize=size;l.lineHeight=Math.ceil(size*1.16);l.isBold=bold;
        l.horizontalAlign=left?Label.HorizontalAlign.LEFT:Label.HorizontalAlign.CENTER;
        l.color=paint(c);l.enableWrapText=false;
        l.node.getComponent(UITransform)!.setContentSize(w,Math.ceil(size*1.31));
    }
    private frame(book:boolean){
        const g=this.g,h=book?278:266;
        this.host.active=true;
        this.book=book;
        this.count=0;
        for(const l of this.labels)l.node.active=false;
        g.clear();g.fillColor=paint('#0A4141',163);g.rect(-950,-1400,1900,2800);g.fill();
        strip(g,0,0,348,h*2,26,PAPER,'#C28751');
        fillBox(g,0,h-53,338,96,22,TEAL);
        for(const s of [-1,1]){
            star(g,102*s,h-37,8,GOLD);star(g,119*s,h-28,4,'#AFF4DF');
            for(const [x,y,r] of [[143,61,7],[151,43,3],[129,72,4]]){
                dot(g,s*x,h-y,r,'#45AB95');dot(g,s*x-r*.3,h-y+r*.32,r*.32,'#BEF6E0');
            }
        }
        this.word(book?'本局技能':'技能三选一',0,h-36,195,26,IVORY);
    }
    private row(id:Skill,y:number,pick:boolean,description?:string){
        const g=this.g, [bg,ink,pale]=COLORS[id],s=SKILLS[id],h=pick?96:72;
        strip(g,0,y,312,h,17,IVORY,'#E9CE99');
        fillBox(g,-115,y,71,h-8,14,pale);
        drawSkill(g,id,-115,y,pick?28:23);
        const text=splitDetail(description??s.detail);
        this.word(s.name,9,y+(pick?24:19),152,pick?20:17,ink,true,true);
        text.forEach((v,i)=>this.word(v,39,y+(pick?-14:-10)+(2*i-text.length+1)*(pick?-10:-8.5),212,pick?15:14,INK,false,true));
        if(pick){
            dot(g,129,y+24,12,bg);
            g.lineWidth=2.6;g.strokeColor=paint(ink);g.lineCap=Graphics.LineCap.ROUND;
            g.moveTo(127,y+29);g.lineTo(132,y+24);g.lineTo(127,y+19);g.stroke();
        }
    }
    showPick(options:readonly Skill[],owned:readonly Skill[],reason:string):void {
        this.options=options.slice(0,3);
        this.frame(false);
        this.word(reason,0,195,250,15,'#FFEDAF');
        this.options.forEach((id,i)=>this.row(id,ROWS[i],true));
        if(owned.length){
            const start=-18*owned.length;
            this.word('已装备',start-17,-214,61,15,INK);
            owned.forEach((id,i)=>drawSkill(this.g,id,start+33+i*37,-214,15));
        }else{
            this.word('点选一个技能，在本局中生效',0,-213,281,16,INK);
        }
    }
    showBook(owned:readonly Skill[],stageText:string,progress:string,guardLeft=true,twinIn=5):void {
        this.options=[];
        this.frame(true);
        this.word(progress,0,207,264,15,'#FFEDAF');
        fillBox(this.g,0,144,312,43,13,'#FFE6A6');
        this.word(stageText,0,144,303,14,'#784825');
        const cards=owned.slice(0,4);
        const gap=cards.length===4?80:89;
        cards.forEach((id,i)=>this.row(id,(cards.length<=2?30:-35)+gap*((cards.length-1)/2-i),false,
            id==='guard'&&!guardLeft?'本局已抵消一次失误':id==='twin'?'再弹'+twinIn+'次触发分身，最高四级':undefined));
        if(cards.length===1||cards.length===2){
            this.word('水流充能',0,-90,285,16,TEAL);
            this.word('每弹至少充一格，每手合成越多充得越快',0,-118,298,14,INK,false);
            this.word('充满三格，点「一笔水流」画线',0,-143,296,14,INK,false);
        }
        if(!cards.length){
            this.word('等待第一次进化',0,65,270,21,INK);
            const ids=Object.keys(SKILLS) as Skill[];
            ids.forEach((id,i)=>drawSkill(this.g,id,(i%3-1)*75,3-Math.floor(i/3)*66,26));
            this.word('每次三选一，新技能可以和已有技能搭配',0,-137,301,14,INK,false);
        }
        strip(this.g,0,-229,248,51,16,TEAL,'#0A564B');
        this.word('返回泳池',0,-229,219,18,IVORY);
    }
    action(x:number,y:number):Skill|'close'|null {
        if(!this.visible)return null;
        if(this.book)return Math.abs(x)<=124&&Math.abs(y+229)<=29?'close':null;
        if(Math.abs(x)<=156) {
            const i=ROWS.findIndex(center=>Math.abs(center-y)<=48);
            return this.options[i]??null;
        }
        return null;
    }
}
