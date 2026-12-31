import {_decorator,Node,Sprite,UITransform,view,screen,type SpriteFrame} from 'cc';
import {uiNode} from '../render/UIPrimitives';

// Static meshes in the existing camera space. UVs are in pixels of the
// original paintings. The order is far ground, river, village, near foliage.
type Sample=[x:number,y:number,u:number,v:number,alpha?:number,light?:number];
function knit(node:Node){
    const vertices:Sample[]=[],indices:number[]=[];
    const patch=(w:number,h:number,sample:(i:number,j:number)=>Sample)=>{
        for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
            const a=vertices.length;
            vertices.push(sample(i,j));
            if(j<h&&i<w)indices.push(a,a+w+1,a+1,a+1,a+w+1,a+w+2);
        }
    };
    let stage:Node|null=node;
    while(stage&&stage.name!=='IslandStage')stage=stage.parent;
    const span=screen.windowSize.width/view.getScaleX()/(stage?.scale.x||1)/2;
    const extra=Math.max(0,span+76-683);
    const barn=node.name==='RiverVista';
    if(node.name==='Meadow'){
        // Each overlapping cell is a broad sample of unplanted grass. The
        // edge reaches full alpha before the preceding opaque cell ends.
        for(let j=0;j<3;j++)for(let i=0;i<5;i++){
            const k=i+5*j,x=-949+372*i+(j%2)*101,top=-275-223*j;
            const u=172+k*77%103,v=518+k*43%66;
            patch(3,3,(s,t)=>{
                const dx=[0,51,286,430][s],dy=[0,37,138,264][t];
                const a=(!s&&i||!t&&j)?0:1;
                return [x+dx,top-dy,u+dx*1.6,v+dy*1.6,a,
                    .97+.031*Math.sin(k+1.2*s-2*t)];
            });
        }
    }else if(barn||node.name==='Banks'){
        if(barn)for(let j=0;j<3;j++)for(let i=0;i<8;i++){
            const x=-994+246*i+(j%2)*44,top=-68-162*j,k=i+7*j;
            patch(2,2,(s,t)=>{
                const a=!s&&i||!t&&j?0:1,dx=[0,32,285][s],dy=[0,29,195][t];
                return [x+dx,top-dy,526+k*49%62+dx*1.51,374+k*35%46+dy*1.51,a,.965+.03*Math.sin(i+j+s+t)];
            });
        }
        // The two riverbank wings meet the original water at its natural
        // height. At the barn only sample the slope above the far bank.
        const rows=barn?[[775,1],[355,2],[254,146],[133,325],[65,425],[-125,689],[-161,735]]:
            [[775,1],[369,2],[264,146],[158,330],[107,405],[-73,635],[-163,715],[-234,817],[-291,912],[-342,996],[-358,1022]];
        for(const dir of [-1,1]){
            patch(5,rows.length-1,(i,j)=>{
                const [y,v]=rows[j],k=dir<0?5-i:i;
                const x=[0,j>=8?82:167,238,390,540,683][k];
                const uv=[0,16,120,345,566,767][k];
                const bend=!barn&&k===2&&j>=6&&j<=8?[6,13,dir<0?9:17][j-6]:0;
                const spread=extra*Math.max(0,x-238)/445;
                const t=j<2?1:0;
                const fence=!barn&&j===3?(dir<0?12:18)*(k<3?1:k===3?.32:0):0;
                return [dir*(x+spread),y+bend+spread*(y-65)*.00055,768+dir*(uv+(x*1.12-uv)*t),v-fence,j===rows.length-1?0:1];
            });
        }
    }else if(node.name==='Dairy'){
        // Follow the edge of the old orchard above the facing slope. Leave
        // both roofs, the two signs and the entire bridge at their old UVs.
        const rows=[
            [760,242,242],[357,130,171],[320,118,172],[273,159,188],
            [245,234,242],[210,259,270],[169,251,265],[136,220,218],
            [96,189,201],[43,181,179],[-79,176,181],
            [-133,180,178],[-184,191,179],[-204,202,204],[-218,238,223],
            [-248,213,227],[-263,194,227],[-290,190,228],[-300,186,202],
            [-311,178,150],[-324,169,132],[-332,161,129],[-342,133,123],[-352,98,113]
        ];
        patch(6,rows.length-1,(i,j)=>{
            const [y,l,r]=rows[j];
            const e=y>=245?65:y>146?14:y>-125?20:y<-238?7:12;
            const le=y<=-305?29:e,re=y<=-300?39:e;
            const x=[Math.max(-294,-l-le),-l,-l+14,0,r-14,r,Math.min(294,r+re)][i];
            return [x,y,576+x*1152/590,768-(y+27)*1532/(590*4/3),(i===0||i===6||j<2||j===rows.length-1)?0:j===2&&i!==4?.45:y<=-332&&i<3?(y===-332?.64:.23):1];
        });
    }else{
        const edge=span/1.36;
        // Fixed in valley coordinates, calculated at mount, never camera-following.
        const left=-edge-6,right=edge-6;
        const tree=[1,1,357,346],spikes=[360,32,708,346],
            ferns=[1,389,337,655],stone=[351,427,717,659];
        const plant=(area:number[],x:number,base:number,w:number,shade=false)=>{
            const [u,v,r,b]=area,h=w*(b-v)/(r-u);
            patch(1,1,(i,j)=>[x+i*w+(shade?(1-j)*32:0),base+(1-j)*h*(shade?.47:1),
                i?r:u,j?b:v,shade?.24:1,shade?.19:1]);
        };
        // Only a hint of leaves below the field bar. Keep the path open.
        plant(ferns,-span-24,-423,62);
        plant(stone,span-45,-417,73);
        plant(tree,left-46,-585,142,true);
        plant(tree,left-46,-585,142);
        plant(spikes,right-68,-571,99,true);
        plant(spikes,right-68,-571,99);
        plant(stone,left-57,-635,93);
        plant(ferns,left-27,-721,121);
        plant(stone,right-108,-725,131);
        plant(ferns,right-33,-664,95);
    }
    return {vertices,indices};
}
@_decorator.ccclass('ValleyLawn')
class ValleyLawn extends Sprite {
    // Cocos 3.8 Batcher2D otherwise flattens all per-vertex alpha after
    // fillBuffers. Preserve the baked transition on our multicolour mesh.
    getFillColorType(){return 1;}
    protected _flushAssembler(){
        if(this.renderData)return;
        const {vertices,indices}=knit(this.node),data=this.requestRenderData();
        data.dataLength=vertices.length;
        data.resize(vertices.length,indices.length);
        data.material=this.getRenderMaterial(0);
        const {vb,vertexOffset}=data.chunk;
        const [width,height]=this.node.name==='Lawn'?[720,720]:
            this.node.name==='RiverVista'||this.node.name==='Banks'?[1536,1024]:[1152,1536];
        const absolute=Uint16Array.from(indices,i=>i+vertexOffset);
        for(let i=0,k=0;i<vertices.length;i++,k+=data.floatStride){
            const [,,x,y,a=1,l=1]=vertices[i];
            vb[k+3]=x/width;vb[k+4]=y/height;
            vb[k+5]=l*.975;vb[k+6]=l;vb[k+7]=l;vb[k+8]=a;
        }
        let scale=0,x=0,y=0;
        this._assembler={
            updateUVs(){},updateColor(){},
            updateRenderData:()=>{
                if(this.spriteFrame)data.updateRenderData(this,this.spriteFrame);
            },
            fillBuffers:()=>{
                const {meshBuffer}=data.chunk,m=this.node.worldMatrix;
                // The valley only pans and zooms. Reproject when the lens moves.
                if(scale!==m.m00||x!==m.m12||y!==m.m13){
                    scale=m.m00;x=m.m12;y=m.m13;
                    for(let i=0,k=0;i<vertices.length;i++,k+=data.floatStride){
                        vb[k]=vertices[i][0]*scale+x;
                        vb[k+1]=vertices[i][1]*m.m05+y;
                        vb[k+2]=m.m14;
                    }
                }
                meshBuffer.iData.set(absolute,meshBuffer.indexOffset);
                meshBuffer.indexOffset+=absolute.length;
            },
        };
        this.markForUpdateRenderData();
    }
}
export function mountLawn(parent:Node,frame:SpriteFrame,name='Lawn'){
    const surface=uiNode(parent,name).addComponent(ValleyLawn);
    surface.sizeMode=Sprite.SizeMode.CUSTOM;
    surface.spriteFrame=frame;
    surface.node.getComponent(UITransform)!.setContentSize(1544,1970);
}
