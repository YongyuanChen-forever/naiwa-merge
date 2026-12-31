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
    if(node.name==='FieldView'){
        // The field keeps the 1.1.20 painting at its original projection.
        // Outside it, retain the wide riverbanks and the newer yard below.
        const top=590*2/3-27;
        const height=(v:number)=>(768-v)*(590*4/3)/1532-27;
        // The sides of the painting end inside two rows of fruit trees.
        // Complete the outer crowns with the opposite *edge*, upright and
        // unflipped. Both strips stay behind the centre, clear of the river.
        for(const side of [-1,1]){
            // Source scanline, outer contour, matching height on the other bank.
            const join=side<0?[
                [395,28,364],[419,58,398],[464,86,456],[554,89,563],
                [586,91,600],[671,96,682],[753,76,733],[806,83,786],
                [914,96,913],[993,97,995],[1060,100,1068],[1100,96,1099],[1113,80,1115]
            ]:[
                [399,25,396],[426,36,418],[463,80,451],[549,96,532],
                [611,102,588],[637,94,618],[720,90,734],[762,87,780],
                [883,94,898],[944,97,955],[1021,106,1042],[1085,98,1098],[1107,80,1117]
            ];
            patch(2,join.length-1,(i,j)=>{
                const [v,w,line]=join[j],k=side>0?i:2-i;
                const start=line>710?269:line>580?276:282;
                const x=[start,start+w-15,start+w][k];
                const u=1+(x-start)*1.95;
                return [side*x,height(line),side>0?u:1152-u,v,k===2||!j||j===join.length-1?0:1];
            });
        }
        // In wide views join above the treetops, between the two cloud banks.
        const wide=span>265;
        const sky=wide?131:292;
        // Height, half width, blend width, opening onto the picnic lawn.
        const rows=[
            [780,sky,52,0],[top,sky,52,0],[295,sky,50,0],
            [257,wide?158:292,41,0],[225,wide?221:260,38,0],[199,271,25,0],
            [181,295,12,0],[159,295,10,0],[-177,295,10,0],[-197,295,10,0],
            [-207,276,21,0],[-224,246,12,0],[-247,220,12,0],[-285,208,12,0],
            [-302,189,16,0],[-315,180,18,0],[-332,190,22,110],
            [-364,243,34,139],[-393,258,37,150],[-441,272,48,154],[-468,271,53,167]
        ];
        patch(7,rows.length-1,(i,j)=>{
            const [y,w,blend,gap]=rows[j];
            const half=Math.max(2,gap);
            const x=[-w,-w+blend,-half-14,-half,half,half+14,w-blend,w][i];
            const near=Math.max(0,-332-y);
            const v=j===0?1:768-(y+near*.355+27)*1532/(590*4/3);
            const u=576+(x-Math.sign(x)*Math.max(0,Math.abs(x)-185)*Math.min(1,near/30)*.28)*1152/590;
            const clear=i===0||i===7||j===rows.length-1||(gap>0&&(i===3||i===4));
            return [x,y,Math.min(1151,Math.max(1,u)),v,clear?0:1];
        });
    }else if(node.name==='YardGrass'){
        // Take the short blades between the fence and flower beds from
        // the river painting. More texels per world unit at the far bank
        // keep distant tufts small. The near ones grow towards the viewer.
        const bands=[
            // depth, height, stride, lateral offset, texels per unit
            [337,110,120,-56,3.08],[421,110,129,-104,2.91],
            [505,119,140,-37,2.73],[598,130,154,-95,2.52],
            [702,135,161,-22,2.38],
        ];
        const reach=span/1.28+118;
        const meadow={u:584,v:346,width:437,height:351};
        for(const [k,[top,h,step,left,rate]] of bands.entries()){
            const maxDensity=Math.min(meadow.width/(step+21),meadow.height/h);
            for(let i=Math.floor((-reach-left)/step);i*step+left<reach;i++){
                const x=left+i*step;
                // Stagger neighbouring samples vertically as well as laterally.
                // Step stays fixed across each row so the overlaps cannot open.
                const phase=i*2.34+k*5.06;
                const shift=k===0?0:Math.sin(phase+1)*11;
                const density=Math.min(maxDensity,rate*(.965+.035*Math.cos(phase)));
                const u=meadow.u+(meadow.width-(step+21)*density)*(.5+.5*Math.sin(i*4.2+k));
                const v=meadow.v+(meadow.height-h*density)*(.5+.5*Math.cos(phase+2.4));
                patch(3,3,(s,t)=>{
                    const dx=[0,21,step,step+21][s],dy=[0,23,h-26,h][t];
                    const edge=Math.max(0,Math.min(1,(reach-Math.abs(x+dx))/75));
                    // Feather both outgoing edges too, so partially transparent
                    // neighbours never reveal a straight cut in the lawn.
                    const rim=s===0||s===3||t===0||t===3;
                    const a=rim?0:.84+.16*Math.sin(phase+s*1.6+t*1.8);
                    const light=.985+.027*Math.sin(phase+s*.78+t);
                    const y=top+dy+shift*Math.sin((x+dx)*.017+k);
                    return [x+dx,-y,u+dx*density,v+dy*density,a*edge,light];
                });
            }
        }
    }else if(node.name==='Meadow'){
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
        const {vb,vertexOffset,meshBuffer}=data.chunk;
        // The shared 3.8.8 page defaults to four indices per vertex. The
        // grass plus three animated companions can exceed it on tablets.
        // Reserve for the whole grid page once, before later sprites write.
        // A rectangular grid has two triangles per cell and fewer cells
        // than vertices. Keep existing indices and never shrink the page.
        const capacity=Math.floor(meshBuffer.vData.length/data.floatStride)*6;
        if(meshBuffer.iData.length<capacity){
            const expanded=new Uint16Array(capacity);
            expanded.set(meshBuffer.iData);
            meshBuffer.iData=expanded;
        }
        const field=this.node.name==='FieldView',grass=this.node.name==='YardGrass';
        const [width,height]=this.node.name==='Lawn'?[720,720]:
            grass||this.node.name==='RiverVista'||this.node.name==='Banks'?[1536,1024]:[1152,1536];
        const absolute=Uint16Array.from(indices,i=>i+vertexOffset);
        for(let i=0,k=0;i<vertices.length;i++,k+=data.floatStride){
            const [,,x,y,a=1,l=1]=vertices[i];
            vb[k+3]=x/width;vb[k+4]=y/height;
            vb[k+5]=field?l:l*.975;vb[k+6]=l;vb[k+7]=l;vb[k+8]=a;
        }
        let scale=0,x=0,y=0,visible=true;
        this._assembler={
            updateUVs(){},updateColor(){},
            updateRenderData:()=>{
                if(this.spriteFrame)data.updateRenderData(this,this.spriteFrame);
            },
            fillBuffers:()=>{
                const m=this.node.worldMatrix;
                // The valley only pans and zooms. Reproject when the lens moves.
                if(scale!==m.m00||x!==m.m12||y!==m.m13){
                    scale=m.m00;x=m.m12;y=m.m13;
                    // Resolve the camera after the preloaded scenery is reparented.
                    // Fade out before arriving in the yard, including manual pans.
                    const camera=field||grass?this.node.parent?.parent:null;
                    const pan=camera?camera.position.y/camera.scale.y:0;
                    const orchard=Math.min(1,Math.max(0,(340-pan)/75));
                    const bank=Math.min(1,Math.max(0,1-pan/72));
                    // No grass pass at the default field camera.
                    const lawn=Math.min(1,Math.max(0,pan/95));
                    visible=!grass||lawn>0;
                    for(let i=0,k=0;i<vertices.length;i++,k+=data.floatStride){
                        vb[k]=vertices[i][0]*scale+x;
                        vb[k+1]=vertices[i][1]*m.m05+y;
                        vb[k+2]=m.m14;
                        if(grass)vb[k+8]=(vertices[i][4]??1)*lawn;
                        if(field)vb[k+8]=(vertices[i][4]??1)*(vertices[i][1]<-285?bank:orchard);
                    }
                }
                if(!visible)return;
                data.chunk.vertexAccessor.appendIndices(data.chunk.bufferId,absolute);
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
