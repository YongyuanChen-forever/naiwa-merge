import { _decorator, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { uiNode } from '../render/UIPrimitives';

// Source coordinates are those of the untrimmed 512 px Lv06, Lv05 and Lv08.
// Keep the atlas frame intact. Skin each vertex to the joints it straddles.
// One reusable Cocos UI mesh per guest, with no copied texture or per-pose asset.
const cols=24,rows=24,count=(cols+1)*(rows+1);
const triangles=new Uint16Array(cols*rows*6);
for(let y=0,k=0;y<rows;y++)for(let x=0;x<cols;x++){
    const i=y*(cols+1)+x,j=i+cols+1;
    triangles[k++]=i;triangles[k++]=j;triangles[k++]=i+1;
    triangles[k++]=i+1;triangles[k++]=j;triangles[k++]=j+1;
}
const ramp=(n:number,a:number,b:number)=>Math.min(1,Math.max(0,(n-a)/(b-a)));
class Joint {
    c=0;s=0;dx=0;dy=0;
    constructor(readonly x:number,readonly y:number){}
    turn(angle=0,x=0,y=0){
        this.c=Math.cos(angle)-1;this.s=Math.sin(angle);this.dx=x;this.dy=y;
    }
}
interface Weight {joint:Joint;w:number}
interface Skin {x:number;y:number;weights:Weight[]}

@_decorator.ccclass('FarmYardSkin')
class SkinSprite extends Sprite {
    readonly xy=new Float32Array(count*2);
    protected _flushAssembler(){
        if(this.renderData)return;
        const data=this.requestRenderData();
        data.dataLength=count;
        data.resize(count,triangles.length);
        data.material=this.getRenderMaterial(0);
        const color=()=>{
            const {r,g,b,a}=this.color,buffer=data.chunk.vb;
            for(let i=0,k=5;i<count;i++,k+=data.floatStride){
                buffer[k]=r/255;buffer[k+1]=g/255;buffer[k+2]=b/255;buffer[k+3]=a/255;
            }
        };
        const uv=()=>{
            if(!this.spriteFrame)return;
            const tex=this.spriteFrame.uv,buffer=data.chunk.vb;
            for(let row=0,k=3;row<=rows;row++)for(let col=0;col<=cols;col++,k+=data.floatStride){
                const u=col/cols,v=row/rows;
                buffer[k]=tex[4]+(tex[6]-tex[4])*u+(tex[0]-tex[4])*v;
                buffer[k+1]=tex[5]+(tex[7]-tex[5])*u+(tex[1]-tex[5])*v;
            }
        };
        this._assembler={
            updateUVs:uv,updateColor:color,
            updateRenderData:()=>{
                if(this.spriteFrame){uv();data.updateRenderData(this,this.spriteFrame);}
            },
            fillBuffers:()=>{
                const {vb,meshBuffer,vertexOffset}=data.chunk,m=this.node.worldMatrix;
                for(let i=0,k=0;i<count;i++,k+=data.floatStride){
                    const x=this.xy[i*2],y=this.xy[i*2+1];
                    vb[k]=x*m.m00+y*m.m04+m.m12;
                    vb[k+1]=x*m.m01+y*m.m05+m.m13;
                    vb[k+2]=m.m14;
                }
                const indices=meshBuffer.iData;
                for(let j=0,k=meshBuffer.indexOffset;j<triangles.length;j++)indices[k++]=vertexOffset+triangles[j];
                meshBuffer.indexOffset+=triangles.length;
            },
        };
        color();uv();this.markForUpdateRenderData();
    }
}

export class YardRig {
    readonly skin:SkinSprite;
    private readonly body:Joint;
    private readonly head:Joint;
    private readonly l:Joint;
    private readonly r:Joint;
    private readonly paw:Joint;
    private readonly tail=new Joint(406,244);
    private readonly legs:Joint[];
    private readonly vertices:Skin[]=[];
    private readonly scale:number;
    private readonly floor:number;
    private readonly center:number;
    constructor(root:Node,readonly id:number,frame:SpriteFrame){
        const dog=id===1,frog=id===2;
        this.floor=dog?485:frog?454:472;
        this.center=dog||frog?256:228;
        this.scale=(dog?93:frog?106:105)/512;
        const skin=this.skin=uiNode(root,'Stride').addComponent(SkinSprite);
        skin.sizeMode=Sprite.SizeMode.CUSTOM;
        skin.spriteFrame=frame;
        skin.node.getComponent(UITransform)!.setContentSize(100,110);
        this.body=new Joint(this.center,dog?355:331);
        this.head=dog?new Joint(200,212):frog?new Joint(248,154):new Joint(222,242);
        this.l=dog?new Joint(114,44):new Joint(199,174);
        this.r=dog?new Joint(237,45):new Joint(258,177);
        this.paw=frog?new Joint(302,211):new Joint(310,296);
        this.legs=dog?[new Joint(138,338),new Joint(242,328),new Joint(343,359),new Joint(409,352)]:
            frog?[new Joint(225,321),new Joint(301,327)]:[new Joint(188,419),new Joint(270,420)];
        const {rect,offset}=frame;
        const left=256-rect.width/2+offset.x,top=256-rect.height/2-offset.y;
        for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++){
            const x=left+rect.width*col/cols,y=top+rect.height*row/rows;
            const weights:Weight[]=[];
            const bind=(joint:Joint,w:number)=>{if(w>0)weights.push({joint,w});};
            const foot=dog?ramp(y,339,462):frog?ramp(y,316,394):ramp(y,403,451);
            bind(this.body,1-foot);
            bind(this.head,dog?ramp(y,289,165)*ramp(x,358,220):ramp(y,frog?199:290,frog?124:205));
            if(!frog){
                const ear=dog?ramp(y,28,96)*ramp(y,144,105):ramp(y,183,118);
                bind(this.l,ear*ramp(x,dog?137:246,dog?90:218));
                bind(this.r,ear*ramp(x,dog?211:222,dog?261:250));
            }
            if(dog){
                bind(this.tail,ramp(x,383,429)*ramp(y,277,211));
                const a=ramp(x,152,185),b=ramp(x,270,302),c=ramp(x,350,381);
                bind(this.legs[0],foot*(1-a));bind(this.legs[1],foot*(a-b));
                bind(this.legs[2],foot*(b-c));bind(this.legs[3],foot*c);
            }else{
                // The soles nearly meet in the source. Split through the
                // transparent gap, moving left below the rear toe.
                const edge=264-24*ramp(y,426,440);
                const second=frog?ramp(x,edge,edge+8):ramp(x,210,239);
                bind(this.legs[0],foot*(1-second));bind(this.legs[1],foot*second);
                bind(this.paw,frog?ramp(y,186,222)*ramp(y,310,264)*ramp(x,315,260):
                    ramp(x,296,323)*ramp(y,272,310)*ramp(y,419,375));
            }
            this.vertices.push({x,y,weights});
        }
    }
    // stride is signed. Opposite paws swing forward together on the dog's trot.
    pose(t:number,stride:number,tilt:number,sniff:number,wave:number,crouch:number,jump:number,wag:number){
        const dog=this.id===1,frog=this.id===2,swing=Math.abs(stride);
        this.body.turn(stride*.037,0,-swing*11+(dog?35:frog?27:48)*crouch+sniff*13);
        this.head.turn(tilt-.18*sniff, -sniff*13, (dog?83:25)*sniff+3*Math.sin(3*t));
        const ear=.12*Math.sin(4*t)+.18*stride;
        this.l.turn(ear+.12*sniff);
        this.r.turn(-ear+.22*wave);
        this.paw.turn((frog?.39:-.81)*wave,0,-wave*(frog?12:18));
        this.tail.turn(.44*Math.sin(12*t)*wag);
        for(let i=0;i<this.legs.length;i++){
            const p=(dog?(i===1||i===2):i===0)?stride:-stride;
            // Lift the knee on the passing side without splaying both soles
            // from the hip. The ground pose uses the source contact points.
            if(frog)this.legs[i].turn(0,4*p,-10*Math.max(0,p)-jump*12);
            else this.legs[i].turn((dog?.22:.31)*p,(dog?8:16)*p,-Math.max(0,p)*(dog?29:33)-jump*26);
        }
        const buffer=this.skin.xy;
        let k=0;
        for(const v of this.vertices){
            let x=v.x,y=v.y;
            for(const a of v.weights){
                const j=a.joint,lx=v.x-j.x,ly=v.y-j.y;
                x+=a.w*(j.c*lx-j.s*ly+j.dx);
                y+=a.w*(j.s*lx+j.c*ly+j.dy);
            }
            buffer[k++]=(x-this.center)*this.scale;
            buffer[k++]=(this.floor-y)*this.scale;
        }
    }
}
