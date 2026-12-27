// Draw the same furniture in the river garden and the photo album.
import {Graphics,Node} from 'cc';
import {fillBox,paint,uiNode} from '../render/UIPrimitives';
import {dot,oval} from './FarmArt';
import {PICNIC_SITE,YARD_X,yardBase} from './FarmLens';

const milk='#FFFBE4',wood='#79432A',sun='#FFE26A';
function poly(g:Graphics,c:string,...p:number[]){
    g.fillColor=paint(c);g.moveTo(p[0],p[1]);
    for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);
    g.close();g.fill();
}
function star(g:Graphics,x:number,y:number,r:number,c:string){
    const d=r*.28;
    poly(g,c,x,y+r,x+d,y+d,x+r,y,x+d,y-d,x,y-r,x-d,y-d,x-r,y,x-d,y+d);
}
function trellis(g:Graphics,i:number){
    const board=(x:number,y:number,w:number,h:number)=>{
        fillBox(g,x,y,w,h,2,wood);fillBox(g,x-.25,y+.5,w-2.6,h-2.7,1.2,'#E8A35D');
        fillBox(g,x,y+h/2-1.9,w-3,1.2,.6,'#FFE198');
    };
    oval(g,2,0,23,5,'#355728',95);
    for(const x of [-16,0,16])board(x,24,6,49);
    for(const y of [24,41])board(0,y,47,6);
    board(0,8,42,15);board(0,15,46,6);
    for(const x of [-12,0,12])dot(g,x,8,1.4,wood);
    for(const d of [-1,1]){
        g.strokeColor=paint('#236644');g.lineWidth=4;
        g.moveTo(d*6,16);g.bezierCurveTo(d*25,37,d*4,29,d*16,46);g.stroke();
        for(let j=0;j<5;j++){
            const x=d*(14+(j%2?4:-4)),y=18+j*6,s=j%2?d:-d;
            g.fillColor=paint(j%2?'#24804D':'#2E7439');
            g.moveTo(x-5*s,y-3);g.quadraticCurveTo(x-5*s,y+5,x+7*s,y+4);
            g.quadraticCurveTo(x+4*s,y-5,x-5*s,y-3);g.fill();
            oval(g,x,y+1,3.6,1.4,'#91CC44');
        }
    }
    // Rounded daisies, double rose petals and large sunflower centres.
    for(const [x,y,r] of [[-14,41,8.2],[11,35,7.3],[2,48,9.5],[-8,24,7.2],[16,20,6.2]]){
        const roses=i===1;
        dot(g,x,y-.6,r+.8,['#80954B','#BA3B55','#CC6D1E'][i]);
        for(let k=0;k<7;k++){
            const a=k*Math.PI*2/7;
            dot(g,x+r*.61*Math.cos(a),y+r*.61*Math.sin(a),r*.41,[milk,'#FF8B99','#FFCE28'][i]);
        }
        dot(g,x,y,r*(i===2?.59:.46),['#F29618','#DC385F',wood][i]);
        if(roses)dot(g,x+.9,y-.8,r*.35,'#FE688B');
        dot(g,x-1,y+1,r*.21,[sun,'#FFD4CC','#BC6930'][i]);
    }
}
function lantern(g:Graphics,i:number){
    const ink=[wood,'#1B5B54','#32376A'][i],rim=['#D87835','#4DB899','#7863C0'][i],
        glow=['#FFC551','#B0FFAC','#FFE669'][i];
    const beam=(y:number,w:number,h:number)=>{
        fillBox(g,0,y,w,h,2,ink);fillBox(g,-.4,y+.3,w-3,h-2.8,1.3,rim);
    };
    oval(g,1,0,16,4,'#355728',107);
    beam(20,7,36);beam(6,13,10);beam(2,20,5);beam(32,15,6);
    for(const y of [11,29])fillBox(g,0,y,10,2,1,sun);
    for(const r of [22,17])oval(g,0,43,r,r,glow,82);
    if(i===0){
        poly(g,ink,-13,53,13,53,9,32,-9,32);
        poly(g,glow,-10,51,10,51,6,35,-6,35);
        poly(g,milk,-8,50,7,50,4,41,-5,39);
        fillBox(g,0,43,2,18,1,ink);
        poly(g,ink,-17,51,0,64,17,51,14,49,-14,49);
        poly(g,rim,-11,52,0,61,11,52);
        dot(g,0,62,2.5,sun);
    }else{
        dot(g,0,45,14,ink);dot(g,0,45,11.7,i===1?'#46DEAA':'#6155AE');
        if(i===1){
            dot(g,0,45,8.5,glow);dot(g,0,45,5,milk);
            for(const d of [-1,1]){
                g.fillColor=paint(ink);g.moveTo(0,55);
                g.quadraticCurveTo(0,64,d*12,64);g.quadraticCurveTo(d*10,55,0,55);g.fill();
                oval(g,7*d,61,3,1.4,'#9BEB66');
            }
        }else{
            dot(g,-1,45,8.6,sun);dot(g,2.5,48,7.4,'#6155AE');
            star(g,3,48,4,milk);star(g,0,60,5,sun);
        }
    }
    for(let j=0;j<4;j++)star(g,(j%2?1:-1)*(16+j),j*8+30,j%2?2.6:4,i===1?glow:milk);
}

