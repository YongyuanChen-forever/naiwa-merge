import {_decorator,Node,Sprite,SpriteFrame,UITransform} from 'cc';
import {uiNode} from '../render/UIPrimitives';

// The stairways, bend and bridge exit all use meadow coordinates. Keep
// foreground and footprints together when moving or zooming the camera.
export const footpath=[
    [3,-330,37],[14,-287,35],[39,-248,33],[57,-214,32],[59,-183,31],
    [45,-151,30],[17,-119,29],[-27,-88,28],[-68,-67,26],[-94,-46,25],
    [-96,-24,23],[-78,-6,20],[-44,10,17],[-10,32,14],[2,51,12],
] as const;

// Borrow the painted dirt and irregular margins of the upper bend. A narrow
// triangle strip feathers its edges into the grass, without another texture.
const sample=[[123,281],[131,269],[147,258],[173,248],[200,237],[216,225],[222,214],[222,200]];
const nx=5;
@_decorator.ccclass('FarmLane')
class Lane extends Sprite {
    protected _flushAssembler(){
        if(this.renderData)return;
        const texture=this.node.name==='CentralAisle',height=texture?5:footpath.length;
        const data=this.requestRenderData(),n=height*nx;
        data.dataLength=n;data.resize(n,6*(height-1)*(nx-1));
        data.material=this.getRenderMaterial(0);
        const {vb}=data.chunk,xy=new Float32Array(n*2),fade=new Float32Array(n);
        const vertex=()=>{
            for(let row=0,k=0;row<height;row++){
                for(let col=0;col<nx;col++,k+=data.floatStride){
                    const idx=row*nx+col;
                    if(texture){
                        // Keep the painted doors and lawn at 1:1. Only the
                        // foliage around the playable perimeter fades out.
                        const x=[-219,-199,0,199,219][col];
                        const y=[-326,-297,0,248,258][row];
                        xy[idx*2]=x;xy[idx*2+1]=y;
                        vb[k+3]=(x+219)/438;vb[k+4]=(258-y)/584;
                        vb[k+5]=vb[k+6]=vb[k+7]=1;
                        fade[idx]=!col||!row||col===4||row===4?0:1;
                    }else{
                        const [cx,y,w]=footpath[row],[u,v]=sample[Math.abs(row-7)];
                        const dx=col/2-1,edge=col===0||col===4;
                        xy[idx*2]=cx+dx*w;xy[idx*2+1]=y;
                        vb[k+3]=(u+dx*21)/438;vb[k+4]=v/584;
                        vb[k+5]=1;vb[k+6]=.97;vb[k+7]=.94;
                        fade[idx]=(edge?0:col===2?.94:.76)*Math.min(1,(14-row)/6);
                    }
                    vb[k+8]=fade[idx];
                }
            }
        };
        this._assembler={
            updateUVs:vertex,updateColor:vertex,
            updateRenderData:()=>{if(this.spriteFrame)data.updateRenderData(this,this.spriteFrame);},
            fillBuffers:()=>{
                const {meshBuffer,vertexOffset}=data.chunk,m=this.node.worldMatrix,indices=meshBuffer.iData;
                let j=meshBuffer.indexOffset;
                for(let row=0,k=0;row<height;row++){
                    for(let col=0;col<nx;col++,k+=data.floatStride){
                        const idx=row*nx+col,x=xy[idx*2],y=xy[idx*2+1];
                        vb[k+8]=fade[idx];
                        vb[k]=m.m00*x+m.m04*y+m.m12;vb[k+1]=m.m01*x+m.m05*y+m.m13;vb[k+2]=m.m14;
                        if(!row||!col)continue;
                        const i=vertexOffset+row*nx+col;
                        indices[j++]=i-1;indices[j++]=i-1-nx;indices[j++]=i;
                        indices[j++]=i;indices[j++]=i-1-nx;indices[j++]=i-nx;
                    }
                }
                meshBuffer.indexOffset=j;
            },
        };
        vertex();this.markForUpdateRenderData();
    }
}
export function mountLane(view:Node,frame:SpriteFrame){
    for(const name of ['CentralAisle','BridgeLane']){
        const lane=uiNode(view,name).addComponent(Lane);
        lane.sizeMode=Sprite.SizeMode.CUSTOM;lane.spriteFrame=frame;
        lane.node.getComponent(UITransform)!.setContentSize(438,584);
    }
}
