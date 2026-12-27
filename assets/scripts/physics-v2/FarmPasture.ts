import {Graphics,Node} from 'cc';
import {fillBox,paint,uiNode} from '../render/UIPrimitives';
import {dot,oval} from './FarmArt';
import {cropIcon} from './FarmCrops';
import {animalArt,productArt} from './FarmAnimalArt';
import {penOf,type Farm,LIVESTOCK} from './FarmCore';

const dark='#754323',bark='#B1642D',light='#FFF1B9';
const positions=[{x:-50,y:100,w:94},{x:54,y:-78,w:116}];

function shape(g:Graphics,c:string,...p:number[]){
    g.fillColor=paint(c);g.moveTo(p[0],p[1]);
    for(let k=2;k<p.length;k+=2)g.lineTo(p[k],p[k+1]);
    g.close();g.fill();
}
function rail(g:Graphics,x:number,y:number,w:number,dy:number,count:number){
    for(const h of [9,21]){
        for(const [v,c] of [[-2,dark],[0,'#D5924C'],[3,light]] as const)
            shape(g,c,x,y+h+v,x+w,y+dy+h+v,x+w,y+dy+h+v+(v===3?2:5),x,y+h+v+(v===3?2:5));
    }
    for(let j=0;j<=count;j++){
        const u=x+j*w/count,v=y+j*dy/count;
        oval(g,u+3,v-1,11,3,'#5A731A',98);
        fillBox(g,u,v+15,11,32,2,dark);
        fillBox(g,u-1,v+16,8,30,1,'#E0A253');
        fillBox(g,u-4,v+16,2,29,1,light);
        shape(g,'#FFF3AB',u-5,v+29,u-4,v+34,u+4,v+35,u+5,v+30);
        dot(g,u,v+23,1.5,bark);
    }
}
function blossom(g:Graphics,x:number,y:number,s:number){
    oval(g,x,y-s*4,s*6,s*2,'#699520');
    for(let k=0;k<5;k++)dot(g,x+Math.cos(k*1.257)*3*s,y+Math.sin(k*1.257)*3*s,2.6*s,k%2?'#FFF5AA':'#FFFEF3');
    dot(g,x,y,2.6*s,'#FFB122');
}

// Timbers, roof planes, a deep doorway and individual tiles. The two
// buildings face inwards; the lit side stays on the left of the screen.
function barn(g:Graphics,x:number,y:number,cow:boolean){
    const s=cow?1.12:1,d=cow?-1:1;
    const path=(c:string,...p:number[])=>shape(g,c,...p.map((v,i)=>i%2?y+v*s:x+v*s*d));
    const box=(u:number,v:number,w:number,h:number,r:number,c:string)=>fillBox(g,x+u*s*d,y+v*s,w*s,h*s,r*s,c);
    const tile=cow?'#259496':'#EA603B',shadow=cow?'#184F59':'#A23823',rim=cow?'#6BE3C4':'#FFB15E';
    oval(g,x+5,y,65*s,14*s,'#486725',111);
    path(dark,-51,9,-51,66,-32,77,39,59,39,1,-27,-6);
    path(cow?'#B56932':'#EA9135',-48,10,-48,63,-23,56,-23,-2);
    for(let k=0;k<4;k++){
        const a=-46+6*k;
        path('#FFC568',a,10-(k*3),a,57,a+2,57,a+2,10-(k*3));
    }
    path('#FED078',-26,-2,-26,56,5,90,36,57,36,3);
    path('#F4AC45',-26,47,-26,56,5,90,36,57,36,41,7,71);
    for(let k=-20;k<=32;k+=8)box(k,27,1.5,49,0.5,'#D98644');
    box(5,24,44,50,14,bark);box(5,23,40,49,13,'#FFEEAA');
    box(5,22,34,46,11,'#63331D');box(6,18,30,39,9,'#47271B');
    for(const u of [-23,33]){
        box(u,24,7,48,1,bark);box(u-1,25,4,48,1,light);
    }
    path(dark,-63,57,-24,103,8,96,49,55,46,47,4,51,-30,43,-63,51);
    path(shadow,-61,55,-24,101,6,95,-29,47,-61,52);
    for(let i=0;i<4;i++){
        const a=-60+i*9,h=56+11*i;
        path(tile,a,h,a+10,h+11,a+38,h+5,a+30,h-6);
        path(rim,a,h,a+2,h+3,a+32,h-4,a+30,h-6);
    }
    path(shadow,-30,44,6,96,47,55,45,49,6,83,-27,41);
    path(tile,-30,49,4,97,11,95,47,56,44,53,6,88,-26,46);
    path(rim,-31,50,4,97,9,96,-29,48);
    path('#FFEAB3',-22,48,6,84,38,52,37,48,6,78,-21,44);
    dot(g,x+d*6*s,y+62*s,9*s,bark);
    dot(g,x+d*6*s,y+63*s,7*s,'#8EE7EB');
    box(6,63,2,14,1,light);box(6,63,14,2,1,light);
    path(bark,-19,2,30,5,36,-4,-24,-8);
    path('#FDD277',-18,2,29,5,34,-1,-23,-5);
    if(!cow){
        path('#CA7E36',-14,-1,22,1,46,-22,5,-26);
        for(let j=0;j<3;j++)path(light,-13+6*j,-3-8*j,21+7*j,-1-8*j,24+7*j,-4-8*j,-11+6*j,-6-8*j);
    }
}

