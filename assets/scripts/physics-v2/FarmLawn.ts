import {_decorator,Node,Sprite,UITransform,type SpriteFrame} from 'cc';
import {uiNode} from '../render/UIPrimitives';

// One static piece of terrain in MilkValley coordinates. Coordinates in the
// last two columns refer to the original 1152×1536 painting, not an atlas.
// Feather within the grass. Never place a cut across the blanket or bridge.
type Sample=[x:number,y:number,u:number,v:number,opacity:number,light:number];
function knit(){
    const vertices:Sample[]=[],indices:number[]=[];
    const fade=(a:number)=>Math.max(0,Math.min(1,a));
    const patch=(w:number,h:number,sample:(u:number,v:number)=>Sample)=>{
        for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
            const a=vertices.length,b=a+w+1;
            vertices.push(sample(i/w,j/h));
            if(j<h&&i<w)indices.push(a,b,a+1,a+1,b,b+1);
        }
    };
    // Landscape tablets see past the painted camera. Continue the valley
    // with two different hills under the banks, fading into the tree line.
    for(const d of [-1,1]){
        patch(4,6,(u,v)=>{
            const k=d===1?u:1-u;
            const x=d*(228+516*k*k),y=380-790*v;
            const top=290+6*d+23*Math.sin(5*k+d);
            return [x,y,192+775*u,548+480*v,fade(k*4)*fade((top-y)/84),.92+.032*Math.sin(k*8+d)-.13*Math.abs(v-.61)];
        });
    }
    patch(14,4,(u,v)=>{
        const x=(u-.5)*1510;
        const bank=320+10*Math.sin(.027*x)+8*Math.cos(.072*x);
        const y=-bank-615*v*v*v;
        const light=.91+.045*Math.cos(.065*x-.093*y)+.038*Math.sin(.12*x+.07*y);
        return [x,y,178+787*u,555+480*v,fade(v*4),light];
    });
    // A near-scale swath of brushwork keeps the lawn detailed at phone scale.
    patch(9,6,(u,v)=>{
        const x=526*u-263,y=-330-430*v;
        return [x,y,183+776*u,546+499*v,fade(7*Math.min(u,1-u,v,1-v))*.85,
            .944+.055*Math.cos(.099*x+.037*y)*Math.cos(.091*y)];
    });
    // Different flowers on the two sides. The upstream clump is taller;
    // the open centre continues beyond the bottom of the camera.
    for(const left of [true,false]){
        patch(8,9,(u,v)=>{
            const x=left?-240+199*u:57+213*u;
            const k=left?u:1-u;
            const y=(left?-458:-492)-227*v;
            const edge=(left?.16:.31)+.39*k+.068*Math.sin(12*k);
            return [x,y,left?2+353*u:794+356*u,1164+369*v,
                fade((v-edge)*8)*fade((1-v-.075*Math.sin(11*k))*6)*fade(5*Math.min(u,1-u))*
                fade(5*(1-4*(k-.41)**2-10*(v-.68)**2)),.96];
        });
        // The river disappears behind the orchard on wide screens. Only
        // sample clear sky and the distant ridge, avoiding the windmill.
        patch(5,6,(u,v)=>[left?-378+168*u:210+168*u,-56-v*288,
            (left?987:4)+157*u,681+303*v,fade(4*Math.min(u,v,1-u,1-v)),.94]);
        const skyline=[731,418,353,314,262,205,116],bands=[2,3,25,90,141,183,190];
        patch(4,6,(u,v)=>{
            const k=left?1-u:u,i=Math.round(v*6);
            return [(left?-1:1)*(220+532*k*k),skyline[i],(left?5:922)+207*u,bands[i],
                fade(k*4)*fade((1-v)*3.5),1];
        });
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
        const {vertices,indices}=knit(),data=this.requestRenderData();
        data.dataLength=vertices.length;
        data.resize(vertices.length,indices.length);
        data.material=this.getRenderMaterial(0);
        const {vb,vertexOffset}=data.chunk;
        const absolute=Uint16Array.from(indices,i=>i+vertexOffset);
        for(let i=0,k=0;i<vertices.length;i++,k+=data.floatStride){
            const [,,x,y,a,l]=vertices[i];
            vb[k+3]=x/1152;vb[k+4]=y/1536;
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
export function mountLawn(parent:Node,frame:SpriteFrame){
    const surface=uiNode(parent,'Lawn').addComponent(ValleyLawn);
    surface.sizeMode=Sprite.SizeMode.CUSTOM;
    surface.spriteFrame=frame;
    surface.node.getComponent(UITransform)!.setContentSize(1544,1970);
}
