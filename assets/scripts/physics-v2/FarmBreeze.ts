import {Graphics,Node} from 'cc';
import {paint,uiNode} from '../render/UIPrimitives';
import {oval} from './FarmArt';

// In MilkValley coordinates, below signs, people and crops. The 1152 × 1536
// landscape is 590 wide and centred at y=-27; the stream bends below the lily.
export class FarmBreeze {
    private t=0;
    private readonly leaves:Node[]=[];
    private readonly gleam:Node;
    private readonly stream:Node;
    private readonly fish:Node;
    private readonly rays:Node[]=[];
    constructor(private readonly world:Node){
        for(let i=0;i<2;i++){
            const g=uiNode(world,'OrchardLeaf').addComponent(Graphics);
            g.fillColor=paint(i?'#559532':'#DC8023');
            g.moveTo(-6,-2);g.quadraticCurveTo(-2,6,6,2);
            g.quadraticCurveTo(3,-5,-6,-2);g.fill();
            g.fillColor=paint(i?'#C2ED4A':'#FFE36A');
            g.moveTo(-5,-1.7);g.quadraticCurveTo(-1,5,5.5,2);
            g.quadraticCurveTo(1,-.2,-5,-1.7);g.fill();
            g.strokeColor=paint('#805921');g.lineWidth=.8;
            g.moveTo(-7.5,-3);g.lineTo(-3,-1);g.stroke();
            this.leaves.push(g.node);
        }
        this.gleam=uiNode(world,'WindowSun');
        const light=this.gleam.addComponent(Graphics);
        oval(light,0,0,17,17,'#FFCF38',32);
        oval(light,0,0,11,11,'#FFF59C',90);
        light.fillColor=paint('#FFFFEB',240);
        light.moveTo(-6,0);light.lineTo(-1,1);light.lineTo(0,7);light.lineTo(1,1);
        light.lineTo(6,0);light.lineTo(1,-1);light.lineTo(0,-7);light.lineTo(-1,-1);light.fill();

        this.stream=uiNode(world,'Brook');
        this.fish=uiNode(this.stream,'Goldfish');
        const body=this.fish.addComponent(Graphics);
        oval(body,0,-2.6,8,3.3,'#086479',89);
        oval(body,1,0,7,3.4,'#EB641E',225);
        oval(body,3,1,4.7,2.2,'#FFC658',244);
        oval(body,1,1.5,2,1,'#FFF7CE');
        oval(body,5,1,1,1,'#533A33');
        const tail=uiNode(this.fish,'Fin').addComponent(Graphics);
        tail.node.setPosition(-4,0);tail.fillColor=paint('#FFAA43',233);
        tail.moveTo(0,0);tail.lineTo(-7,4);tail.lineTo(-5,0);tail.lineTo(-7,-4);tail.fill();
        this.fin=tail.node;
        for(const [x,y] of [[-172,-251],[-117,-271],[-32,-277],[16,-263],[189,-259]]){
            const ray=uiNode(this.stream,'WaterLight').addComponent(Graphics);
            ray.node.setPosition(x,y);
            oval(ray,-3,0,9,1.1,'#E2FFFF',199);
            oval(ray,4,-3,5,.8,'#DAFFFF',173);
            oval(ray,10,1,1.9,1,'#FFFFFF',208);
            this.rays.push(ray.node);
        }
        this.tick(0);
    }
    private readonly fin:Node;
    tick(dt:number){
        const t=this.t+=Math.min(.06,Math.max(dt,0));
        for(let i=0;i<2;i++){
            const leaf=this.leaves[i],side=i?1:-1;
            const p=(t/8.8+.23+i*.5)%1;
            leaf.active=p<.58;
            if(!leaf.active)continue;
            const a=p/.58,s=Math.min(1,a*7,(1-a)*8);
            leaf.setPosition(side*(167-54*a+16*Math.sin(a*13)),213-169*a+5*Math.sin(16*a));
            leaf.setScale(s,s*(.62+.36*Math.cos(a*18)),1);
            leaf.angle=side*49*Math.sin(12*a)-a*112;
        }
        // A single travelling reflection alternates between the cottage and mill.
        const cycle=t/4.4,u=cycle%1;
        this.gleam.active=u<.31;
        if(this.gleam.active){
            const mill=Math.floor(cycle)%2,p=u/.31;
            const k=Math.sin(Math.PI*p)*(mill ? .73 : 1);
            this.gleam.setPosition((mill?109:-108)+10*(p-.5),(mill?204:179)+6*p);
            this.gleam.setScale(k,k,1);
        }
        // Keep the fish with the water while the camera pans or zooms.
        this.stream.active=this.world.position.y-266*this.world.scale.y> -300;
        if(!this.stream.active)return;
        // Swim a shallow figure of eight between the lily and the bridge.
        const phase=t*.88;
        this.fish.setPosition(-9+30*Math.sin(phase),-276+4*Math.sin(2*phase));
        this.fish.angle=Math.atan2(8*Math.cos(2*phase),30*Math.cos(phase))*180/Math.PI;
        this.fin.angle=23*Math.sin(t*10);
        for(let i=0;i<this.rays.length;i++){
            const k=.54+.46*Math.sin(2.5*t+i*4);
            this.rays[i].setScale(k,.45+.55*k,1);
        }
    }
}
