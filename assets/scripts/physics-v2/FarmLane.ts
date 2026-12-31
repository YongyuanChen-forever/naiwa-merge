import {_decorator,Node,Sprite,SpriteFrame,UITransform} from 'cc';
import {uiNode} from '../render/UIPrimitives';

// The red-tile hall, centre door and soil are all on the 438 × 584 painting.
// Coordinates are at the feet; the last column is the lane's half width.
export const footpath=[
    [0,-326,29],[0,-294,28],[0,-262,27],[0,-230,26],[0,-198,25],
    [0,-166,24],[0,-134,23],[0,-102,22],[0,-70,22],[0,-38,21],
    [0,-6,20],[0,26,19],[0,58,18],[0,90,18],[0,126,17],
] as const;

// Scan lines in the original painted atlases: y, left, right. Keep just
// the contours of loose objects. No roof, wall, new artwork or bitmap mask.
const contours:Record<string,number[][]>={
    Nest:[[134,95,110],[138,82,119],[148,72,132],[161,69,138],[173,70,145],
        [182,71,151],[188,70,164],[194,68,157],[202,68,138],[204,76,123]],
    Feeder:[[118,520,533],[121,516,542],[125,512,552],[129,500,558],[145,505,563],
        [166,511,565],[177,509,565],[184,508,565],[188,553,565]],
    Grain:[[312,312,468],[468,312,468]],
    Straw:[[346,652,739],[350,645,747],[365,646,754],[399,647,751],[411,658,744]],
    Flowers:[[329,25,46],[337,18,55],[354,7,62],[376,5,64],[418,2,66]],
    Wheat:[[0,313,467],[156,313,467]],
};
const nx=5;
@_decorator.ccclass('FarmLane')
class Lane extends Sprite {
    protected _flushAssembler(){
        if(this.renderData)return;
        const shape=contours[this.node.name],rows=shape?.length??5,cols=shape?2:nx;
        const data=this.requestRenderData(),n=rows*cols;
        data.dataLength=n;data.resize(n,6*(rows-1)*(cols-1));
        data.material=this.getRenderMaterial(0);
        const {vb}=data.chunk,xy=new Float32Array(n*2),fade=new Float32Array(n);
        const vertex=()=>{
            const tex=this.spriteFrame?.texture;
            if(!tex)return;
            const bounds=this.node.getComponent(UITransform)!;
            const left=shape?Math.min(...shape.map(r=>r[1])):0,right=shape?Math.max(...shape.map(r=>r[2])):0;
            const c=this.color;
            for(let row=0,k=0;row<rows;row++){
                for(let col=0;col<cols;col++,k+=data.floatStride){
                    const idx=row*cols+col;
                    if(shape){
                        const span=shape[rows-1-row],x=span[1+col],y=span[0];
                        xy[idx*2]=bounds.width*((x-left)/(right-left)-.5);
                        xy[idx*2+1]=bounds.height*(.5-(y-shape[0][0])/(shape[rows-1][0]-shape[0][0]));
                        vb[k+3]=x/tex.width;vb[k+4]=y/tex.height;
                        fade[idx]=1;
                    }else{
                        // Feather only the non-interactive foliage at the edge.
                        const x=[-219,-199,0,199,219][col];
                        const y=[-326,-297,0,248,258][row];
                        xy[idx*2]=x;xy[idx*2+1]=y;
                        vb[k+3]=(x+219)/438;vb[k+4]=(258-y)/584;
                        fade[idx]=!col||!row||col===4||row===4?0:1;
                    }
                    vb[k+5]=c.r/255;vb[k+6]=c.g/255;vb[k+7]=c.b/255;vb[k+8]=fade[idx];
                }
            }
        };
        this._assembler={
            updateUVs:vertex,updateColor:vertex,
            updateRenderData:()=>{if(this.spriteFrame)data.updateRenderData(this,this.spriteFrame);},
            fillBuffers:()=>{
                const {meshBuffer,vertexOffset}=data.chunk,m=this.node.worldMatrix,indices=meshBuffer.iData;
                let j=meshBuffer.indexOffset;
                for(let row=0,k=0;row<rows;row++){
                    for(let col=0;col<cols;col++,k+=data.floatStride){
                        const idx=row*cols+col,x=xy[idx*2],y=xy[idx*2+1];
                        vb[k+8]=fade[idx];
                        vb[k]=m.m00*x+m.m04*y+m.m12;vb[k+1]=m.m01*x+m.m05*y+m.m13;vb[k+2]=m.m14;
                        if(!row||!col)continue;
                        const i=vertexOffset+idx;
                        indices[j++]=i-1;indices[j++]=i-1-cols;indices[j++]=i;
                        indices[j++]=i;indices[j++]=i-1-cols;indices[j++]=i-cols;
                    }
                }
                meshBuffer.indexOffset=j;
            },
        };
        vertex();this.markForUpdateRenderData();
    }
}
export function mountLane(view:Node,frame:SpriteFrame,name='CentralAisle',width=438){
    const lane=uiNode(view,name).addComponent(Lane);
    const shape=contours[name];
    const height=shape?width*(shape[shape.length-1][0]-shape[0][0])/
        (Math.max(...shape.map(r=>r[2]))-Math.min(...shape.map(r=>r[1]))):584;
    lane.sizeMode=Sprite.SizeMode.CUSTOM;
    lane.node.getComponent(UITransform)!.setContentSize(width,height);
    lane.spriteFrame=frame;
    return lane;
}
