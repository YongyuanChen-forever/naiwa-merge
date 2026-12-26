import {Graphics,Label,Node} from 'cc';
import {fillBox,paint,title,uiNode} from '../render/UIPrimitives';
import type {NaiwaTheme} from './view/NaiwaTheme';
import {FOAM,GOLD,INK,MILK,MINT,disc,ring,line,layer,spark,keycap,table} from './CueArt';
import {POCKETS,R,HEAD,X,Y} from './EightCore';
import type {Spot,Strike,EightCore} from './EightCore';

export const red='#FF837B';
export function words(root:Node,id:string,s:string,x:number,y:number,w:number,size:number,col=MILK){
    const l=title(root,id,s,w,size,col);l.isBold=true;l.node.setPosition(x,y);return l;
}
const hue=['#FFFDF3','#FFBF11','#2260CF','#D63035','#793BB8','#F47D20','#129256','#902C39','#121827'];
export function ball(n:Node,id:number,x:number,y:number,r:number){
    const body=uiNode(n,'Ball'+id);body.setPosition(x,y);
    const g=body.addComponent(Graphics),c=hue[id>8?id-8:id];
    disc(g,.08*r,-.17*r,r*1.025,'#03211F',133);
    disc(g,0,0,r,'#0E2429');
    disc(g,0,.035*r,.956*r,id>8?'#FFF8DF':c);
    if(id>8){
        const d=.5*r;
        g.fillColor=paint(c);g.moveTo(-r*.81,d);g.lineTo(r*.81,d);
        g.quadraticCurveTo(r*1.08,0,r*.81,-d);g.lineTo(-r*.81,-d);
        g.quadraticCurveTo(-1.08*r,0,-r*.81,d);g.fill();
    }
    ring(g,0,.04*r,.88*r,r*.07,'#FFFFF5',94);
    if(id){
        disc(g,0,.01*r,r*(id>9?.60:.535),'#FFFCED');
        words(body,'Number',String(id),0,r*.018,r*1.28,r*(id>9?.83:1.02),'#101721');
    }else{
        disc(g,0,0,r*.21,'#D54845');
        for(const a of [-1,1])disc(g,r*.65*a,r*.25,.10*r,'#D54845');
    }
    disc(g,-r*.37,r*.65,r*.133,'#FFFFFF',210);disc(g,-r*.55,r*.46,r*.055,'#FFFFFF',173);
    return body;
}
export function hall(n:Node,t:NaiwaTheme){
    const g=layer(n,'ClubRoom');
    g.fillColor=paint('#0A2D27');g.rect(-1290,-1540,2580,3080);g.fill();
    for(let i=-23;i<24;i++){
        line(g,-480,i*39-308,480,i*39+308,1,'#74D69A',21);
        line(g,480,i*39-308,-480,i*39+308,1,'#74D69A',21);
    }
    for(let i=0;i<16;i++)disc(g,0,192,213-11*i,'#54DE9E',8);
    for(const y of [305,300,-332,-337])line(g,-157,y,157,y,1,'#C0A160',135);
    for(const k of [-1,1]){
        line(g,133*k,278,-105*k,71,9,'#543327');
        line(g,133*k,278,-105*k,71,5,'#F5DAA3');
        line(g,133*k,278,62*k,216,8,'#C27C37');
        for(let i=0;i<3;i++)line(g,(120-i*8)*k,268-i*7,(121-i*8)*k,279-i*7,2,GOLD);
        spark(g,k*146,243,6,GOLD);spark(g,k*104,190,4,MINT);
        spark(g,k*120,91,6,GOLD);spark(g,k*153,132,3.7,MILK);
    }
    disc(g,0,184,90,'#F8C56A');disc(g,0,184,87,INK);disc(g,0,184,82,'#368B69');
    for(let i=0;i<24;i++)spark(g,Math.cos(i*.2618)*78,184+Math.sin(i*.2618)*78,2.2,'#F6D896');
    t.mountPortrait(n,8,70,false,false).node.setPosition(0,189);
    ball(n,3,-81,121,21);ball(n,10,78,123,23);ball(n,8,0,108,29);
    ball(n,9,-47,100,18);ball(n,6,48,102,18);
    words(n,'Title','奶蛙台球',0,349,168,27);
    words(n,'Caption','中式八球',0,42,300,32,GOLD);
    words(n,'Slogan','先清本组，再收黑八',0,7,325,16,FOAM);
    keycap(g,0,-68,314,72,true);
    keycap(g,0,-154,314,69,false);
    keycap(g,0,-240,314,69,false);
    for(let j=0;j<3;j++){
        const y=-68-j*86,c=j?MILK:INK;
        line(g,120,y+6,127,y,2.7,c);line(g,120,y-6,127,y,2.7,c);
        if(!j){
            fillBox(g,-114,y+3,32,23,5,INK);
            fillBox(g,-114,y+3,26,17,3,MINT);
            for(const dx of [-5,5])disc(g,-114+dx,y+4,2.5,INK);
            fillBox(g,-114,y-13,19,4,2,INK);
        }else if(j===1){
            for(const dx of [-8,8]){
                disc(g,-114+dx,y+8,6,dx>0?MILK:GOLD);
                fillBox(g,-114+dx,y-6,14,12,5,dx>0?MILK:GOLD);
            }
        }else{
            ring(g,-114,y,14,2.5,MILK);ring(g,-114,y,7,2,GOLD);disc(g,-114,y,3,MILK);
        }
    }
    words(n,'Learn','八球规则',0,-304,201,16,GOLD);
    line(g,-94,-305,-50,-305,1,GOLD,150);line(g,50,-305,94,-305,1,GOLD,150);
    words(n,'Note','切换模式时保留本次游戏的球局',0,-358,350,14,FOAM);
}