// A compact pair of persistent nodes. A change in order, camera or time never
// rebuilds their geometry. Only a new style choice invalidates each drawing.
export class FarmDecor {
    private readonly pieces:Graphics[]=[];
    private readonly last=[-2,-2];
    constructor(parent:Node,album:boolean){
        for(let j=0;j<2;j++){
            const n=uiNode(parent,j?'Lantern':'Trellis');
            const x=album?(j?130:-127):PICNIC_SITE.x+YARD_X[j+1],s=album?1.09:1;
            n.setPosition(x,album?-29:yardBase);n.setScale(s,s,1);
            this.pieces.push(n.addComponent(Graphics));
        }
    }
    tick(t:number){
        const flowers=this.pieces[0].node;
        if(flowers.active)flowers.angle=1.8*Math.sin(t*1.9)+.7*Math.sin(t*3.2);
        if(this.halo?.active){
            const k=1+.09*Math.sin(t*2.4);
            this.halo.setScale(k,k,1);
        }
    }
    private halo?:Node;
    set(styles:readonly number[]){
        for(let j=0;j<2;j++){
            const i=styles[j+1];
            if(this.last[j]===i)continue;
            const g=this.pieces[j];this.last[j]=i;g.node.active=i>=0;
            g.clear();if(i>=0)(j?lantern:trellis)(g,i);
            if(j&&i>=0){
                const n=this.halo??=uiNode(g.node,'LampGlow');
                const rays=n.getComponent(Graphics)??n.addComponent(Graphics);
                rays.clear();n.setPosition(0,43);
                const color=['#FFDF73','#91FFBD','#FFE8A1'][i];
                oval(rays,0,0,30,30,color,28);oval(rays,0,0,21,21,color,35);
            }
        }
    }
}

export function tablecloth(g:Graphics,i:number){
    const corner=(u:number,v:number)=>[(u-.5)*(178+v*66),-32-v*49] as const;
    const patch=(x:number,y:number,x2:number,y2:number,c:string)=>{
        g.fillColor=paint(c);g.moveTo(...corner(x,y));g.lineTo(...corner(x2,y));
        g.lineTo(...corner(x2,y2));g.lineTo(...corner(x,y2));g.close();g.fill();
    };
    const base=['#AB4527','#164A8C','#4E347B'][i],trim=['#D4482A','#62F5EB','#FFC55C'][i];
    oval(g,0,-76,124,14,'#574828',99);
    patch(-.014,-.08,1.014,1.09,base);patch(-.012,-.06,1.012,1.045,milk);
    if(i===0){
        for(let x=0;x<12;x++)for(let y=0;y<5;y++)patch(x/12,y/5,(x+1)/12,(y+1)/5,
            x%2===0&&y%2===0?milk:x%2&&y%2?'#EB5A44':'#FFAD8A');
    }else if(i===1){
        patch(0,0,1,1,'#2082D2');
        for(let j=0;j<4;j++){
            const y=-37-j*12,w=91+j*7.3;
            g.strokeColor=paint(j%2?milk:trim);g.lineWidth=3.6;g.moveTo(-w,y);
            for(let k=-6;k<6;k++)g.quadraticCurveTo(w*(k+.5)/6,y+(k%2?8:-8),w*(k+1)/6,y);
            g.stroke();
        }
    }else{
        patch(0,0,1,1,'#7757B4');patch(.018,.095,.982,.90,base);
        for(let k=0;k<30;k++){
            const u=(k%10+.43+.1*(k%3))/10,v=.13+.36*Math.floor(k/10);
            const [x,y]=corner(u,v);
            star(g,x,y+(k%2?2:-1),k%3?3.4:6,k%3?milk:sun);
        }
    }
    for(let k=-6;k<=6;k++){
        g.strokeColor=paint(k%2?milk:trim);g.lineWidth=3.8;g.moveTo(k*20,-83);g.lineTo(k*20.4,-86);g.stroke();
    }
}

export function paintSample(g:Graphics,spot:number,style:number){
    if(spot===0)tablecloth(g,style);
    else if(spot===1)trellis(g,style);
    else lantern(g,style);
}
