import {Graphics,Label,Node} from 'cc';
import {fillBox,paint,title,uiNode} from '../render/UIPrimitives';
import type {Point} from '../ui/TouchInput';

const X=(i:number)=>(i%4-1.5)*86;
const Y=(i:number)=>143-Math.floor(i/4)*71;
function words(n:Node,id:string,s:string,x:number,y:number,w:number,size:number,c:string){
    const l=title(n,id,s,w,size,c);l.node.setPosition(x,y);l.isBold=true;return l;
}
// One selectable tile per stage. Coordinates are shared by paint and hit testing.
export class StarAtlas {
    readonly node:Node;
    private readonly g:Graphics;
    private readonly count:Label;
    private readonly focus:Label;
    private readonly labels:Label[]=[];
    private readonly notes:Label[]=[];
    private readonly button:Label;
    private target=1;
    constructor(root:Node,private readonly levels:readonly {name:string}[],private readonly night:boolean){
        this.node=uiNode(root,'LevelAtlas');this.g=this.node.addComponent(Graphics);
        const main=night?'#FFF4CE':'#124770';
        words(this.node,'Title',night?'星夜连线':'云朵弹弓',0,350,182,29,main);
        this.focus=words(this.node,'Progress','',-40,276,230,22,main);
        this.count=words(this.node,'Count','',112,276,92,17,main);
        for(let i=0;i<levels.length;i++){
            this.labels.push(words(this.node,'Number'+i,String(i+1),X(i),Y(i)+10,72,21,main));
            this.notes.push(words(this.node,'Name'+i,levels[i].name,X(i),Y(i)-13,76,13,main));
        }
        words(this.node,'Legend','可任选关卡  ·  对勾表示已通关',0,-269,336,15,night?'#C6D9FF':'#27668A');
        this.button=words(this.node,'Continue','',0,-327,265,20,'#163756');
        this.node.active=false;
    }
    get visible(){return this.node.active;}
    show(level:number,done:boolean[],resume=false){
        const g=this.g,night=this.night,total=this.levels.length,n=done.filter(Boolean).length;
        this.node.active=true;this.target=level;
        this.count.string=n+' / '+total+' 关';
        this.focus.string=n===total?'全部通关！':(resume?'继续':'当前')+'第 '+level+' 关';
        this.button.string=(resume?'继续':done[level-1]?'重玩':'挑战')+'第 '+level+' 关   '+this.levels[level-1].name+'  ›';
        g.clear();
        fillBox(g,0,0,2200,2600,1,night?'#151E49':'#CDEFFF');
        const dot=(x:number,y:number,r:number,c:string,a=255)=>{g.fillColor=paint(c,a);g.circle(x,y,r);g.fill();};
        for(let i=1;i<75;i++)dot((i*107)%423-211,i*157%821-390,i%4===0?2:1,'#FFFFFF',137);
        if(night){
            dot(137,349,20,'#FFDC7D');dot(144,355,19,'#151E49');
        }else{
            dot(138,353,19,'#FFD471');
            for(const [x,y,r] of [[116,342,8],[127,347,12],[140,340,7]])dot(x,y,r,'#FFFFFF');
        }
        fillBox(g,0,260,343,92,21,night?'#2B386A':'#F3FCFF');
        fillBox(g,0,236,302,11,5,night?'#131D41':'#D6EAF6');
        if(n)fillBox(g,-151+151*n/total,236,302*n/total,11,5,night?'#84F5D5':'#27AD92');
        for(let i=0;i<total;i++){
            const x=X(i),y=Y(i),active=i===level-1;
            const c=active?'#FFDC7A':done[i]?(night?'#156465':'#BEF3DA'):(night?'#303F78':'#FFFEF5');
            fillBox(g,x,y-3,78,60,15,active?'#D89742':night?'#091538':'#8AC3DF');
            fillBox(g,x,y,78,60,15,c);
            const ink=active?'#744117':night?'#FCFBFF':'#1B5073';
            this.labels[i].color=paint(ink);this.notes[i].color=paint(ink);
            if(done[i]){
                g.strokeColor=paint(active?'#805324':night?'#94FFCA':'#158261');g.lineWidth=2.8;
                g.moveTo(x+18,y+17);g.lineTo(x+22,y+13);g.lineTo(x+30,y+22);g.stroke();
            }
        }
        fillBox(g,0,-332,284,57,26,night?'#308F90':'#E9953B');
        fillBox(g,0,-327,284,57,26,night?'#86F4D7':'#FFD36E');
    }
    at(p:Point):number|null{
        if(Math.abs(p.x)<=142&&Math.abs(p.y+327)<31)return this.target;
        for(let i=0;i<this.levels.length;i++)if(Math.abs(p.x-X(i))<=40&&Math.abs(p.y-Y(i))<=32)return i+1;
        return null;
    }
    close(){this.node.active=false;}
}