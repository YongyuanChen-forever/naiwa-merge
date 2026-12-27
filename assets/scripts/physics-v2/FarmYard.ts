import {Graphics,Node} from 'cc';
import {paint,uiNode} from '../render/UIPrimitives';
import {decorOpen,STYLE_COSTS,yardOf} from './FarmCore';
import {dot} from './FarmArt';
import {paintSample} from './FarmDecor';
import {yardView,YARD_X} from './FarmLens';
import type {FarmUI} from './FarmUI';

const milk='#FFFBEB',brown='#754320',green='#287554',honey='#FFD364';
const spots=['桌布','花架','路灯'];
const styles=[['红格','海浪','星夜'],['雏菊','蔷薇','向日葵'],['暖铜','萤火','星月']];
const spacing=112;

interface Selection {
    spot:number;sample:number;confirm:string;
    choose(slot:number,style?:number):void;
    ask(key:string):void;
    visit():void;
}

// Samples reuse the exact world artwork. All uncommitted changes stay in the
// caller's view state. Only the final explicit action can touch the farm book.
export class FarmYard {
    private readonly root:Node;
    private readonly models:Graphics[]=[];
    private shown=-1;
    constructor(parent:Node){
        this.root=uiNode(parent,'YardSamples');
        for(let i=0;i<3;i++)this.models.push(uiNode(this.root,'Sample'+i).addComponent(Graphics));
        this.hide();
    }
    hide(){this.root.active=false;}
    private show(k:number){
        this.root.active=true;
        if(k===this.shown)return;
        this.shown=k;
        this.models.forEach((g,i)=>{
            g.clear();paintSample(g,k,i);
            const scale=k===0?.295:.53;
            g.node.setPosition((i-1)*spacing,k===0?-66:-100);
            g.node.setScale(scale,scale,1);
        });
    }
    draw(ui:FarmUI,s:Selection){
        const {me,g,area,button,word,box}=ui;
        const {spot:k,sample:j}=s,f=yardOf(me),total=(me.picnic??0)+f.made;
        const unlocked=decorOpen(me,k),owned=!!(f.owned[k]&(1<<j)),equipped=unlocked&&j===f.styles[k];
        const cost=STYLE_COSTS[k][j],key='buy-'+k+'-'+j,name=styles[k][j]+spots[k];
        const paying=unlocked&&!owned&&me.coins>=cost&&s.confirm===key;

        button('回田地',-135,276,99,()=>ui.change('land'),milk,45,17,'','yard-back');
        button('今日餐单',135,276,99,()=>ui.change('meals'),milk,45,16,'','yard-meals');
        box(0,273,150,49,'#784123',15);box(0,277,150,48,'#27674C',15);
        for(const side of [-1,1])dot(g,side*64,277,2.3,'#FFDA7D');
        word('河畔小院',0,277,125,23,milk);
        // The left flower rack, centre cloth and right lamp can be selected
        // in the scene itself. Use the same camera as FarmLens.showYard.
        for(let i=0;i<3;i++){
            const x=YARD_X[i]*yardView.zoom,y=yardView.y;
            if(i!==k&&!decorOpen(me,i))continue;
            area('yard-object-'+i,x,i?y+3:y-39,i?78:204,i?111:92,()=>s.choose(i));
            if(i!==k)continue;
            const t=i?y+60:y-81,sign=i?1:-1;
            for(const size of [12,8]){
                g.fillColor=paint(size===12?brown:honey);
                const a=t+sign*(size===12?0:3);
                g.moveTo(x,a);g.lineTo(x-size,a+sign*size*1.14);g.lineTo(x+size,a+sign*size*1.14);
                g.close();g.fill();
            }
        }
        box(0,-145,368,288,'#94592E',24);box(0,-142,368,288,'#E9B768',24);
        box(0,-139,364,284,milk,23);
        if(paying){
            word('换上'+name+'？',0,-48,308,25);
            word('花费 '+cost+' 金币，购买后永久拥有',0,-92,320,18,brown);
            word('余额  '+me.coins+'  →  '+(me.coins-cost),0,-128,300,17);
            // Deliberately above the first Buy button, outside a double tap.
            button('取消',-111,-182,102,()=>s.ask(''),milk,52,17,'','cancel-style');
            button('确认花 '+cost+' 金币',56,-182,204,()=>{
                s.ask('');ui.play({type:'buyStyle',slot:k,crop:j});
            },green,52,18,'','buy-style-'+k+'-'+j);
            return;
        }
        this.show(k);
        spots.forEach((title,i)=>{
            button(title,(i-1)*spacing,-29,104,()=>s.choose(i),i===k?green:'#F7E8C8',44,17,'','spot-'+i);
        });
        styles[k].forEach((title,i)=>{
            const x=(i-1)*spacing,on=j===i;
            box(x,-110,104,97,on?green:'#E3CC99',14);
            box(x,-109,on?98:101,on?90:93,on?'#E6F5D5':'#FFF3D7',11);
            word(title,x,-114,96,16);
            word(!unlocked?'可试摆':f.styles[k]===i?'使用中':f.owned[k]&(1<<i)?'已拥有':STYLE_COSTS[k][i]+' 金币',x,-137,94,14,brown,false);
            area('sample'+k+i,x,-109,104,96,()=>s.choose(k,i));
        });
        word(!unlocked?'试摆中 · 再做 '+(k+1-total)+' 道菜解锁'+spots[k]:
            equipped?name+'使用中 · 已解锁 '+Math.min(3,total)+'/3 处':
            owned?'试摆中 · 已拥有'+name:'试摆中 · '+name,0,-184,335,16,brown);
        if(!unlocked)button('去做菜',0,-237,238,()=>ui.change('meals'),green,51,18,'','yard-today');
        else if(equipped)button('去河边看看',0,-237,238,s.visit,green,51,18,'','yard-view');
        else if(owned)button('免费换上'+name,0,-237,246,()=>{
            ui.play({type:'wearStyle',slot:k,crop:j});
        },green,51,18,'','wear-'+k+'-'+j);
        else if(me.coins<cost)word('还差 '+(cost-me.coins)+' 金币，可交单或卖菜',0,-237,328,17);
        else button(cost+' 金币购买并换上',0,-237,248,()=>s.ask(key),honey,51,18,'','preview-style-'+k+'-'+j);
    }
}