function dash(g:Graphics,a:Spot,b:Spot,color:string){
    const d=Math.hypot(b.x-a.x,b.y-a.y);
    if(d<1)return;
    const u=(b.x-a.x)/d,v=(b.y-a.y)/d;
    line(g,a.x,a.y,b.x,b.y,1,color,106);
    for(let j=0;j<d;j+=10){
        const t=Math.min(d,j+4);
        line(g,a.x+j*u,a.y+j*v,a.x+t*u,a.y+t*v,2.2,color);
    }
}

export function drawGuide(g:Graphics,s:EightCore,shot:Strike,pull=shot.power){
    const b=s.balls[0],a=s.aim(shot),u=-shot.dx,v=-shot.dy;
    // Let the butt lie on the wood for cushion shots so the cue remains
    // visible even with the white against a rail. Stay inside the table.
    const edge=Math.min(147,u?(Math.sign(u)*181-b.x)/u:Infinity,v?(Math.sign(v)*250-b.y)/v:Infinity);
    const start=R+4+pull*12;
    if(edge>start+6){
        const segment=(x:number,y:number,w:number,col:string)=>{
            if(x<edge)line(g,b.x+u*x,b.y+v*x,b.x+u*Math.min(edge,y),b.y+v*Math.min(edge,y),w,col);
        };
        segment(start,edge,6.3,'#553023');segment(start,edge,4.6,'#FFE4B4');
        segment(start,start+3,5,'#6FDCEC');segment(start+50,edge,4.8,'#CA7338');
    }
    const c=a.legal?MILK:red;
    dash(g,b,a.contact,c);ring(g,a.contact.x,a.contact.y,R,1.4,c);
    if(a.first&&a.objectEnd)dash(g,s.balls[a.first],a.objectEnd,a.legal?GOLD:red);
    if(a.cueEnd)dash(g,a.contact,a.cueEnd,'#83ECF5');
    if(a.pocket&&a.legal)ring(g,a.pocket.x,a.pocket.y,17,2.8,GOLD);
    return a;
}
export function matchTable(n:Node,board:Node){
    const g=layer(board,'ClubTable');table(g);
    // Use the practice table's wood and felt, with the competition mouth positions.
    for(const p of POCKETS){
        disc(g,p.x,p.y,21,'#2C4D37');disc(g,p.x,p.y,18.5,'#EDBE75');
        disc(g,p.x,p.y,17.3,'#654324');disc(g,p.x,p.y,15.7,'#051719');
    }
    line(g,-X+10,HEAD,X-10,HEAD,1,'#CCF0DB',135);
    const h=layer(n,'RoomHud');
    fillBox(h,0,292,351,54,15,'#163E37');
    keycap(h,126,-345,106,45,true);
    fillBox(h,-58,-345,235,41,14,INK);
    fillBox(h,-53,-345,98,14,7,'#081F1F');
    words(n,'Mode','中式八球',0,351,126,26);
    words(n,'Hall','球房',144,351,62,16);
    keycap(h,-142,-345,72,45,false);
    words(n,'Restart','重开',-142,-345,60,16,FOAM);
}
export function rules(n:Node){
    const g=layer(n,'Rules');
    g.fillColor=paint('#041E20',215);g.rect(-1100,-1400,2200,2800);g.fill();
    fillBox(g,0,-8,354,624,26,'#C9A567');fillBox(g,0,-8,350,620,25,'#103C35');
    words(g.node,'Heading','中式八球 · 休闲规则',0,251,328,23,GOLD);
    const blocks=[
        ['操作','台面滑动瞄准，下方滑条或点箭头微调。','点白球加塞，下拉旋钮松手出杆，推回取消。'],
        ['开球','有球进袋或至少四颗彩球碰库。','力度不足换人重开，开球进黑八则重摆黑八。'],
        ['分组','开球不定组。第一颗碰到的彩球和进袋球','同组就定组。全色 1–7，花色 9–15。'],
        ['轮换','打进本组球可继续。必须先碰合法目标，','没进球时，碰球后至少有一颗球碰库。'],
        ['犯规','对手可摆白球。开球犯规在线后摆球，','先过线再碰球。其他犯规可在全台摆球。'],
        ['黑八','清完本组，下一杆打进黑八获胜，免指袋。','提前进黑八、黑白同落或犯规进黑八判负。'],
    ];
    blocks.forEach(([h,a,b],i)=>{
        const y=200-i*76;
        words(g.node,'Rule'+i,h,0,y,295,17,MINT);
        words(g.node,'LineA'+i,a,0,y-22,329,14);
        words(g.node,'LineB'+i,b,0,y-42,329,14);
    });
    keycap(g,0,-276,170,48,true);words(g.node,'Close','知道了',0,-276,160,17,INK);
    g.node.active=false;
    return g.node;
}