function meadow(g:Graphics){
    // Two offset grass terraces rise above the river. The open centre of
    // each paddock remains clear for a tappable animal and its feed trough.
    for(let i=0;i<2;i++){
        const y=i?-87:90;
        oval(g,1,y-10,197,98,'#687F2C');
        oval(g,0,y-6,197,98,'#92BA38');
        oval(g,0,y,196,97,'#C4DE53');
        oval(g,-5,y+6,186,88,'#D9E963');
        oval(g,0,y+3,186,83,'#BBDF55');
        for(let k=0;k<43;k++){
            const u=Math.cos(k*7.1)*167,v=y+Math.sin(k*5.27)*77;
            if((u*u/30625+(v-y)*(v-y)/6100)>1)continue;
            oval(g,u,v,4+k%7,2.7,k%3?'#DDEA64':'#96CB44');
            if(k%4===1)shape(g,'#71AC37',u,v,u-5,v+8,u+1,v+4,u+3,v+10,u+5,v+1);
        }
        rail(g,-145,y+35,137,41,4);rail(g,-8,y+76,151,-33,4);
        const d=i?-1:1;
        barn(g,-119*d,y+5,i===1);
        oval(g,-53*d,y-29,65,24,'#A9CF45');
        oval(g,-53*d,y-30,59,19,'#ECC978');
        oval(g,-55*d,y-26,52,15,'#FBE09D');
        for(let k=0;k<6;k++)oval(g,(-102+k*14)*d,y-32+(k%2)*7,3,1.7,'#CB963F');
        rail(g,-161*d,y-23,66*d,-35,2);
        rail(g,157*d,y-25,-78*d,-43,2);
        for(const [u,v] of [[-138,-48],[-125,-54],[-118,-47],[162,-35],[134,-50],[81,-69],[-84,-60]])
            blossom(g,d*u,y+v,1+u%3*.1);
    }
}

// Keep the background geometry and both actors alive between timer ticks.
// Display poses never write the save or advance production.
export class Pasture {
    private root:Node;
    private actors:Graphics[]=[];
    private frames=['',''];
    private time=0;
    private bounce=[0,0];
    private readonly flights:Node[]=[];
    private readonly age=[1,1];
    constructor(parent:Node,private readonly overlay:Node){
        this.root=uiNode(parent,'Pasture');
        this.root.setSiblingIndex(overlay.getSiblingIndex());
        this.root.active=false;
    }
    stopFlights(){
        this.age.fill(1);
        for(const n of this.flights)if(n)n.active=false;
    }
    hide(){
        if(!this.root.active)return;
        this.root.active=false;
        this.bounce.fill(0);
        this.stopFlights();
    }
    show(f:Farm,now:number){
        if(!this.actors.length){
            meadow(this.root.addComponent(Graphics));
            this.actors=positions.map((_,i)=>uiNode(this.root,'Animal'+i).addComponent(Graphics));
        }
        this.root.active=true;
        this.actors.forEach((g,i)=>{
            const p=penOf(f,i),v=p.readyAt;
            g.node.active=p.owned;
            const pose=v>now?'eat':v?'happy':'idle';
            if(p.owned&&this.frames[i]!==pose){
                g.clear();animalArt(g,0,0,i,positions[i].w,pose);
                if(pose==='eat'){
                    const x=i?-30:-42,y=i?-50:-40;
                    oval(g,x,y-3,23,5,'#71501A',105);
                    cropIcon(g,x,y+11,LIVESTOCK[i].feed,30);
                    shape(g,dark,x-22,y+10,x+22,y+10,x+18,y-4,x-18,y-4);
                    fillBox(g,x,y+3,35,9,3,'#C47A31');
                    fillBox(g,x-1,y+8,39,3,1,light);
                }
                this.frames[i]=pose;
            }
        });
        this.tick(0);
    }
    react(i:number){this.bounce[i]=.54;}
    collect(i:number){
        // One recyclable item per pen. The balance has already changed.
        if(!this.flights[i]){
            const n=this.flights[i]=uiNode(this.overlay,'ToBasket');
            const g=n.addComponent(Graphics);
            dot(g,0,0,24,light);dot(g,0,0,21,'#FFFDEA');productArt(g,0,0,i,40);
        }
        this.react(i);
        this.age[i]=0;
        this.flights[i].active=true;
        this.tick(0);
    }
    tick(dt:number){
        if(!this.root.active)return;
        this.time+=Math.min(dt,.05);
        this.flights.forEach((n,i)=>{
            if(!n.active)return;
            const t=this.age[i]=Math.min(1,this.age[i]+Math.min(dt,.05)/.48);
            const x=i?106:-106,y=i?-42:135;
            const arc=Math.sin(t*Math.PI);
            n.setPosition(x+((i?33:-139)-x)*t+(i?28:-26)*arc,y+(-239-y)*t+38*arc);
            const scale=1+.17*arc-.32*t;
            n.setScale(scale,scale,1);
            if(t===1)n.active=false;
        });
        this.actors.forEach((g,i)=>{
            if(!g.node.active)return;
            const {x,y}=positions[i],a=this.time*(i?1.6:2.6)+i;
            const eating=this.frames[i]==='eat',ready=this.frames[i]==='happy';
            const left=this.bounce[i]=Math.max(0,this.bounce[i]-Math.min(dt,.05));
            const jump=Math.abs(Math.sin(left*10.6))*left*25;
            g.node.angle=(eating?3:1.8)*Math.sin(eating?a*2:a);
            g.node.setPosition(x+(eating?0:4*Math.sin(a)),y+jump+(ready?3:1.5)*Math.abs(Math.sin(a)));
        });
    }
}
