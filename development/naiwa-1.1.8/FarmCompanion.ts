import {Graphics,Node} from 'cc';
import {paint,uiNode} from '../render/UIPrimitives';
import {oval,dot} from './FarmArt';

function hop(u:number,start:number,duration:number){
    const p=(u-start)/duration;
    return p<=0||p>=1?0:4*p*(1-p);
}

// The portrait and its touch target keep their original anchor. Only these
// reusable world nodes move, with no delayed callbacks into the farm model.
export class FarmCompanion {
    private readonly love:Node;
    private readonly spark:Node;
    private age=-1;
    private high=false;
    private direction=1;
    private clock=0;
    constructor(private readonly body:Node,private readonly shadow:Node){
        const world=body.parent!;
        this.love=uiNode(world,'GardenHeart');
        const heart=this.love.addComponent(Graphics);
        for(const edge of [true,false]){
            const s=edge?1.15:1;
            heart.fillColor=paint(edge?'#FFFADE':'#F25755');
            heart.moveTo(0,-8*s);
            heart.bezierCurveTo(-20*s,5*s,-5*s,13*s,0,5*s);
            heart.bezierCurveTo(5*s,13*s,20*s,5*s,0,-8*s);
            heart.close();heart.fill();
        }
        oval(heart,-5,4,2,1.25,'#FFDECA');
        this.spark=uiNode(world,'GardenSpark');
        const g=this.spark.addComponent(Graphics);
        for(const [x,y,k] of [[0,0,6],[-9,7,3],[10,4,3.7]]){
            g.fillColor=paint('#FFFBE2');
            g.moveTo(x,y+k*1.5);g.lineTo(x+k*.44,y+k*.42);g.lineTo(x+k,y);
            g.lineTo(x+k*.4,y-k*.4);g.lineTo(x,y-k*1.5);g.lineTo(x-k*.4,y-k*.4);
            g.lineTo(x-k,y);g.lineTo(x-k*.44,y+k*.42);g.close();g.fill();
            dot(g,x,y,k*.48,'#FFCC38');
        }
        this.clear();
    }
    react(high:boolean,side:number){
        this.age=0;this.high=high;this.direction=side===0?1:Math.sign(side);
        this.tick(0);
    }
    clear(){
        this.age=-1;
        this.love.active=this.spark.active=false;
        this.body.angle=0;this.body.setPosition(0,137);
        this.shadow.setScale(1,1,1);
    }
    tick(dt:number){
        this.clock+=Math.min(.06,dt);
        const t=this.clock;
        if(this.age<0){
            const peep=Math.max(0,Math.cos(t*.88))**8;
            this.body.setPosition(0,137+Math.sin(t*3)*1.6);
            this.body.angle=4*peep*Math.sin(t*3.4);
            return;
        }
        const u=this.age+=Math.min(.06,dt);
        if(u>=1.08){this.clear();return;}
        const h=this.high?hop(u,0,.39)+.47*hop(u,.39,.29):.4*hop(u,0,.33);
        const side=this.direction;
        this.body.setPosition(1.4*side*h,137+9*h);
        this.body.angle=-side*6*h;
        this.shadow.setScale(1-h*.25,1-h*.15,1);
        this.love.active=this.high&&u<1;
        if(this.love.active){
            const s=Math.min(1,u*6,(1-u)*5);
            this.love.setScale(s,s,1);
            this.love.setPosition(25+3*Math.sin(u*6),151+26*u);
            this.love.angle=12*Math.sin(u*4.7);
        }
        this.spark.active=u<.76;
        if(this.spark.active){
            const s=Math.min(1,u*6,(.76-u)*4);
            this.spark.setScale(s,s,1);this.spark.setPosition(this.high?-25:25,151+26*u);
        }
    }
}
